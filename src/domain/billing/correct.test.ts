import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import {
  auditLog,
  contracts,
  invoiceLines,
  meterReadings,
  tariffs,
} from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { correctInvoice } from "./correct";
import { issueMonthlyInvoice, voidInvoice } from "./invoices";
import { recordPayment, recordRefund, reversePayment } from "./payments";
import { contractInvoices, getInvoice } from "./queries";
import { settleContract } from "./settlement";
import { loadIncome } from "./statistics";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

/** June with 100 kWh: 2,000,000 + 350,000 + 50,000. */
async function billedJune() {
  const { id: contractId } = await addContract(db);
  await issueMonthlyInvoice(db, actor, { contractId, period: "2027-05" });
  const { id } = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-06",
    reading: { currentIndex: 1100 },
  });
  return { contractId, id };
}

const correct = (
  invoiceId: string,
  values: { rent?: number; currentIndex?: number },
) => correctInvoice(db, actor, { invoiceId, ...values });

async function incomeByDay() {
  const days: Record<string, number> = {};
  for (const { date, amount } of await loadIncome(db)) {
    days[date] = (days[date] ?? 0) + amount;
  }
  return days;
}

describe("correctInvoice", () => {
  it("does not replace an invoice when another tab collected money", async () => {
    const { id } = await billedJune();
    await recordPayment(db, actor, payment(id, 400000));
    const change = { invoiceId: id, currentIndex: 1050 };
    await expect(correctInvoice(db, actor, change, 0)).rejects.toThrow(
      "đã thay đổi",
    );
    expect(await getInvoice(db, id)).toMatchObject({
      paid: 400000,
      voidedAt: null,
    });
    await correctInvoice(db, actor, change, 400000);
  });

  it("requires reversal of active payments even when a refund offsets the full amount", async () => {
    const contract = await addContract(db);
    const original = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2027-05",
    });
    await recordPayment(db, actor, payment(original.id, 2000000));
    const { id } = await correct(original.id, { rent: 0 });
    await recordRefund(db, actor, payment(id, 1950000));
    await expect(
      voidInvoice(db, actor, { invoiceId: id, reason: "Nhầm" }),
    ).rejects.toThrow("hoàn tác");
    expect((await getInvoice(db, id)).voidedAt).toBeNull();
  });

  it("replaces the invoice and keeps the payments and their days", async () => {
    const { contractId, id } = await billedJune();
    await recordPayment(db, actor, {
      ...payment(id, 2_400_000),
      method: "transfer",
      note: "Vietcombank",
    });
    const income = await incomeByDay();

    const corrected = await correct(id, { currentIndex: 1040 });

    const before = await getInvoice(db, id);
    expect(before.voidedAt).not.toBeNull();
    expect(before.paid).toBe(0);
    const after = await getInvoice(db, corrected.id);
    expect(after).toMatchObject({
      total: 2_190_000,
      paid: 2_400_000,
      due: -210_000,
      status: "refund_due",
    });
    expect(after.payments).toMatchObject([
      {
        amount: 2_400_000,
        method: "transfer",
        note: "Vietcombank",
        paidAt: new Date("2027-06-20T03:00:00Z"),
      },
    ]);
    expect(await incomeByDay()).toEqual(income);
    const active = await contractInvoices(db, contractId);
    expect(active.map((invoice) => invoice.period)).toEqual([
      "2027-05",
      "2027-06",
    ]);
    // What was paid too much can be given back.
    await recordRefund(db, actor, payment(corrected.id, 210_000));
    expect((await getInvoice(db, corrected.id)).status).toBe("paid");
  });

  it("measures the next month from the corrected index", async () => {
    const { contractId, id } = await billedJune();
    await correct(id, { currentIndex: 1040 });
    const july = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-07",
      reading: { currentIndex: 1100 },
    });
    expect((await getInvoice(db, july.id)).lines[1].quantity).toBe(60);
    const readings = await db
      .select()
      .from(meterReadings)
      .where(
        and(
          eq(meterReadings.contractId, contractId),
          eq(meterReadings.period, "2027-06"),
        ),
      );
    expect(readings.filter(({ voidedAt }) => !voidedAt)).toHaveLength(1);
  });

  it("changes only the rent of this invoice, with the prices of then", async () => {
    const { contractId, id } = await billedJune();
    await db
      .update(contracts)
      .set({ rent: 9_000_000 })
      .where(eq(contracts.id, contractId));
    const { roomId } = await getContract(contractId);
    await db.insert(tariffs).values({
      roomId,
      electricityPrice: 9999,
      waterFee: 99_999,
      effectiveFrom: "2027-01-01",
    });

    const { id: corrected } = await correct(id, { rent: 1_500_000 });

    const { lines, reading } = await withReading(corrected);
    expect(
      lines.map(({ description, amount }) => [description, amount]),
    ).toEqual([
      ["Tiền phòng tháng 06/2027", 1_500_000],
      ["Tiền điện tháng 05/2027", 350_000],
      ["Tiền nước tháng 06/2027", 50_000],
    ]);
    expect(reading).toMatchObject({ previousIndex: 1000, currentIndex: 1100 });
    expect((await getContract(contractId)).rent).toBe(9_000_000);
  });

  it("keeps the kWh of a replaced meter", async () => {
    const { id: contractId } = await addContract(db);
    await issueMonthlyInvoice(db, actor, { contractId, period: "2027-05" });
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: {
        currentIndex: 30,
        replacedMeter: { finalIndex: 1070, newStartIndex: 0 },
      },
    });
    const corrected = await correct(id, { currentIndex: 20 });
    expect((await getInvoice(db, corrected.id)).lines[1].quantity).toBe(90);
  });

  it("leaves out payments that were reversed", async () => {
    const { id } = await billedJune();
    const wrong = await recordPayment(db, actor, payment(id, 300_000));
    await reversePayment(db, actor, { paymentId: wrong.id, reason: "Nhầm" });
    await recordPayment(db, actor, payment(id, 1_000_000));
    const corrected = await getInvoice(
      db,
      (await correct(id, { currentIndex: 1110 })).id,
    );
    expect(corrected.payments.map(({ amount }) => amount)).toEqual([1_000_000]);
    expect(corrected).toMatchObject({ due: 1_435_000, status: "partial" });
  });

  it("refuses an index that a later month was measured from", async () => {
    const { contractId, id } = await billedJune();
    await recordPayment(db, actor, payment(id, 1_000_000));
    await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-07",
      reading: { currentIndex: 1200 },
    });
    await expect(correct(id, { currentIndex: 1040 })).rejects.toThrow(
      "07/2027",
    );
    // Nothing was half done.
    expect(await getInvoice(db, id)).toMatchObject({
      voidedAt: null,
      paid: 1_000_000,
    });
    // The rent does not depend on it.
    await correct(id, { rent: 1_900_000 });
  });

  it("refuses a lower index than before, and no change", async () => {
    const { id } = await billedJune();
    await expect(correct(id, { currentIndex: 900 })).rejects.toThrow("nhỏ hơn");
    await expect(
      correct(id, { currentIndex: 1100, rent: 2_000_000 }),
    ).rejects.toThrow("Chưa có gì thay đổi");
  });

  it("corrects once when sent twice at the same time", async () => {
    const { contractId, id } = await billedJune();
    const results = await Promise.allSettled([
      correct(id, { currentIndex: 1040 }),
      correct(id, { currentIndex: 1040 }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(await contractInvoices(db, contractId)).toHaveLength(2);
  });

  it("refuses a settlement and an ended contract", async () => {
    const { contractId, id } = await billedJune();
    const settlement = await settleContract(db, actor, {
      contractId,
      endedOn: "2027-06-30",
      reading: { currentIndex: 1150 },
      waterMonths: 0,
      charges: [],
      extraRefund: 0,
    });
    await expect(correct(id, { rent: 1 })).rejects.toThrow("thanh lý");
    await expect(correct(settlement.id, { rent: 1 })).rejects.toThrow(
      "thanh lý",
    );
  });

  it("logs the totals and both invoices", async () => {
    const { id } = await billedJune();
    const corrected = await correct(id, { rent: 1_900_000 });
    const logged = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, id));
    expect(
      logged.find(({ action }) => action === "invoice.corrected")?.details,
    ).toMatchObject({
      replacedBy: corrected.id,
      before: 2_400_000,
      after: 2_300_000,
    });
  });
});

async function getContract(id: string) {
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, id));
  return contract;
}

async function withReading(invoiceId: string) {
  const invoice = await getInvoice(db, invoiceId);
  const [reading] = await db
    .select()
    .from(meterReadings)
    .where(eq(meterReadings.id, invoice.readingId ?? ""));
  return { ...invoice, reading };
}

it("requires a fresh confirmation when a correction makes usage unusually high", async () => {
  const { contractId } = await billedJune();
  const issue = (period: string, currentIndex: number) =>
    issueMonthlyInvoice(db, actor, {
      contractId,
      period,
      reading: { currentIndex },
    });
  await issue("2027-07", 1200);
  const august = await issue("2027-08", 1250);
  const request = { invoiceId: august.id, currentIndex: 1510 };
  await expect(correctInvoice(db, actor, request)).rejects.toThrow("xác nhận");
  await expect(
    correctInvoice(db, actor, { ...request, confirmedUsage: 300 }),
  ).rejects.toThrow("xác nhận");
  expect((await getInvoice(db, august.id)).voidedAt).toBeNull();
  const fixed = await correctInvoice(db, actor, {
    ...request,
    confirmedUsage: 310,
  });
  expect((await getInvoice(db, fixed.id)).total).toBe(3_135_000);
});

it("never multiplies a lump sum from an old invoice as a kWh price", async () => {
  const { id } = await billedJune();
  await db
    .update(invoiceLines)
    .set({ quantity: 1, unitPrice: 350_000 })
    .where(
      and(eq(invoiceLines.invoiceId, id), eq(invoiceLines.kind, "electricity")),
    );
  await expect(correct(id, { currentIndex: 1090 })).rejects.toThrow("đơn giá");
  expect((await getInvoice(db, id)).voidedAt).toBeNull();
  const rentOnly = await correct(id, { rent: 1_950_000 });
  expect((await getInvoice(db, rentOnly.id)).total).toBe(2_350_000);
});

it("does not let a correction erase the old meter before a replacement", async () => {
  const { id, contractId } = await billedJune();
  await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-07",
    reading: {
      currentIndex: 1050,
      replacedMeter: { finalIndex: 1110, newStartIndex: 1000 },
    },
  });
  await expect(correct(id, { currentIndex: 1000 })).rejects.toThrow("07/2027");
});
