import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { contracts, contractTenants, tenants } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { recordPayment } from "@/domain/billing/payments";
import { actor, addContract, payment } from "@/domain/billing/testing";
import { loadDashboard } from "./service";

let db: Database;
beforeEach(async () => {
  db = await createTestDatabase();
});

describe("loadDashboard", () => {
  it("works before anything is recorded", async () => {
    const empty = await loadDashboard(db, "2027-02-10");
    expect(empty).toMatchObject({
      rooms: { total: 0, rented: 0 },
      toBill: [],
      unpaid: [],
      debt: 0,
    });
    expect(empty.income.months).toEqual([{ period: "2027-02", amount: 0 }]);
    expect(empty.daysInMonth).toBe(28);
  });

  it("sums up rooms, tenants, debts and income", async () => {
    const current = await addContract(db);
    const ended = await addContract(db, {
      startDate: "2027-03-02",
      endedOn: "2027-06-10",
    });
    const people = await db
      .insert(tenants)
      .values([{ fullName: "An" }, { fullName: "Bình" }])
      .returning();
    await db.insert(contractTenants).values([
      { contractId: current.id, tenantId: people[0].id, isPrimary: true },
      { contractId: ended.id, tenantId: people[0].id, isPrimary: true },
      { contractId: ended.id, tenantId: people[1].id, isPrimary: false },
    ]);
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId: current.id,
      period: "2027-05",
    });
    await recordPayment(db, actor, payment(id, 500_000));

    const shown = await loadDashboard(db, "2027-06-20");
    expect(shown.rooms).toEqual({ total: 2, rented: 1 });
    expect(shown.toBill).toMatchObject([{ period: "2027-06" }]);
    expect(shown.unpaid.map((invoice) => invoice.id)).toEqual([id]);
    expect(shown.debt).toBe(1_500_000);
    expect(shown.income.thisMonth).toBe(500_000);
    expect(shown.income.days).toHaveLength(30);
    expect(shown.income.days.at(-1)).toEqual({
      date: "2027-06-20",
      amount: 500_000,
    });
    expect(shown.moves.months).toEqual([
      { period: "2027-03", starts: 1, ends: 0 },
      { period: "2027-04", starts: 0, ends: 0 },
      { period: "2027-05", starts: 1, ends: 0 },
      { period: "2027-06", starts: 0, ends: 1 },
    ]);
    const label = {
      roomNumber: expect.any(String),
      tenantName: "An",
      startDate: "2027-05-20",
      length: { months: 1, days: 0 },
      plannedEndDate: null,
      endedOn: null,
      rent: 2000000,
      started: true,
    };
    expect(shown.incomeByContract.days).toEqual([
      {
        ...label,
        contractId: current.id,
        renting: true,
        amount: 500_000,
        firstEntry: "2027-06-20",
        lastEntry: "2027-06-20",
      },
    ]);
    expect(shown.stays).toEqual([
      {
        ...label,
        contractId: current.id,
        startDate: "2027-05-20",
        length: { months: 1, days: 0 },
        totalDays: 31,
      },
    ]);
    expect(shown.moves.days.find(({ ends }) => ends > 0)?.date).toBe(
      "2027-06-10",
    );
  });

  it("separates income dates from the contract term and handles an empty window", async () => {
    const current = await addContract(db, { plannedEndDate: "2027-12-20" });
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId: current.id,
      period: "2027-05",
    });
    await recordPayment(db, actor, payment(id, 500000));
    await recordPayment(db, actor, {
      ...payment(id, 200000),
      paidAt: new Date("2027-07-31T18:00:00Z"),
    });
    const shown = await loadDashboard(db, "2028-01-10");
    expect(shown.incomeByContract.all[0]).toMatchObject({
      amount: 700000,
      firstEntry: "2027-06-20",
      lastEntry: "2027-08-01",
      plannedEndDate: "2027-12-20",
      renting: true,
    });
    expect(shown.incomeByContract[6][0]).toMatchObject({
      amount: 200000,
      firstEntry: "2027-08-01",
      lastEntry: "2027-08-01",
    });
    expect(shown.incomeByContract.days[0]).toMatchObject({
      amount: 0,
      firstEntry: null,
      lastEntry: null,
    });
  });
  it("stops counting duration at checkout even when a payment is recorded later", async () => {
    const contract = await addContract(db);
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2027-05",
    });
    await recordPayment(db, actor, payment(id, 500000));
    await db.update(contracts).set({ endedOn: "2027-06-15" });
    const shown = await loadDashboard(db, "2027-08-20");
    expect(shown.incomeByContract.all[0]).toMatchObject({
      renting: false,
      endedOn: "2027-06-15",
      length: { months: 0, days: 26 },
      lastEntry: "2027-06-20",
    });
    expect(shown.stays).toEqual([]);
  });
});
