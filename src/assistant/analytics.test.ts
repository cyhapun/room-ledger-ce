import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { rooms } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { recordPayment } from "@/domain/billing/payments";
import { actor, addContract, payment } from "@/domain/billing/testing";
import { analytics, summarizeAnalytics } from "./analytics";

const rows = [
  { room: "2", period: "2026-12", value: 100 },
  { room: "2", period: "2027-01", value: 100 },
  { room: "10", period: "2027-01", value: 200 },
  { room: "4", period: "2027-01", value: 80 },
];

it("ranks grouped balances with stable ties and counts the full population", () => {
  expect(
    summarizeAnalytics(
      "query_records",
      { metric: "monthly_due", limit: 1 },
      rows,
    ),
  ).toMatchObject({
    rows: [{ room: "2", value: 200 }],
    cutoffTie: true,
    count: 3,
  });
  expect(
    summarizeAnalytics(
      "aggregate",
      { metric: "monthly_due", operation: "count", group: "room" },
      rows,
    ),
  ).toMatchObject({
    value: 3,
    group: "room",
    distinctRooms: 3,
    matchingRecords: 4,
  });
  expect(
    summarizeAnalytics(
      "aggregate",
      {
        metric: "monthly_due",
        operation: "count",
        group: "record",
      },
      rows,
    ),
  ).toMatchObject({
    value: 4,
    group: "record",
    distinctRooms: 3,
    matchingRecords: 4,
  });
});

it("filters each comparison period and distinguishes absence from zero", () => {
  const filter = {
    metric: "electricity",
    period: "2026-12",
    otherPeriod: "2027-01",
  };
  expect(summarizeAnalytics("compare_periods", filter, rows)).toMatchObject({
    value: 100,
    second: 380,
    change: 280,
    percent: 280,
  });
  expect(
    summarizeAnalytics("compare_periods", { ...filter, room: 10 }, rows),
  ).toMatchObject({ value: null, second: 200, change: null, percent: null });
  expect(
    summarizeAnalytics(
      "compare_periods",
      { ...filter, metric: "revenue", room: 10 },
      rows,
    ),
  ).toMatchObject({ value: 0, second: 200, change: 200, percent: null });
});

it("uses the receipt month for revenue and the invoice period for unpaid amounts", async () => {
  const db = await createTestDatabase();
  try {
    const contract = await addContract(db);
    await db
      .update(rooms)
      .set({ number: "9" })
      .where(eq(rooms.id, contract.roomId));
    const bill = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2027-05",
    });
    await recordPayment(db, actor, {
      ...payment(bill.id, 700000),
      paidAt: new Date("2027-05-31T18:00:00Z"),
    });
    expect(
      await analytics(db, "compare_periods", {
        metric: "revenue",
        period: "2027-05",
        otherPeriod: "2027-06",
        room: 9,
      }),
    ).toMatchObject({
      value: 0,
      second: 700000,
      change: 700000,
      percent: null,
    });
    expect(
      await analytics(db, "query_records", {
        metric: "monthly_due",
        period: "2027-05",
        room: 9,
      }),
    ).toMatchObject({ rows: [{ room: "9", value: 1350000 }] });
    expect(
      await analytics(db, "aggregate", {
        metric: "monthly_due",
        period: "2027-06",
        operation: "count",
      }),
    ).toMatchObject({ value: 0 });
  } finally {
    await db.$client.close();
  }
});
