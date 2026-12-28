import { ObjectId } from "bson";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import {
  account,
  contracts,
  legacyDocuments,
  legacyIssues,
  meterReadings,
  payments,
  rooms,
  tariffs,
  tenants,
  user,
} from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice, voidInvoice } from "@/domain/billing/invoices";
import { getInvoice, loadInvoices } from "@/domain/billing/queries";
import { previewSettlement } from "@/domain/billing/settlement";
import { actor } from "@/domain/billing/testing";
import { verifyPassword } from "@/lib/auth/password";
import { createVault } from "@/lib/vault";
import { readDump } from "./dump";
import { formatReport } from "./report";
import { importLegacy } from "./run";
import {
  bill,
  contract,
  hex,
  legacyData,
  legacyHash,
  legacyKey,
  oid,
  payment,
  reading,
  writeDump,
} from "./testing";
import type { LegacyData } from "./values";

const vault = createVault(Buffer.alloc(32, 9).toString("base64"));
const options = { vault, legacyKey, waterFee: 50_000, commit: true };

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});
// Building a database for every test would take most of the time in CI.
beforeEach(async () => {
  await db.execute(
    sql`TRUNCATE rooms, tenants, users, tariffs, legacy_documents, legacy_issues CASCADE`,
  );
});

async function run(
  overrides: Partial<LegacyData> = {},
  changes: Partial<typeof options> = {},
) {
  const folder = await writeDump(legacyData(overrides));
  return importLegacy(db, await readDump(folder), { ...options, ...changes });
}
const codes = (result: { issues: { code: string }[] }) =>
  result.issues.map((issue) => issue.code).sort();
const invoiceOf = async (name: string) =>
  (await loadInvoices(db)).find((invoice) => invoice.legacyId === hex(name));

describe("a clean backup", () => {
  it("is saved without issues or differences", async () => {
    const result = await run();
    expect(result).toMatchObject({ saved: true, issues: [], differences: [] });
    expect(result.findings).toEqual([]);
    expect(result.currentPrices).toEqual({ electricity: 3000, water: 50_000 });
    expect(await db.select().from(tariffs)).toMatchObject([
      {
        roomId: null,
        electricityPrice: 3000,
        waterFee: 50_000,
        effectiveFrom: "2026-01-01",
      },
    ]);

    const [tenant] = await db.select().from(tenants);
    expect(vault.decrypt(tenant.nationalIdEncrypted ?? "")).toBe(
      "000000000001",
    );
    expect(await db.select().from(contracts)).toMatchObject([
      {
        rent: 2_000_000,
        deposit: 1_000_000,
        startMeterIndex: 1000,
        endedOn: null,
        plannedEndDate: "2027-01-10",
        needsReview: false,
      },
    ]);
    expect(await invoiceOf("bill2")).toMatchObject({
      period: "2026-02",
      total: 2_350_000,
      due: 2_350_000,
      needsReview: false,
    });
  });

  it("can be billed from the last index", async () => {
    await run();
    const [{ id: contractId }] = await db.select().from(contracts);
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2026-03",
      reading: { currentIndex: 1150 },
    });
    expect((await getInvoice(db, id)).lines[1].quantity).toBe(50);
  });

  it("keeps an encrypted copy of every document, but no sessions", async () => {
    const folder = await writeDump({
      ...legacyData(),
      sessions: [{ _id: "token", user: "admin" }],
      notes: [{ _id: oid("note"), text: "ghi chú" }],
    });
    await importLegacy(db, await readDump(folder), options);
    const copies = await db.select().from(legacyDocuments);
    expect(copies.map((copy) => copy.collection).sort()).toEqual([
      "bills",
      "bills",
      "contracts",
      "electric_readings",
      "notes",
      "rooms",
      "tenants",
    ]);
    const room = copies.find((copy) => copy.collection === "rooms");
    const content = JSON.parse(vault.decrypt(room?.encryptedContent ?? ""));
    expect(content).toMatchObject({
      _id: { $oid: hex("room101") },
      room_number: { $numberInt: "101" },
    });
  });
});

describe("safety", () => {
  it("saves nothing without commit", async () => {
    const result = await run({}, { commit: false });
    expect(result).toMatchObject({ saved: false, differences: [] });
    expect(await db.$count(rooms)).toBe(0);
  });

  it("stops on a wrong legacy key", async () => {
    const wrong = Buffer.alloc(32, 1).toString("base64url");
    await expect(run({}, { legacyKey: wrong })).rejects.toThrow(
      "does not match",
    );
    await expect(
      run({}, { legacyKey: undefined as unknown as string }),
    ).rejects.toThrow("is needed");
  });

  it("stops when the database has data", async () => {
    await run();
    await expect(run()).rejects.toThrow("already has data");
    expect(await db.$count(rooms)).toBe(1);
  });

  it("saves nothing when a difference is unexplained", async () => {
    // A negative price cannot be stored, and nothing reports it.
    const [room] = legacyData().rooms;
    const result = await run({ rooms: [{ ...room, price: -5 }] });
    expect(result.saved).toBe(false);
    expect(result.differences).toMatchObject([
      { field: "listPrice", legacy: "-5", current: "0", explained: false },
    ]);
    expect(await db.$count(rooms)).toBe(0);
  });

  it("refuses a folder that is not a backup", async () => {
    const folder = await writeDump({ rooms: [] });
    await expect(readDump(folder)).rejects.toThrow("no tenants");
  });
});

describe("payments", () => {
  it("keeps recorded payments", async () => {
    const result = await run({
      bills: [bill("bill1", { paid_amount: 500_000 })],
      payments: [payment("payment1", "bill1")],
    });
    expect(result).toMatchObject({ saved: true, differences: [] });
    expect(await invoiceOf("bill1")).toMatchObject({
      paid: 500_000,
      due: 1_850_000,
      status: "partial",
    });
    expect(await db.select().from(payments)).toMatchObject([
      { method: "cash", legacyId: hex("payment1") },
    ]);
  });

  it("uses the history when the payments are gone", async () => {
    const entry = (amount: number) => ({
      amount,
      method: "Chuyển khoản",
      date: new Date("2026-02-11T03:00:00Z"),
    });
    const result = await run({
      bills: [
        bill("bill1", {
          paid_amount: 500_000,
          payment_history: [entry(200_000), entry(300_000)],
        }),
      ],
    });
    expect(result.differences).toEqual([]);
    expect((await invoiceOf("bill1"))?.payments).toHaveLength(2);
  });

  it("keeps a payment the invoice lost (legacy defect 5)", async () => {
    const result = await run({
      bills: [bill("bill1", { paid_amount: 500_000 })],
      payments: [payment("payment1", "bill1"), payment("payment2", "bill1")],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toContain("payments_differ");
    expect(result.differences.map((row) => row.field).sort()).toEqual([
      "paid",
      "remaining",
    ]);
    expect(await invoiceOf("bill1")).toMatchObject({
      paid: 1_000_000,
      needsReview: true,
    });
  });

  it("keeps an invoice paid when it was only marked so", async () => {
    const result = await run({ bills: [bill("bill1", { status: "paid" })] });
    expect(result.saved).toBe(true);
    expect(codes(result)).toContain("paid_without_record");
    expect(await invoiceOf("bill1")).toMatchObject({ due: 0, status: "paid" });
  });

  it("reports a payment without an invoice", async () => {
    const result = await run({ payments: [payment("payment1", "deleted")] });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual(["payment_without_invoice"]);
  });
});

describe("invoices", () => {
  it("keeps the amounts of a settlement that overwrote rent (legacy defect 1)", async () => {
    const result = await run({
      contracts: [
        contract("contract1", {
          termination_date: "2026-01-31",
          end_date: "2026-01-30",
        }),
      ],
      tenants: [{ ...legacyData().tenants[0], rental_status: "Đã kết thúc" }],
      bills: [
        bill("bill1", {
          type: "liquidation",
          room_price: 0,
          total: 350_000,
          paid_amount: 2_000_000,
          status: "unpaid",
        }),
      ],
      electric_readings: [reading("reading1")],
      payments: [payment("payment1", "bill1", { amount: 2_000_000 })],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual([
      "settlement_overwrote_rent",
      "status_differs",
      "status_of_room",
    ]);
    expect(await invoiceOf("bill1")).toMatchObject({
      kind: "settlement",
      total: 350_000,
      paid: 2_000_000,
      needsReview: true,
    });
    expect(await db.select().from(contracts)).toMatchObject([
      { endedOn: "2026-01-31", plannedEndDate: null },
    ]);
  });

  it("voids the unpaid first of two invoices (legacy defect 2)", async () => {
    const result = await run({
      bills: [
        bill("second", { created_at: new Date("2026-01-10T03:00:05Z") }),
        bill("first", { created_at: new Date("2026-01-10T03:00:00Z") }),
      ],
      electric_readings: [reading("reading1")],
    });
    expect(result).toMatchObject({ saved: true, differences: [] });
    expect(result.issues).toMatchObject([
      { code: "repeated_invoice", legacyId: hex("first") },
    ]);
    expect(await invoiceOf("first")).toMatchObject({
      voidReason: "Tạo trùng ở app cũ",
      needsReview: false,
    });
    expect(await invoiceOf("second")).toMatchObject({
      voidedAt: null,
      needsReview: false,
    });
  });

  it("keeps and flags a repeated invoice that has money", async () => {
    const result = await run({
      bills: [
        bill("first", {
          created_at: new Date("2026-01-10T03:00:00Z"),
          status: "paid",
          paid_amount: 2_350_000,
        }),
        bill("second", { created_at: new Date("2026-01-10T03:00:05Z") }),
      ],
      payments: [payment("payment1", "first", { amount: 2_350_000 })],
    });
    expect(result.saved).toBe(true);
    for (const name of ["first", "second"]) {
      expect(await invoiceOf(name)).toMatchObject({
        voidedAt: null,
        needsReview: true,
      });
    }
    const saved = await db.select().from(legacyIssues);
    expect(saved).toHaveLength(result.issues.length);
    expect(saved).toContainEqual(
      expect.objectContaining({
        code: "duplicate_invoice",
        collection: "bills",
        legacyId: hex("first"),
        room: "101",
        period: "2026-01",
        resolvedAt: null,
      }),
    );
  });

  it("does not take a settlement for a repeated invoice", async () => {
    const result = await run({
      contracts: [contract("contract1", { termination_date: "2026-01-31" })],
      bills: [bill("bill1"), bill("last", { type: "liquidation" })],
    });
    expect(codes(result)).not.toContain("repeated_invoice");
    expect(await invoiceOf("bill1")).toMatchObject({ voidedAt: null });
  });

  it("keeps the reading of the other invoice when one of two is voided", async () => {
    await run({
      bills: [
        bill("bill2", {
          month: "2026-02",
          status: "paid",
          paid_amount: 2_350_000,
        }),
        bill("copy", {
          month: "2026-02",
          created_at: new Date("2026-01-10T03:00:05Z"),
        }),
      ],
    });
    const copy = await invoiceOf("copy");
    await voidInvoice(db, actor, {
      invoiceId: copy?.id ?? "",
      reason: "Trùng",
    });
    const [saved] = await db.select().from(meterReadings);
    expect(saved).toMatchObject({ currentIndex: 1100, voidedAt: null });
  });

  it("reads old field names and adds the water the old app showed", async () => {
    const result = await run({
      bills: [
        {
          _id: oid("bill1"),
          contract_id: hex("contract1"),
          month: "2026-01",
          rent_amount: 2_000_000,
          electric_amount: 123_456,
          created_at: new Date("2026-01-10T03:00:00Z"),
        },
      ],
    });
    expect(result).toMatchObject({ saved: true, differences: [] });
    expect((await invoiceOf("bill1"))?.total).toBe(2_173_456);
  });

  it("shows the stored total when the lines do not add up", async () => {
    const result = await run({ bills: [bill("bill1", { total: 2_400_000 })] });
    expect(result.differences).toEqual([]);
    expect(codes(result)).toContain("total_differs");
    const invoice = await invoiceOf("bill1");
    expect(invoice?.total).toBe(2_400_000);
    expect(invoice?.lines.at(-1)).toMatchObject({
      kind: "adjustment",
      amount: 50_000,
    });
  });

  it("rebuilds a deleted contract for its invoices", async () => {
    const result = await run({
      contracts: [],
      bills: [bill("bill1", { room_id: hex("room101") }), bill("bill2")],
      electric_readings: [],
      tenants: [],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toContain("rebuilt_contract");
    const [rebuilt] = await db.select().from(contracts);
    expect(rebuilt).toMatchObject({
      startDate: "2026-01-01",
      endedOn: "2026-02-01",
      needsReview: true,
    });
    expect((await invoiceOf("bill2"))?.contractId).toBe(rebuilt.id);
  });
});

describe("rooms, contracts and tenants", () => {
  it("resolves room numbers and national IDs", async () => {
    const result = await run({
      contracts: [
        contract("contract1", { room_id: "101", tenant_id: "000000000001" }),
      ],
      electric_readings: [
        reading("reading2", { month: "2026-02", room_id: 101 }),
      ],
    });
    expect(result).toMatchObject({ saved: true, issues: [], differences: [] });
  });

  it("ends a contract the legacy app shows as replaced", async () => {
    const result = await run({
      contracts: [
        contract("contract2", { start_date: "2026-06-01" }),
        contract("contract1"),
        contract("contract3", { start_date: "2026-09-01" }),
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual(["replaced_contract", "replaced_contract"]);
    const rows = await db.select().from(contracts).orderBy(contracts.startDate);
    expect(rows).toMatchObject([
      { startDate: "2026-01-10", endedOn: "2026-06-01", needsReview: false },
      { startDate: "2026-06-01", endedOn: "2026-09-01", needsReview: false },
      { startDate: "2026-09-01", endedOn: null, needsReview: false },
    ]);
  });

  it("keeps the last of a contract saved twice, with every invoice", async () => {
    const second = "677480080000000000000000";
    const result = await run({
      contracts: [
        // Its id says it was created eight seconds later.
        contract("contract1", { _id: new ObjectId(second) }),
        contract("contract1"),
      ],
    });
    expect(result.saved).toBe(true);
    expect(result.issues).toMatchObject([
      { code: "repeated_contract", legacyId: hex("contract1"), room: "101" },
    ]);
    const rows = await db.select().from(contracts);
    expect(rows).toMatchObject([{ legacyId: second, endedOn: null }]);
    expect((await invoiceOf("bill2"))?.contractId).toBe(rows[0].id);
    // The first one is still in the verbatim copies.
    const copies = await db.select().from(legacyDocuments);
    expect(copies.map(({ legacyId }) => legacyId)).toContain(hex("contract1"));
  });

  it("leaves out a reading saved again without usage", async () => {
    const result = await run({
      electric_readings: [
        reading("reading2", { month: "2026-02" }),
        reading("again", {
          month: "2026-02",
          old_index: 1100,
          usage: 0,
          total: 0,
          created_at: new Date("2026-02-10T03:00:02Z"),
        }),
      ],
    });
    expect(result.saved).toBe(true);
    expect(result.issues).toMatchObject([
      { code: "repeated_reading", legacyId: hex("again"), period: "2026-02" },
    ]);
    expect(await db.select().from(meterReadings)).toMatchObject([
      { previousIndex: 1000, currentIndex: 1100, needsReview: false },
    ]);
  });

  it("takes the last of two readings from the same index", async () => {
    const result = await run({
      electric_readings: [
        reading("wrong", { month: "2026-02", new_index: 1900, usage: 900 }),
        reading("reading2", {
          month: "2026-02",
          created_at: new Date("2026-02-10T03:05:00Z"),
        }),
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual(["repeated_reading"]);
    expect(await db.select().from(meterReadings)).toMatchObject([
      { currentIndex: 1100, needsReview: false },
    ]);
  });

  it("does not take readings without a room for repeated ones", async () => {
    const lost = { room_id: null, old_index: 0, new_index: 50, usage: 50 };
    const result = await run({
      electric_readings: [
        reading("reading2", { month: "2026-02" }),
        reading("lost1", lost),
        reading("lost2", { ...lost, new_index: 70, usage: 70 }),
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).not.toContain("repeated_reading");
    expect(await db.select().from(meterReadings)).toHaveLength(3);
  });

  it("flags the older of two overlapping contracts", async () => {
    const result = await run({
      contracts: [
        contract("contract1", { termination_date: "2026-07-01" }),
        contract("contract2", { start_date: "2026-06-01" }),
      ],
    });
    expect(result.saved).toBe(true);
    const rows = await db.select().from(contracts);
    const flagged = rows.filter((row) => row.needsReview);
    expect(flagged.map((row) => row.legacyId)).toEqual([hex("contract1")]);
  });

  it("refuses a price it cannot read", async () => {
    const [room] = legacyData().rooms;
    const result = await run({ rooms: [{ ...room, price: "2.000.000đ" }] });
    expect(result.saved).toBe(false);
    expect(result.differences).toContainEqual(
      expect.objectContaining({ field: "listPrice", explained: false }),
    );
    expect(result.findings).toMatchObject([{ problem: "not_a_number" }]);
  });

  it("accepts a new contract on the day another ended", async () => {
    const result = await run({
      contracts: [
        contract("contract1", { termination_date: "2026-06-01" }),
        contract("contract2", { start_date: "2026-06-01" }),
      ],
    });
    expect(codes(result)).not.toContain("overlapping_contract");
    expect(result.saved).toBe(true);
  });

  it("keeps rooms with one number and tenants with one ID", async () => {
    const [room] = legacyData().rooms;
    const [tenant] = legacyData().tenants;
    const result = await run({
      rooms: [room, { ...room, _id: oid("copy") }],
      tenants: [
        tenant,
        { ...tenant, _id: oid("tenant2"), rental_status: "Đã kết thúc" },
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual([
      "duplicate_national_id",
      "duplicate_room",
      "status_of_room",
    ]);
    const numbers = (await db.select().from(rooms)).map((row) => row.number);
    expect(numbers.sort()).toEqual(["101", "101 (2)"]);
  });

  it("keeps records of a deleted room", async () => {
    const result = await run({ rooms: [] });
    expect(result.saved).toBe(true);
    expect(codes(result)).toContain("unknown_room");
    expect((await db.select().from(rooms))[0].archivedAt).not.toBeNull();
  });
});

describe("meter readings", () => {
  it("flags a decreasing index", async () => {
    const result = await run({
      electric_readings: [
        reading("reading2", { month: "2026-02", new_index: 100, usage: 0 }),
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toContain("invalid_reading");
  });

  it("does not bill unbilled usage as if it were billed", async () => {
    const result = await run({
      electric_readings: [
        reading("reading2", { month: "2026-02" }),
        reading("reading3", {
          month: "2026-03",
          old_index: 1100,
          new_index: 1200,
        }),
      ],
    });
    expect(codes(result)).toContain("reading_without_invoice");
    expect(await nextPreviousIndex()).toBe(1100);
  });

  it("rebuilds a deleted reading, so usage is not billed twice", async () => {
    const result = await run({ electric_readings: [] });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual(["rebuilt_reading"]);
    expect(await db.select().from(meterReadings)).toMatchObject([
      { period: "2026-02", previousIndex: 1000, currentIndex: 1100 },
    ]);
    expect(await nextPreviousIndex()).toBe(1100);
  });

  async function nextPreviousIndex() {
    const [{ id }] = await db.select().from(contracts);
    const preview = await previewSettlement(db, {
      contractId: id,
      endedOn: "2026-03-20",
      reading: { currentIndex: 5000 },
    });
    return preview.reading.previousIndex;
  }
});

describe("accounts", () => {
  it("keeps passwords, but not the default one", async () => {
    const stored = legacyHash("a-long-old-password");
    const add = (name: string, role: string, password: string) => ({
      _id: oid(name),
      username: name,
      role,
      password,
    });
    const result = await run({
      accounts: [
        add("Chu", "manager", stored),
        add("admin", "admin", legacyHash("password")),
        add("chu", "manager", stored),
        add("khach", "guest", "plain"),
      ],
    });
    expect(result.saved).toBe(true);
    expect(codes(result)).toEqual([
      "default_password",
      "duplicate_account",
      "unknown_role",
      "unusable_password",
    ]);
    const users = await db.select().from(user);
    expect(users.map((row) => [row.username, row.role]).sort()).toEqual([
      ["admin", "admin"],
      ["chu", "manager"],
      ["khach", "user"],
    ]);
    const credentials = await db.select().from(account);
    expect(credentials.map((row) => row.userId)).toEqual([hex("Chu")]);
    expect(
      await verifyPassword({
        hash: credentials[0].password ?? "",
        password: "a-long-old-password",
      }),
    ).toBe(true);
  });
});

describe("the report", () => {
  it("lists issues without personal data", async () => {
    const result = await run({
      bills: [
        bill("bill1", { status: "paid", paid_amount: 2_350_000 }),
        bill("bill2", { created_at: new Date("2026-01-10T03:00:05Z") }),
      ],
      tenants: [
        { ...legacyData().tenants[0], full_name: "" },
        { _id: oid("tenant2"), full_name: "Người Khác", cccd: "000000000001" },
      ],
    });
    const report = formatReport(result);
    expect(report).toContain("đã lưu");
    expect(report).toContain(`| bills | 101 | 2026-01 |  | ${hex("bill1")} |`);
    expect(report).toContain(
      "### Có nhiều hóa đơn cho cùng hợp đồng và tháng (2)",
    );
    for (const secret of ["000000000001", "0900000001", "Người"]) {
      expect(report).not.toContain(secret);
    }
  });
});
