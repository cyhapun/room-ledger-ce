import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, contracts, invoices, tariffs } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import {
  describeMonth,
  issueMonthlyInvoice,
  recordMonthlyReading,
  voidInvoice,
} from "./invoices";
import { recordPayment, reversePayment } from "./payments";
import {
  contractInvoices,
  contractReadings,
  getInvoice,
  outstandingDebt,
} from "./queries";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

const issue = (contractId: string, period: string, currentIndex?: number) =>
  issueMonthlyInvoice(db, actor, {
    contractId,
    period,
    reading: currentIndex === undefined ? undefined : { currentIndex },
  });

describe("issueMonthlyInvoice", () => {
  it("requires confirmation for the actual unusual usage", async () => {
    const { id: contractId } = await addContract(db);
    await issue(contractId, "2027-05");
    await issue(contractId, "2027-06", 1040);
    await issue(contractId, "2027-07", 1080);
    const request = {
      contractId,
      period: "2027-08",
      reading: { currentIndex: 1280 },
    };
    for (const confirmedUsage of [undefined, 199]) {
      await expect(
        issueMonthlyInvoice(db, actor, { ...request, confirmedUsage }),
      ).rejects.toThrow("xác nhận");
    }
    expect(await contractInvoices(db, contractId)).toHaveLength(3);
    await issueMonthlyInvoice(db, actor, { ...request, confirmedUsage: 200 });
    expect(await contractInvoices(db, contractId)).toHaveLength(4);
  });

  it("rejects a stale rent or electricity price without recording a reading", async () => {
    const contract = await addContract(db);
    const contractId = contract.id;
    const first = { contractId, period: "2027-05" };
    const month = await describeMonth(db, contract, first.period);
    await db
      .update(contracts)
      .set({ rent: 900000 })
      .where(eq(contracts.id, contractId));
    await expect(issueMonthlyInvoice(db, actor, first, month)).rejects.toThrow(
      "đã thay đổi",
    );
    await issue(contractId, first.period);
    const request = {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1040 },
    };
    const before = await describeMonth(
      db,
      { ...contract, rent: 900000 },
      request.period,
    );
    await db.insert(tariffs).values({
      roomId: contract.roomId,
      effectiveFrom: "2027-05-01",
      electricityPrice: 3100,
      waterFee: 50000,
    });
    await expect(
      issueMonthlyInvoice(db, actor, request, before),
    ).rejects.toThrow("đã thay đổi");
    expect(await contractReadings(db, contractId)).toHaveLength(0);
    const after = await describeMonth(
      db,
      { ...contract, rent: 900000 },
      request.period,
    );
    await issueMonthlyInvoice(db, actor, request, after);
  });

  it("bills a full first month, then rent with last month's electricity", async () => {
    const { id } = await addContract(db);
    const may = await getInvoice(db, (await issue(id, "2027-05")).id);
    const june = await getInvoice(db, (await issue(id, "2027-06", 1100)).id);

    expect(may.lines.map((line) => line.description)).toEqual([
      "Tiền phòng tháng 05/2027",
      "Tiền nước tháng 05/2027",
    ]);
    expect(may.total).toBe(2_050_000);
    expect(
      june.lines.map(({ description, amount }) => [description, amount]),
    ).toEqual([
      ["Tiền phòng tháng 06/2027", 2_000_000],
      ["Tiền điện tháng 05/2027", 350_000],
      ["Tiền nước tháng 06/2027", 50_000],
    ]);
    expect(june).toMatchObject({ total: 2_400_000, status: "unpaid" });
  });

  it("refuses a second invoice for a month (legacy defect 2)", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    await expect(issue(id, "2027-05")).rejects.toThrow("Đã có hóa đơn");
    expect(await contractInvoices(db, id)).toHaveLength(1);
  });

  it("refuses an index below the previous one (legacy defect 4)", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    await expect(issue(id, "2027-06", 100)).rejects.toThrow("nhỏ hơn");
    expect(await contractInvoices(db, id)).toHaveLength(1);
  });

  it("measures each month from the previous reading", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    await issue(id, "2027-06", 1100);
    const july = await getInvoice(db, (await issue(id, "2027-07", 1130)).id);
    expect(july.lines[1].quantity).toBe(30);
  });

  it("counts both meters when one was replaced", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const june = await issueMonthlyInvoice(db, actor, {
      contractId: id,
      period: "2027-06",
      reading: {
        currentIndex: 45,
        replacedMeter: { finalIndex: 1060, newStartIndex: 5 },
      },
    });
    expect((await getInvoice(db, june.id)).lines[1].quantity).toBe(100);
  });

  it.each([
    ["a skipped month", "2027-07", 1100, "06/2027"],
    ["a month before the contract", "2027-04", undefined, "bắt đầu"],
    ["a missing reading", "2027-06", undefined, "chỉ số điện"],
  ])("refuses %s", async (_, period, index, message) => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    await expect(issue(id, period, index)).rejects.toThrow(message);
  });

  it("refuses utilities in the first month", async () => {
    const { id } = await addContract(db);
    await expect(issue(id, "2027-05", 1100)).rejects.toThrow("tháng đầu");
  });

  it("uses the prices of the month of use, and the room's own first", async () => {
    const { id, roomId } = await addContract(db);
    await db.insert(tariffs).values([
      {
        roomId,
        electricityPrice: 4000,
        waterFee: 60_000,
        effectiveFrom: "2027-05-01",
      },
      {
        roomId,
        electricityPrice: 9000,
        waterFee: 90_000,
        effectiveFrom: "2027-06-01",
      },
    ]);
    await issue(id, "2027-05");
    const june = await getInvoice(db, (await issue(id, "2027-06", 1100)).id);
    expect(june.lines.map((line) => line.unitPrice)).toEqual([
      2_000_000, 4000, 90_000,
    ]);
  });

  it("refuses to bill without prices", async () => {
    const { id } = await addContract(db, { startDate: "2026-10-01" });
    await expect(issue(id, "2026-10")).rejects.toThrow("Chưa có giá điện nước");
  });

  it("keeps an unpaid month separate and reports the debt", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const june = await issue(id, "2027-06", 1100);
    expect((await getInvoice(db, june.id)).total).toBe(2_400_000);
    const debt = await outstandingDebt(db, id);
    expect(debt.total).toBe(4_450_000);
    expect(debt.invoices).toHaveLength(2);
  });

  it("writes an audit entry", async () => {
    const { id } = await addContract(db);
    const invoice = await issue(id, "2027-05");
    const entries = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, invoice.id));
    expect(entries.map((entry) => entry.action)).toEqual(["invoice.issued"]);
  });
});

describe("voidInvoice", () => {
  it("lets the month be issued again from the same index", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const wrong = await issue(id, "2027-06", 1900);
    await voidInvoice(db, actor, { invoiceId: wrong.id, reason: "Ghi nhầm" });
    const right = await getInvoice(db, (await issue(id, "2027-06", 1090)).id);
    expect(right.lines[1].quantity).toBe(90);
    expect((await getInvoice(db, wrong.id)).voidReason).toBe("Ghi nhầm");
  });

  it("keeps the readings after a reissued month consistent", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const june = await issue(id, "2027-06", 1100);
    await issue(id, "2027-07", 1200);
    await voidInvoice(db, actor, { invoiceId: june.id, reason: "Sai" });
    await expect(issue(id, "2027-06", 1090)).rejects.toThrow("phải là 1100");
    await issue(id, "2027-06", 1100);
  });

  it("is refused while money is recorded", async () => {
    const { id } = await addContract(db);
    const { id: invoiceId } = await issue(id, "2027-05");
    const paid = await recordPayment(db, actor, payment(invoiceId, 500_000));
    const attempt = () =>
      voidInvoice(db, actor, { invoiceId, reason: "Nhầm phòng" });
    await expect(attempt()).rejects.toThrow("hoàn tác");
    await reversePayment(db, actor, { paymentId: paid.id, reason: "Nhầm" });
    await attempt();
    await expect(attempt()).rejects.toThrow("trước đó");
  });
});

describe("database constraints", () => {
  // Drizzle wraps the PostgreSQL error, whose code names the broken rule.
  const code = (expected: string) =>
    expect.objectContaining({
      cause: expect.objectContaining({ code: expected }),
    });

  it("rejects overlapping contracts for a room", async () => {
    const { roomId } = await addContract(db, { endedOn: "2027-08-31" });
    const next = {
      roomId,
      rent: 1,
      startMeterIndex: 0,
      startDate: "2027-08-30",
    };
    await expect(db.insert(contracts).values(next)).rejects.toEqual(
      code("23P01"),
    );
    await db.insert(contracts).values({ ...next, startDate: "2027-08-31" });
  });

  it("rejects duplicate invoices unless flagged or void", async () => {
    const { id: contractId } = await addContract(db);
    const row = { contractId, period: "2027-05", kind: "monthly" as const };
    await db
      .insert(invoices)
      .values([
        row,
        { ...row, needsReview: true },
        { ...row, voidedAt: new Date(), voidReason: "Trùng" },
      ]);
    await expect(db.insert(invoices).values(row)).rejects.toEqual(
      code("23505"),
    );
  });
});

it.each([1100, 1120])(
  "reissues a voided month before a replacement ending at %i",
  async (finalIndex) => {
    const { id: contractId } = await addContract(db);
    await issue(contractId, "2027-05");
    const june = await issue(contractId, "2027-06", 1100);
    await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-07",
      reading: {
        currentIndex: 25,
        replacedMeter: { finalIndex, newStartIndex: 5 },
      },
    });
    await voidInvoice(db, actor, { invoiceId: june.id, reason: "Nhầm" });
    await expect(issue(contractId, "2027-06", 1090)).rejects.toThrow("1100");
    const restored = await issue(contractId, "2027-06", 1100);
    expect((await getInvoice(db, restored.id)).total).toBe(2_400_000);
    const august = await issue(contractId, "2027-08", 55);
    expect((await getInvoice(db, august.id)).total).toBe(2_155_000);
  },
);

it("does not charge two missing periods in the later of consecutive voids", async () => {
  const { id } = await addContract(db);
  await issue(id, "2027-05");
  const june = await issue(id, "2027-06", 1050);
  const july = await issue(id, "2027-07", 1100);
  await issue(id, "2027-08", 1150);
  for (const bill of [june, july])
    await voidInvoice(db, actor, { invoiceId: bill.id, reason: "Nhầm" });
  await expect(issue(id, "2027-07", 1100)).rejects.toThrow("06/2027");
  await issue(id, "2027-06", 1050);
  await issue(id, "2027-07", 1100);
  expect((await contractInvoices(db, id)).map((b) => b.total)).toEqual([
    2_050_000, 2_225_000, 2_225_000, 2_225_000,
  ]);
});

it("restores consecutive voids in order on a migrated contract", async () => {
  const { id } = await addContract(db, {
    legacyId: "imported-gap",
    startDate: "2026-12-03",
  });
  await db.insert(tariffs).values({
    effectiveFrom: "2026-12-01",
    waterFee: 50000,
    electricityPrice: 3500,
  });
  await issue(id, "2026-12");
  const jan = await issue(id, "2027-01", 1050);
  const feb = await issue(id, "2027-02", 1100);
  await issue(id, "2027-03", 1150);
  for (const bill of [jan, feb])
    await voidInvoice(db, actor, { invoiceId: bill.id, reason: "Sai kỳ" });
  await expect(issue(id, "2027-02", 1100)).rejects.toThrow("01/2027");
  await issue(id, "2027-01", 1050);
  await issue(id, "2027-02", 1100);
  expect((await contractInvoices(db, id)).map((i) => i.total)).toEqual([
    2050000, 2225000, 2225000, 2225000,
  ]);
});

it("records a monthly index separately and links it once to its invoice", async () => {
  const contract = await addContract(db);
  await issue(contract.id, "2027-05");
  const request = {
    contractId: contract.id,
    period: "2027-06",
    reading: { currentIndex: 1080 },
  };
  const month = await describeMonth(db, contract, request.period);
  const reading = await recordMonthlyReading(db, actor, request, month);
  expect(await contractInvoices(db, contract.id)).toHaveLength(1);
  await expect(recordMonthlyReading(db, actor, request)).rejects.toThrow(
    "Đã ghi",
  );
  await expect(
    issueMonthlyInvoice(db, actor, {
      ...request,
      reading: { currentIndex: 1100 },
    }),
  ).rejects.toThrow("đã ghi");
  const bill = await issueMonthlyInvoice(db, actor, {
    contractId: contract.id,
    period: request.period,
  });
  expect((await getInvoice(db, bill.id))?.readingId).toBe(reading.id);
  expect(await contractReadings(db, contract.id)).toHaveLength(1);
  await expect(issueMonthlyInvoice(db, actor, request)).rejects.toThrow(
    "Đã có hóa đơn",
  );
});
