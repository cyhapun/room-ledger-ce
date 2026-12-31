import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, rooms } from "@/db/schema";
import { PERIOD_PATTERN } from "@/domain/billing/period";
import { loadInvoices } from "@/domain/billing/queries";
import { listReadings, loadIncome } from "@/domain/billing/statistics";

const period = z.string().regex(PERIOD_PATTERN);
const base = z.strictObject({
  metric: z.enum(["revenue", "monthly_due", "settlement_due", "electricity"]),
  room: z.int().min(1).max(99).optional(),
});
const selection = base.extend({ period: period.optional() });
const group = z.enum(["room", "record"]).optional();
export const analyticsTools = {
  query_records: [
    selection.extend({
      order: z.enum(["asc", "desc"]).optional(),
      limit: z.int().min(1).max(36).optional(),
    }),
    "Rank rooms by revenue, unpaid monthly balance, settlement balance or metered usage, with optional period and room filters. Monthly due includes partial payments. Omit period for all periods.",
  ],
  aggregate: [
    selection.extend({
      operation: z.enum(["sum", "count", "min", "max", "mean"]),
      group,
    }),
    "Calculate a metric on matching records. For how many rooms (bao nhiêu phòng), call operation=count, group=room. For how many invoices (bao nhiêu hóa đơn), use group=record. The response returns both distinctRooms and matchingRecords. Use the count that matches the question.",
  ],
  compare_periods: [
    base.extend({ period, otherPeriod: period }),
    "Compare metric totals between explicit earlier and later periods, in that order. Revenue uses Vietnam receipt month. Electricity uses the meter reading's billing period.",
  ],
} as const;
type Metric = z.infer<typeof base>["metric"];
type Row = { room: string; period: string; value: number };
type AnalyticsResult = {
  metric: Metric;
  unit: "VND" | "kWh" | "count";
  basis: string;
  period?: string;
  otherPeriod?: string;
  count?: number;
  group?: "room" | "record";
  matchingRecords?: number;
  distinctRooms?: number;
  rows?: { room: string; value: number }[];
  cutoffTie?: boolean;
  value?: number | null;
  second?: number | null;
  change?: number | null;
  percent?: number | null;
};

function groupRooms(rows: Row[]) {
  const totals = new Map<string, number>();
  for (const { room, value } of rows)
    totals.set(room, (totals.get(room) ?? 0) + value);
  return Array.from(totals, ([room, value]) => ({ room, value }));
}

function total(rows: { value: number }[]) {
  return rows.reduce((sum, row) => sum + row.value, 0);
}

export function summarizeAnalytics(
  name: string,
  args: unknown,
  source: Row[],
): AnalyticsResult {
  const input = z.object(base.shape).parse(args);
  const roomRows = source.filter(
    (row) => !input.room || row.room === String(input.room),
  );
  const metric = input.metric;
  const common = {
    metric,
    unit: metric === "electricity" ? ("kWh" as const) : ("VND" as const),
    basis:
      metric === "revenue"
        ? "vietnam_receipt_month"
        : metric === "electricity"
          ? "meter_billing_period"
          : "invoice_period",
  };
  const during = (month?: string) =>
    roomRows.filter((row) => !month || row.period === month);
  if (name === "compare_periods") {
    const { period, otherPeriod } =
      analyticsTools.compare_periods[0].parse(args);
    if (otherPeriod <= period)
      throw new z.ZodError([
        {
          code: "custom",
          path: ["otherPeriod"],
          message: "Expected a later period",
        },
      ]);
    const earlier = during(period);
    const later = during(otherPeriod);
    const value =
      earlier.length || metric === "revenue" ? total(earlier) : null;
    const second = later.length || metric === "revenue" ? total(later) : null;
    const change = value === null || second === null ? null : second - value;
    const percent =
      change === null || value === null || value === 0
        ? null
        : Math.round((change / Math.abs(value)) * 10000) / 100;
    return { ...common, period, otherPeriod, value, second, change, percent };
  }
  if (name === "query_records") {
    const {
      period,
      order = "desc",
      limit = 20,
    } = analyticsTools.query_records[0].parse(args);
    const sorted = groupRooms(during(period)).sort(
      (a, b) =>
        (order === "asc" ? a.value - b.value : b.value - a.value) ||
        a.room.localeCompare(b.room, "vi", { numeric: true }),
    );
    return {
      ...common,
      period,
      count: sorted.length,
      rows: sorted.slice(0, limit),
      cutoffTie:
        sorted.length > limit &&
        sorted[limit - 1].value === sorted[limit].value,
    };
  }
  const { period, operation, group } = analyticsTools.aggregate[0].parse(args);
  const eligible = during(period);
  const rows = group === "room" ? groupRooms(eligible) : eligible;
  let value: number | null = null;
  if (operation === "count") value = rows.length;
  else if (operation === "sum") {
    if (rows.length || metric === "revenue") value = total(rows);
  } else if (rows.length) {
    if (operation === "mean") value = total(rows) / rows.length;
    else
      value = rows.reduce(
        (result, row) =>
          operation === "min"
            ? Math.min(result, row.value)
            : Math.max(result, row.value),
        rows[0].value,
      );
  }
  return {
    ...common,
    period,
    unit: operation === "count" ? "count" : common.unit,
    count: rows.length,
    group: group ?? "record",
    ...(operation === "count"
      ? {
          matchingRecords: eligible.length,
          distinctRooms: new Set(eligible.map(({ room }) => room)).size,
        }
      : {}),
    value,
  };
}

export function isAnalyticsTool(
  name: string,
): name is keyof typeof analyticsTools {
  return Object.hasOwn(analyticsTools, name);
}

export async function analytics(
  db: Database,
  name: keyof typeof analyticsTools,
  args: unknown,
  contractId?: string,
) {
  const input = analyticsTools[name][0].parse(args);
  const { metric } = input;
  if (metric === "electricity") {
    const readings = await listReadings(db);
    return summarizeAnalytics(
      name,
      input,
      readings
        .filter(
          (r) => !r.needsReview && (!contractId || r.contractId === contractId),
        )
        .map((r) => ({
          room: r.roomNumber,
          period: r.period,
          value: r.usage,
        })),
    );
  }
  const links = await db
    .select({ id: contracts.id, room: rooms.number })
    .from(contracts)
    .innerJoin(rooms, eq(contracts.roomId, rooms.id));
  const numbers = new Map(
    links
      .filter((r) => !contractId || r.id === contractId)
      .map((r) => [r.id, r.room]),
  );
  const source: Row[] = [];
  if (metric === "revenue") {
    for (const entry of await loadIncome(db)) {
      const room = numbers.get(entry.contractId);
      if (room)
        source.push({
          room,
          period: entry.date.slice(0, 7),
          value: entry.amount,
        });
    }
  } else {
    const bills = await loadInvoices(
      db,
      eq(invoices.kind, metric === "monthly_due" ? "monthly" : "settlement"),
    );
    for (const bill of bills) {
      const room = numbers.get(bill.contractId);
      if (room && !bill.voidedAt && bill.due > 0)
        source.push({ room, period: bill.period, value: bill.due });
    }
  }
  return summarizeAnalytics(name, input, source);
}
