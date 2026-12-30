import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { contracts, meterReadings } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { recordAudit } from "@/domain/audit/log";
import { issueMonthlyInvoice, voidInvoice } from "./invoices";
import { meterHistory } from "./meter-history";
import { recordPayment, recordRefund, reversePayment } from "./payments";
import { settleContract } from "./settlement";
import {
  electricityByMonth,
  listReadings,
  loadIncome,
  monthSchedule,
  sumByContract,
  sumByMonth,
} from "./statistics";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeEach(async () => {
  db = await createTestDatabase();
});

const issue = (contractId: string, period: string, currentIndex?: number) =>
  issueMonthlyInvoice(db, actor, {
    contractId,
    period,
    reading: currentIndex === undefined ? undefined : { currentIndex },
  });
const totalIncome = async () =>
  (await loadIncome(db)).reduce((sum, { amount }) => sum + amount, 0);

describe("loadIncome", () => {
  it("adds up payments by the day in Vietnam and takes off reversals", async () => {
    const { id } = await addContract(db);
    const may = await issue(id, "2027-05");
    const pay = (amount: number, paidAt: string) =>
      recordPayment(db, actor, {
        ...payment(may.id, amount),
        paidAt: new Date(paidAt),
      });
    await pay(500_000, "2027-05-31T10:00:00Z");
    // Already June 1 in Vietnam.
    await pay(700_000, "2027-05-31T18:00:00Z");
    expect(await loadIncome(db)).toEqual([
      { contractId: id, date: "2027-05-31", amount: 500_000 },
      { contractId: id, date: "2027-06-01", amount: 700_000 },
    ]);
    const wrong = await pay(100_000, "2027-06-02T03:00:00Z");
    await reversePayment(db, actor, { paymentId: wrong.id, reason: "Nhầm" });
    expect(await totalIncome()).toBe(1_200_000);
  });

  async function settle(currentIndex: number) {
    const { id: contractId } = await addContract(db);
    const may = await issue(contractId, "2027-05");
    await recordPayment(db, actor, payment(may.id, 1_500_000));
    // 500,000 of rent is still owed and moves to the settlement.
    const settlement = await settleContract(db, actor, {
      contractId,
      endedOn: "2027-05-31",
      reading: { currentIndex },
    });
    return settlement.id;
  }

  it("counts the part of the deposit that was kept, not its return", async () => {
    // 500,000 debt + 350,000 electricity + 50,000 water of a 1,000,000 deposit
    const id = await settle(1100);
    expect(await totalIncome()).toBe(1_500_000 + 900_000);
    const refund = await recordRefund(db, actor, payment(id, 100_000));
    expect(await totalIncome()).toBe(2_400_000);
    await reversePayment(db, actor, { paymentId: refund.id, reason: "Nhầm" });
    expect(await totalIncome()).toBe(2_400_000);
  });

  it("counts the whole deposit when the tenant still owes money", async () => {
    // 500,000 debt + 700,000 electricity + 50,000 water
    const id = await settle(1200);
    expect(await totalIncome()).toBe(2_500_000);
    await recordPayment(db, actor, payment(id, 250_000));
    expect(await totalIncome()).toBe(2_750_000);
  });
});

describe("sumByMonth", () => {
  it("fills the months without any amount", () => {
    expect(
      sumByMonth(
        [
          { date: "2027-05-02", amount: 1 },
          { date: "2027-05-30", amount: 2 },
          { date: "2027-07-01", amount: 4 },
        ],
        "2027-05",
        "2027-07",
      ),
    ).toEqual([
      { period: "2027-05", amount: 3 },
      { period: "2027-06", amount: 0 },
      { period: "2027-07", amount: 4 },
    ]);
  });
});

describe("electricityByMonth", () => {
  it("adds up rooms and leaves out void and doubtful readings", async () => {
    const first = await addContract(db);
    const second = await addContract(db);
    for (const { id } of [first, second]) {
      await issue(id, "2027-05");
    }
    await issue(first.id, "2027-06", 1100);
    const wrong = await issue(second.id, "2027-06", 1500);
    await voidInvoice(db, actor, { invoiceId: wrong.id, reason: "Nhầm" });
    await issue(second.id, "2027-06", 1150);
    await db.insert(meterReadings).values({
      roomId: first.roomId,
      period: "2027-06",
      previousIndex: 1100,
      currentIndex: 10,
      unitPrice: 3500,
      needsReview: true,
    });

    const { months, toReview } = await electricityByMonth(db);
    expect(months).toMatchObject([
      {
        period: "2027-06",
        total: 250,
        rooms: [
          { roomId: second.roomId, usage: 150 },
          { roomId: first.roomId, usage: 100 },
        ],
      },
    ]);
    expect(toReview).toBe(1);
  });
});

describe("listReadings", () => {
  it("shows the use on both meters, newest month first", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    await issue(id, "2027-06", 1100);
    await issueMonthlyInvoice(db, actor, {
      contractId: id,
      period: "2027-07",
      reading: {
        currentIndex: 30,
        replacedMeter: { finalIndex: 1120, newStartIndex: 0 },
      },
    });
    expect(await listReadings(db, "2027")).toMatchObject([
      { period: "2027-07", previousIndex: 0, currentIndex: 30, usage: 50 },
      { period: "2027-06", previousIndex: 1000, currentIndex: 1100 },
    ]);
    expect(await listReadings(db, "2027-06")).toHaveLength(1);
    expect(await listReadings(db)).toHaveLength(2);
    expect(await listReadings(db, "2026")).toEqual([]);
  });
});

describe("monthSchedule", () => {
  it("sorts rooms by due day and tells which still need an invoice", async () => {
    const billed = await addContract(db, { startDate: "2027-05-05" });
    await issue(billed.id, "2027-05");
    await addContract(db, { startDate: "2027-05-10" });
    await addContract(db, { startDate: "2027-05-20" });
    await addContract(db, { startDate: "2027-05-23" });
    await addContract(db, { startDate: "2027-05-24" });
    await addContract(db, { startDate: "2027-06-01" });
    const ended = await addContract(db, { startDate: "2027-05-11" });
    await db
      .update(contracts)
      .set({ endedOn: "2027-05-12" })
      .where(eq(contracts.id, ended.id));

    const schedule = await monthSchedule(db, "2027-05-20");
    expect(schedule.map(({ dueOn, status }) => [dueOn, status])).toEqual([
      ["2027-05-05", "invoiced"],
      ["2027-05-10", "overdue"],
      ["2027-05-20", "soon"],
      ["2027-05-23", "soon"],
      ["2027-05-24", "later"],
    ]);
  });
});

describe("sumByContract", () => {
  it("adds up each contract from the given day on", () => {
    const income = [
      { contractId: "a", date: "2027-05-31", amount: 1 },
      { contractId: "a", date: "2027-06-01", amount: 10 },
      { contractId: "b", date: "2027-06-02", amount: 5 },
      { contractId: "a", date: "2027-06-03", amount: -2 },
    ];
    expect([...sumByContract(income, "2027-06-01")]).toEqual([
      ["a", 8],
      ["b", 5],
    ]);
    expect(sumByContract(income, "").get("a")).toBe(9);
  });
});

it("deducts only the refund beyond the deposit, including installments and undo", async () => {
  const { id: contractId } = await addContract(db);
  const may = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-05",
  });
  await recordPayment(db, actor, payment(may.id, 2_000_000));
  const { id } = await settleContract(db, actor, {
    contractId,
    endedOn: "2027-05-31",
    reading: { currentIndex: 1000 },
    extraRefund: 250_000,
  });
  // 50,000 water and 250,000 returned rent. Refund 1,200,000 including the deposit.
  await recordRefund(db, actor, payment(id, 800_000));
  expect(await totalIncome()).toBe(2_000_000);
  const refund = await recordRefund(db, actor, payment(id, 400_000));
  expect(await totalIncome()).toBe(1_800_000);
  await reversePayment(db, actor, { paymentId: refund.id, reason: "Nhầm" });
  expect(await totalIncome()).toBe(2_000_000);
});

it("counts a negotiated rent charge and retained deposit once, without waived power", async () => {
  const { id: contractId } = await addContract(db);
  const may = await issue(contractId, "2027-05");
  await recordPayment(db, actor, payment(may.id, 2_000_000));
  const result = await settleContract(db, actor, {
    contractId,
    endedOn: "2027-06-26",
    reading: { currentIndex: 1100 },
    waterPeriods: ["2027-06"],
    agreement: {
      rent: "charge",
      rentAmount: 150000,
      retain: 100000,
      waiveElectricity: true,
    },
  });
  expect(await totalIncome()).toBe(2350000);
  await recordRefund(db, actor, payment(result.id, 650000));
  expect(await totalIncome()).toBe(2350000);
});

it("keeps vacancy consumption out of both leases in a same-month handover", async () => {
  const lease = await addContract(db);
  await issue(lease.id, "2027-05");
  await issue(lease.id, "2027-06", 1100);
  await settleContract(db, actor, {
    contractId: lease.id,
    endedOn: "2027-06-23",
    reading: { currentIndex: 1130 },
  });
  const next = await addContract(db, {
    roomId: lease.roomId,
    startDate: "2027-06-25",
    startMeterIndex: 1135,
  });
  await recordAudit(db, actor, "contract.created", next.id, {
    handover: { previousIndex: 1130, reason: "Điện phòng trống" },
  });
  await issue(next.id, "2027-06");
  await issue(next.id, "2027-07", 1215);
  expect(
    (await meterHistory(db, "2027-06")).map((r) => [r.event, r.usage, r.note]),
  ).toEqual([
    ["Nhận phòng", null, "Chủ trọ chịu 5 kWh khi phòng trống"],
    ["Trả phòng", 30, undefined],
    ["Định kỳ", 100, undefined],
  ]);
  expect((await listReadings(db, "2027-07"))[0].usage).toBe(80);
});
