import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, contracts, invoices, tenants } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { voidInvoice } from "@/domain/billing/invoices";
import { actor } from "@/domain/billing/testing";
import { readDump } from "@/domain/legacy-import/dump";
import { importLegacy } from "@/domain/legacy-import/run";
import {
  bill,
  hex,
  legacyData,
  legacyKey,
  oid,
  payment,
  writeDump,
} from "@/domain/legacy-import/testing";
import type { LegacyData } from "@/domain/legacy-import/values";
import { createVault } from "@/lib/vault";
import {
  countOpenIssues,
  listLegacyIssues,
  resolveLegacyIssues,
} from "./service";

const vault = createVault(Buffer.alloc(32, 9).toString("base64"));

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});
beforeEach(async () => {
  await db.execute(
    sql`TRUNCATE rooms, tenants, users, tariffs, legacy_documents, legacy_issues, audit_log CASCADE`,
  );
});

async function load(overrides: Partial<LegacyData>) {
  const dump = await readDump(await writeDump(legacyData(overrides)));
  const options = { vault, legacyKey, waterFee: 50_000, commit: true };
  expect((await importLegacy(db, dump, options)).saved).toBe(true);
}
const open = () => listLegacyIssues(db, { resolved: false });
const idsOf = async (code: string) =>
  (await open()).filter((row) => row.code === code).map((row) => row.id);
const invoiceId = async (name: string) => {
  const [row] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.legacyId, hex(name)));
  return row.id;
};

const twins = {
  bills: [
    // The first one has money, so the import does not choose.
    bill("bill1", {
      month: "2026-02",
      status: "paid",
      paid_amount: 2_350_000,
    }),
    bill("bill2", {
      month: "2026-02",
      created_at: new Date("2026-01-10T03:00:05Z"),
    }),
  ],
  payments: [payment("payment1", "bill1", { amount: 2_350_000 })],
};

it("links every issue to its record", async () => {
  await load({
    ...twins,
    tenants: [{ ...legacyData().tenants[0], rental_status: "Đã kết thúc" }],
  });
  const rows = await open();
  const [tenant] = await db.select().from(tenants);
  expect(rows.map((row) => [row.code, row.href])).toEqual(
    expect.arrayContaining([
      ["duplicate_invoice", `/invoices/${await invoiceId("bill1")}`],
      ["duplicate_invoice", `/invoices/${await invoiceId("bill2")}`],
      ["status_of_tenant", `/tenants/${tenant.id}`],
    ]),
  );
});

it("clears the flag of an invoice once all its issues are checked", async () => {
  await load({
    bills: [bill("bill1", { total: 2_400_000, status: "paid" })],
  });
  const codes = (await open()).map((row) => row.code);
  expect(codes).toContain("total_differs");
  const flagged = async () =>
    (await db.select().from(invoices)).map((row) => row.needsReview);
  expect(await flagged()).toEqual([true]);

  const [first, ...others] = await open();
  await resolveLegacyIssues(db, actor, [first.id]);
  expect(await flagged()).toEqual([others.length > 0]);
  await resolveLegacyIssues(
    db,
    actor,
    others.map((row) => row.id),
  );
  expect(await flagged()).toEqual([false]);
  expect(await open()).toEqual([]);
  expect(await listLegacyIssues(db, { resolved: true })).toHaveLength(
    codes.length,
  );
  const log = await db.select().from(auditLog);
  expect(log.map((row) => row.action)).toEqual(
    codes.map(() => "legacy_issue.resolved"),
  );
});

it("counts only the issues still to check", async () => {
  expect(await countOpenIssues(db)).toBe(0);
  await load({ bills: [bill("bill1", { total: 2_400_000 })] });
  const ids = (await open()).map((row) => row.id);
  expect(await countOpenIssues(db)).toBe(ids.length);
  expect(ids).not.toHaveLength(0);
  await resolveLegacyIssues(db, actor, ids);
  expect(await countOpenIssues(db)).toBe(0);
});

it("needs one of two invoices to be voided first", async () => {
  await load(twins);
  const ids = await idsOf("duplicate_invoice");
  await expect(resolveLegacyIssues(db, actor, ids)).rejects.toThrow(
    "Phòng 101 có nhiều hóa đơn tháng 02/2026",
  );
  expect(await idsOf("duplicate_invoice")).toHaveLength(2);

  await voidInvoice(db, actor, {
    invoiceId: await invoiceId("bill2"),
    reason: "Trùng",
  });
  await resolveLegacyIssues(db, actor, await idsOf("duplicate_invoice"));
  expect(await idsOf("duplicate_invoice")).toEqual([]);
  const rows = await db.select().from(invoices);
  expect(rows.map((row) => row.needsReview)).toEqual([false, false]);
});

it("clears a rebuilt contract after its last invoice is checked", async () => {
  const room = { room_id: hex("room101") };
  await load({
    contracts: [],
    electric_readings: [],
    bills: [bill("bill1", room), bill("bill2", { ...room, month: "2026-02" })],
  });
  const flagged = async () =>
    (await db.select().from(contracts)).map((row) => row.needsReview);
  const [first, second] = await idsOf("rebuilt_contract");
  await resolveLegacyIssues(db, actor, [first]);
  expect(await flagged()).toEqual([true]);
  await resolveLegacyIssues(db, actor, [second]);
  expect(await flagged()).toEqual([false]);
});

it("keeps the flag of tenants that still share a national ID", async () => {
  const [tenant] = legacyData().tenants;
  await load({ tenants: [tenant, { ...tenant, _id: oid("copy") }] });
  await resolveLegacyIssues(
    db,
    actor,
    (await open()).map((row) => row.id),
  );
  expect(await open()).toEqual([]);
  const rows = await db.select().from(tenants);
  expect(rows.map((row) => row.needsReview).sort()).toEqual([false, true]);
});
