import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, rooms } from "@/db/schema";
import { invoiceTotal, usageOf } from "@/domain/billing/calculate";
import { PERIOD_PATTERN } from "@/domain/billing/period";
import {
  contractReadings,
  findTariff,
  loadInvoices,
} from "@/domain/billing/queries";
import catalog from "../../knowledge/assistant.json";
import { analytics, analyticsTools, isAnalyticsTool } from "./analytics";
import { guidanceFor } from "./guidance";
import type { Proposal, State } from "./workflow";

const room = z.int().min(1).max(99);
const period = z.string().regex(PERIOD_PATTERN);
const filters = z.strictObject({
  room: room.optional(),
  period: period.optional(),
  status: z.enum(["all", "open", "paid", "partial", "unpaid"]).optional(),
});
const target = z.strictObject({ room, period: period.optional() });
const prepare = target.extend({
  index: z
    .string()
    .regex(/^(?:\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})$/)
    .optional(),
});
const tools = {
  ...analyticsTools,
  discard_draft: [
    z.strictObject({}),
    "Only when explicitly asked to abandon the current draft. No ledger changes.",
  ],
  list_invoices: [
    filters,
    "Read monthly bills across all rooms or one room. Omit period for all months. open includes partial and unpaid. unpaid means zero collected. Results include exact total due across matches.",
  ],
  get_room: [
    target,
    "Read active contract start, rent and utility tariffs in the selected month.",
  ],
  get_meter_readings: [
    target,
    "Read recent electricity indices for the active contract, optionally by period.",
  ],
  search_guidance: [
    z.strictObject({
      topic: z.enum([
        "invoice",
        "existing",
        "reading",
        "replacement",
        "warning",
        "missing",
        "payment",
        "settlement",
      ]),
    }),
    "Read approved guidance by topic. Use invoice for rent and water billing, reading for electricity.",
  ],
  prepare_invoice: [
    prepare,
    "Request a monthly preview or check for duplicates. Omit unknown index and unspecified period. No write.",
  ],
  prepare_meter_reading: [
    prepare,
    "Prepare a standalone electricity reading. Copy the user-entered cumulative index verbatim. No write.",
  ],
} as const;

export const declarations = Object.entries(tools).map(
  ([name, [schema, description]]) => {
    const { properties, required } = z.toJSONSchema(schema);
    return {
      name,
      description,
      parameters: { type: "object", properties, required },
    };
  },
);

type ReferenceScope = {
  room?: number;
  contractId?: string;
  invoiceId?: string;
};
export async function listBills(
  db: Database,
  filter: z.infer<typeof filters>,
  scope?: ReferenceScope,
) {
  const records = await db
    .select({ id: contracts.id, number: rooms.number })
    .from(contracts)
    .innerJoin(rooms, eq(contracts.roomId, rooms.id))
    .where(
      and(
        filter.room ? eq(rooms.number, String(filter.room)) : undefined,
        scope?.contractId ? eq(contracts.id, scope.contractId) : undefined,
      ),
    );
  const numbers = new Map(records.map((row) => [row.id, row.number]));
  const bills = await loadInvoices(
    db,
    and(
      isNull(invoices.voidedAt),
      scope?.invoiceId ? eq(invoices.id, scope.invoiceId) : undefined,
      eq(invoices.kind, "monthly"),
      inArray(invoices.contractId, [...numbers.keys()]),
      filter.period ? eq(invoices.period, filter.period) : undefined,
    ),
  );
  const matches = bills
    .filter((bill) => {
      if (!filter.status || filter.status === "all") return true;
      if (filter.status === "open") return bill.due > 0;
      return bill.status === filter.status;
    })
    .reverse();
  const rows = matches.slice(0, 36).map((bill) => ({
    id: bill.id,
    room: numbers.get(bill.contractId) ?? "—",
    period: bill.period,
    status: bill.status,
    due: bill.due,
    total: bill.total,
    paid: bill.paid,
    moved: bill.movedToSettlement,
  }));
  return {
    filter,
    count: matches.length,
    totalDue: invoiceTotal(
      matches.filter((b) => b.due > 0).map((b) => ({ amount: b.due })),
    ),
    rows,
  };
}
export type BillList = Awaited<ReturnType<typeof listBills>>;
export type ToolResult = {
  data: object;
  list?: BillList;
  proposal?: Proposal;
  contractId?: string;
  statistics?: Awaited<ReturnType<typeof analytics>>;
};
export async function executeTool(
  db: Database,
  name: string,
  args: unknown,
  state: State,
  message: string,
  date: string,
  scope?: ReferenceScope,
): Promise<ToolResult> {
  if (isAnalyticsTool(name)) {
    if (scope?.invoiceId)
      return { data: { ask: "Select a room or omit the invoice reference." } };
    const statistics = await analytics(db, name, args, scope?.contractId);
    return { data: statistics, statistics };
  }
  if (name === "list_invoices") {
    const list = await listBills(db, filters.parse(args), scope);
    return {
      list,
      data: { ...list, rows: list.rows.map(({ id, ...row }) => row) },
    };
  }
  if (name === "search_guidance") {
    const { topic } = tools.search_guidance[0].parse(args);
    return {
      data: {
        rules: [
          ...catalog.filter((g) => g.id === topic).map((g) => g.rule),
          ...guidanceFor(state).rules.map((rule) => rule.label),
        ],
      },
    };
  }
  if (scope?.invoiceId)
    return {
      data: {
        ask: "Use list_invoices to read this invoice. Ask for a separate room reference before preparing new work.",
      },
    };
  if (name === "prepare_invoice" || name === "prepare_meter_reading") {
    const input = prepare.parse(args);
    const mode = name === "prepare_invoice" ? "invoice" : "meter";
    const numbers: string[] =
      message
        .replace(/@ref_\d{1,2}_\d{1,2}(?!\d)/g, "")
        .match(/\d+(?:[.,]\d+)*/g) ?? [];
    if (
      input.room !== scope?.room &&
      input.room !== state.room &&
      !numbers.some((n) => Number(n) === input.room)
    )
      return { data: { ask: "Confirm room number first." } };
    if (input.index && !numbers.includes(input.index))
      return {
        data: { ask: "Ask for the index again. Do not infer a reading." },
      };
    const [year, month] = input.period?.split("-") ?? [];
    const dotted = input.index?.includes(".");
    const continuing =
      state.room === input.room &&
      state.mode === mode &&
      state.actions.length > 0 &&
      (!input.period || input.period === state.period);
    return {
      data: {},
      proposal: {
        room: input.room,
        mode: continuing ? undefined : mode,
        month: continuing ? undefined : month,
        year: continuing ? undefined : year,
        index: input.index && !dotted ? Number(input.index) : undefined,
        dotted: dotted ? Number(input.index?.replaceAll(".", "")) : undefined,
      },
    };
  }
  if (name !== "get_room" && name !== "get_meter_readings")
    throw new Error("Unknown assistant tool");
  const input = target.parse(args);
  const active = await db
    .select({
      id: contracts.id,
      roomId: rooms.id,
      start: contracts.startDate,
      rent: contracts.rent,
      initial: contracts.startMeterIndex,
    })
    .from(contracts)
    .innerJoin(rooms, eq(contracts.roomId, rooms.id))
    .where(
      and(
        eq(rooms.number, String(input.room)),
        isNull(rooms.archivedAt),
        isNull(contracts.endedOn),
      ),
    );
  const contract = active[0];
  if (active.length !== 1 || contract.start > date)
    return { data: { active: false } };
  if (name === "get_room") {
    const rate = await findTariff(
      db,
      contract.roomId,
      input.period ?? date.slice(0, 7),
    );
    return {
      contractId: contract.id,
      data: {
        start: contract.start,
        rent: contract.rent,
        electricityPrice: rate.electricityPrice,
        waterFee: rate.waterFee,
      },
    };
  }
  const readings = await contractReadings(db, contract.id);
  return {
    data: {
      contractStartIndex: input.period ? null : contract.initial,
      readings: readings
        .filter((r) => !input.period || r.period === input.period)
        .slice(-12)
        .map((r) => ({
          period: r.period,
          previousIndex: r.previousIndex,
          index: r.currentIndex,
          usage: r.needsReview ? null : usageOf(r),
        })),
    },
  };
}
