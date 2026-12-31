import { expect, it } from "vitest";
import { summarizeAnalytics } from "./analytics";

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
  ).toMatchObject({ value: 3 });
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
