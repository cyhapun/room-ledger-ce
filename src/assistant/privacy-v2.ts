import { z } from "zod";
import { isAnalyticsTool } from "./analytics";
import { guidanceResult } from "./knowledge/retrieve";
import type { AgentContext, Exchange, Target } from "./llm";
import type { Mention, structuredInputSchema } from "./privacy";
import type { ReferenceRegistry } from "./reference-registry";
import { declarations, type ToolResult } from "./tools";
import type { State } from "./workflow";

export type StructuredInput = z.infer<typeof structuredInputSchema>;
export type PrivateTurn = {
  registry: ReferenceRegistry;
  structured?: StructuredInput;
  hybrid?: boolean;
  options?: Mention[];
};
export const referencePattern = /\[[A-Z]+_[a-f0-9]{32}\]/g;

const invoiceStatus = z.enum(["all", "open", "paid", "partial", "unpaid"]);
const reference = z.string().regex(/^\[[A-Z]+_[a-f0-9]{32}\]$/);
const privateArgs = z.strictObject({
  room: reference.optional(),
  period: reference.optional(),
  index: reference.optional(),
  invoice: reference.optional(),
  status: invoiceStatus.optional(),
});

const hybridPeriod = z
  .string()
  .regex(/^(?:\d{4}-(?:0[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])\/\d{4})$/)
  .transform((value) => {
    if (!value.includes("/")) return value;
    const [month, year] = value.split("/");
    return `${year}-${month.padStart(2, "0")}`;
  });
const hybridIndex = z.union([
  z.string().regex(/^(?:\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})$/),
  z.int().min(0).max(99999999).transform(String),
]);
const hybridReference = z
  .string()
  .transform((value) =>
    /^[A-Z]+_[a-f0-9]{32}$/.test(value) ? `[${value}]` : value,
  )
  .pipe(reference);
const hybridArgs = privateArgs.extend({
  room: hybridReference.optional(),
  invoice: hybridReference.optional(),
  period: hybridPeriod.optional(),
  index: hybridIndex.optional(),
});

export const privateDeclarations = projectDeclarations(false);
export const hybridDeclarations = projectDeclarations(true);

function projectDeclarations(hybrid: boolean) {
  return declarations.map((tool) => {
    const properties = Object.fromEntries(
      Object.entries(tool.parameters.properties ?? {}).map(([key, value]) => [
        key,
        (hybrid
          ? ["room"]
          : ["room", "period", "otherPeriod", "index"]
        ).includes(key)
          ? {
              type: "string",
              description: `Exact ${key} reference from the conversation`,
            }
          : value,
      ]),
    );
    if (tool.name === "list_invoices")
      properties.invoice = {
        type: "string",
        description: "Exact invoice reference",
      };
    return { ...tool, parameters: { ...tool.parameters, properties } };
  });
}

export function privateConversation(
  { registry, structured, hybrid, options }: PrivateTurn,
  state: AgentContext,
  message: string,
  recent: Exchange[],
  targets: Target[],
  date: string,
) {
  const originalMessage = message;
  function issue(
    kind: Parameters<ReferenceRegistry["issue"]>[0]["kind"],
    value: string | number,
    source: string,
    purpose: string,
    displayLabel?: string,
  ) {
    return registry.issue({
      kind,
      value,
      source,
      purpose,
      version: String(value),
      displayLabel,
    });
  }
  const scalar = (
    kind: "PERIOD" | "DATE" | "MONEY" | "RATE" | "READING",
    value: string | number,
    source: string,
    purpose: string,
  ) => (hybrid ? value : issue(kind, value, source, purpose));
  const scopeByToken = new Map<string, Target>();
  const roomOptions = new Map(
    options
      ?.filter((item) => item.kind === "room")
      .map((item) => [item.room, item]),
  );
  const currentLabels = new Map<string, string>();
  function entityToken(
    kind: "ROOM" | "PERSON" | "CONTRACT" | "INVOICE",
    identity: string,
  ) {
    return issue(
      kind,
      identity,
      "entity",
      kind === "INVOICE" ? "invoice" : "room",
    );
  }
  const optionByToken = new Map(
    options?.map((item) => {
      const kind =
        item.kind === "room"
          ? "ROOM"
          : item.kind === "invoice"
            ? "INVOICE"
            : item.kind === "contract"
              ? "CONTRACT"
              : "PERSON";
      const identity =
        kind === "PERSON"
          ? JSON.stringify([item.id, item.contractId])
          : item.id;
      const token = entityToken(kind, identity);
      return [token, item] as const;
    }),
  );
  const roomToken = (value: number) => {
    const option = roomOptions.get(value);
    if (option) return entityToken("ROOM", option.id);
    if (!options) return issue("ROOM", value, `room:${value}`, "room");
  };
  const periodToken = (value: string) =>
    scalar("PERIOD", value, "calendar", "period");
  const aliases = new Map<string, string>();
  for (const target of targets) {
    const kind =
      target.kind === "invoice"
        ? "INVOICE"
        : target.kind === "tenant"
          ? "PERSON"
          : target.kind === "contract"
            ? "CONTRACT"
            : "ROOM";
    const id = target.entityId ?? target.invoiceId ?? target.contractId;
    const token =
      options && id
        ? entityToken(
            kind,
            kind === "PERSON" ? JSON.stringify([id, target.contractId]) : id,
          )
        : issue(
            kind,
            kind === "ROOM"
              ? target.room
              : (target.label ?? String(target.room)),
            `mention:${id ?? target.room}`,
            kind === "INVOICE" ? "invoice" : "room",
          );
    scopeByToken.set(token, target);
    message = message.replaceAll(target.alias, token);
    if (options && id && kind !== "PERSON") {
      const legacy = registry.findToken(kind, `mention:${id}`);
      if (legacy) aliases.set(legacy, token);
    }
  }
  for (const [token, item] of optionByToken) {
    const kind =
      item.kind === "room"
        ? "ROOM"
        : item.kind === "contract"
          ? "CONTRACT"
          : item.kind === "invoice"
            ? "INVOICE"
            : undefined;
    if (!kind) continue;
    const legacy = registry.findToken(kind, `mention:${item.id}`);
    if (legacy) aliases.set(legacy, token);
    if (kind !== "ROOM") {
      const resultAlias = registry.findToken(kind, item.id);
      if (resultAlias) aliases.set(resultAlias, token);
    }
  }
  const activeContractTokens = Object.fromEntries(
    [...optionByToken].flatMap(([token, item]) => {
      if (item.kind !== "room") return [];
      const contracts = options?.filter(
        (candidate) =>
          candidate.kind === "contract" && candidate.room === item.room,
      );
      if (contracts?.length !== 1) return [];
      return [[token, entityToken("CONTRACT", contracts[0].id)]];
    }),
  );
  function normalizeHistory(text: string) {
    if (!options) return text;
    return text.replace(
      referencePattern,
      (token) =>
        aliases.get(token) ??
        (isAuthorized(token) ? token : "[Tham chiếu cần chọn lại]"),
    );
  }
  function isAuthorized(token: string) {
    return (
      optionByToken.has(token) ||
      currentLabels.has(token) ||
      registry.isScalar(token)
    );
  }
  message = message.replace(
    /@ref_\d{1,2}_\d{1,2}(?!\d)/g,
    "[Không có tham chiếu]",
  );
  const inputIndex = structured?.index
    ? issue("READING", structured.index, "input", "input-index")
    : undefined;
  const lastInvoiceLookup = state.lastInvoiceLookup ?? state.list?.filter;
  const safe = {
    date,
    recent: recent
      .slice(hybrid ? -10 : -4)
      .map(({ question, answer, analytics }) => ({
        question: normalizeHistory(question),
        answer: normalizeHistory(answer),
        analytics:
          hybrid && analytics
            ? {
                ...analytics,
                selection: Object.fromEntries(
                  Object.entries(analytics.selection).map(([key, value]) => [
                    key,
                    typeof value === "string" ? normalizeHistory(value) : value,
                  ]),
                ),
              }
            : undefined,
      })),
    current: {
      room: state.room === undefined ? undefined : roomToken(state.room),
      period: state.period ? periodToken(state.period) : undefined,
      mode: state.mode,
      status: state.status,
      lastIndexEntered:
        state.index === undefined
          ? undefined
          : scalar("READING", state.index, "draft", "display-index"),
      previousIndex:
        state.context?.month.utilities?.previousIndex === undefined
          ? undefined
          : scalar(
              "READING",
              state.context.month.utilities.previousIndex,
              "draft",
              "previous-index",
            ),
      earlyAccepted: state.early,
    },
    lastInvoiceLookup: lastInvoiceLookup
      ? projectFilter(lastInvoiceLookup)
      : undefined,
    message,
    references: hybrid
      ? [...scopeByToken].map(([reference, { kind }]) => ({ reference, kind }))
      : undefined,
    input: {
      period: structured?.period ? periodToken(structured.period) : undefined,
      index: inputIndex,
    },
  };
  function projectFilter(filter: NonNullable<State["list"]>["filter"]) {
    return {
      room: filter.room === undefined ? undefined : roomToken(filter.room),
      period: filter.period ? periodToken(filter.period) : undefined,
      status: filter.status,
    };
  }

  async function decode(
    name: string,
    input: Record<string, unknown>,
  ): Promise<{
    args: Record<string, unknown>;
    target?: Target;
    invoiceId?: string;
    indexText?: string;
  }> {
    if (name === "search_guidance") return { args: input, target: undefined };
    const properties =
      (hybrid ? hybridDeclarations : privateDeclarations).find(
        (tool) => tool.name === name,
      )?.parameters.properties ?? {};
    if (Object.keys(input).some((key) => !(key in properties)))
      throw new Error("Invalid tool arguments");
    const {
      metric,
      operation,
      group,
      limit,
      order,
      otherPeriod,
      ...selectors
    } = input;
    const analyticsArgs = isAnalyticsTool(name)
      ? { metric, operation, group, limit, order }
      : {};
    const args = (hybrid ? hybridArgs : privateArgs).parse(
      isAnalyticsTool(name) ? selectors : input,
    );
    async function selector(
      token: string,
      kind: "ROOM" | "PERIOD" | "INVOICE" | "READING" | "PERSON" | "CONTRACT",
      purpose: string,
    ) {
      // Selectors are immutable identifiers or explicit values for this request.
      // Invoice mentions also have to resolve through the live mention query.
      const field = await registry.resolveOperation(
        token,
        { kind, purpose },
        (entry) =>
          !entry.source.startsWith("mention:") || scopeByToken.has(token),
        (entry) => entry.version,
      );
      if (!field) throw new Error("Unavailable reference");
      return field.value;
    }
    const scoped = args.invoice ?? args.room;
    const token = scoped ? (aliases.get(scoped) ?? scoped) : undefined;
    const option = token ? optionByToken.get(token) : undefined;
    if (
      name === "list_invoices" &&
      !token &&
      [
        ...new Set(
          targets
            .filter(
              (item) =>
                message.includes(item.alias) ||
                (item.kind === "room" &&
                  message.includes(roomToken(item.room) ?? "\0")),
            )
            .map((item) => item.room),
        ),
      ].length > 1
    ) {
      throw new Error("Select each requested room separately");
    }
    if (
      options &&
      token &&
      !option &&
      !(args.invoice && currentLabels.has(token))
    )
      throw new Error("Unavailable reference");
    const target = option
      ? {
          alias: "",
          kind: option.kind,
          entityId: option.id,
          room: option.room,
          contractId: option.contractId,
          invoiceId: option.kind === "invoice" ? option.id : undefined,
          period: option.period,
        }
      : token
        ? scopeByToken.get(token)
        : undefined;
    if (
      (args.invoice && args.room) ||
      (!hybrid && args.index && args.index !== inputIndex)
    )
      throw new Error("Unavailable reference");
    if (args.invoice) {
      const invoiceId = await selector(
        token ?? args.invoice,
        "INVOICE",
        "invoice",
      );
      if (!target && typeof invoiceId === "string") {
        // listBills narrows the live query to this exact non-voided invoice.
        return {
          args: {
            ...(args.status ? { status: args.status } : {}),
            ...(args.period
              ? {
                  period: hybrid
                    ? args.period
                    : await selector(args.period, "PERIOD", "period"),
                }
              : {}),
          },
          target: undefined,
          invoiceId,
        };
      }
      if (!target) throw new Error("Unavailable invoice");
    }
    let room: string | number | undefined = target?.room;
    if (args.room) {
      const kind =
        target?.kind === "tenant"
          ? "PERSON"
          : target?.kind === "contract"
            ? "CONTRACT"
            : "ROOM";
      const value = await selector(token ?? args.room, kind, "room");
      room = target?.room ?? value;
    }
    const period =
      target?.period ??
      (args.period
        ? hybrid
          ? args.period
          : await selector(args.period, "PERIOD", "period")
        : undefined);
    let indexText = hybrid ? originalMessage : (structured?.index ?? "");
    if (
      options &&
      hybrid &&
      args.index &&
      token &&
      args.index !== structured?.index
    ) {
      // Multiple numbers in a turn do not prove which room they belong to.
      const paired = (text: string) => {
        const segment = text
          .split(token)
          .slice(1)
          .at(-1)
          ?.split(referencePattern)[0];
        const match = segment?.match(
          /^\s*(?:(?:thì|có|là|số|điện|mới|chỉ|ghi|đọc)\s+)*[:=]?\s*(\d{1,3}(?:\.\d{3}){1,2}|\d{1,8})(?![\d./-])/iu,
        );
        return match?.[1];
      };
      const mentioned = [...message.matchAll(referencePattern)].some(([key]) =>
        optionByToken.has(key),
      );
      if (mentioned) {
        indexText = paired(message) === args.index ? args.index : "";
      } else if (!/\d/.test(originalMessage)) {
        if (
          state.room === room &&
          state.period === period &&
          state.index !== undefined &&
          Number(args.index.replaceAll(".", "")) === state.index
        ) {
          indexText = args.index;
        } else {
          const prior = [...safe.recent]
            .reverse()
            .find(({ question }) => question.includes(token));
          const source = [...recent]
            .reverse()
            .find(({ question }) => normalizeHistory(question).includes(token));
          const priorQuestion = z.object({
            message: z.string(),
            referencePeriod: z.string().optional(),
          });
          let evidence: z.infer<typeof priorQuestion> | undefined;
          if (prior) {
            try {
              const parsed = priorQuestion.safeParse(
                JSON.parse(prior.question),
              );
              if (parsed.success) evidence = parsed.data;
            } catch (error) {
              if (!(error instanceof SyntaxError)) throw error;
            }
          }
          indexText =
            evidence &&
            activeContractTokens[token] &&
            source?.roomContracts?.[token] === activeContractTokens[token] &&
            period &&
            (evidence.message.includes(String(period)) ||
              (evidence.referencePeriod === period &&
                /k[ỳì] này|tháng này/iu.test(evidence.message))) &&
            paired(evidence.message) === args.index
              ? args.index
              : "";
        }
      } else if (state.room !== room || (period && state.period !== period)) {
        indexText = "";
      }
    }
    return {
      ...(args.index ? { indexText } : {}),
      target: target || undefined,
      args: {
        ...Object.fromEntries(
          Object.entries(analyticsArgs).filter(
            ([, value]) => value !== undefined,
          ),
        ),
        ...(otherPeriod === undefined
          ? {}
          : {
              otherPeriod: hybrid
                ? hybridPeriod.parse(otherPeriod)
                : await selector(
                    reference.parse(otherPeriod),
                    "PERIOD",
                    "period",
                  ),
            }),
        ...(room === undefined ? {} : { room }),
        ...(target?.period
          ? { period: target.period }
          : args.period
            ? {
                period: hybrid
                  ? args.period
                  : await selector(args.period, "PERIOD", "period"),
              }
            : {}),
        ...(args.index
          ? {
              index: hybrid
                ? args.index
                : await selector(args.index, "READING", "input-index"),
            }
          : {}),
        ...(args.status ? { status: args.status } : {}),
      },
    };
  }

  function projectEntity(
    kind: "INVOICE" | "CONTRACT",
    id: string,
    label: string,
  ) {
    const token = entityToken(kind, id);
    if (kind === "INVOICE") currentLabels.set(token, label);
    return token;
  }

  function project(
    name: string,
    result: ToolResult,
    args: Record<string, unknown>,
  ) {
    const data = result.data;
    if ("ask" in data) return { needsInput: true };
    if (result.statistics) {
      const {
        metric,
        unit,
        basis,
        period,
        otherPeriod,
        count,
        group,
        matchingRecords,
        distinctRooms,
        rows,
        cutoffTie,
        value,
        second,
        change,
        percent,
      } = result.statistics;
      const projectValue = (
        amount: number | null | undefined,
        label: string,
      ) =>
        amount == null || unit === "count"
          ? amount
          : scalar(
              unit === "VND" ? "MONEY" : "READING",
              amount,
              JSON.stringify(args),
              label,
            );
      return {
        metric,
        unit,
        basis,
        count,
        group,
        matchingRecords,
        distinctRooms,
        cutoffTie,
        period: period ? periodToken(period) : undefined,
        otherPeriod: otherPeriod ? periodToken(otherPeriod) : undefined,
        rows: rows?.map((row) => ({
          room: /^\d+$/.test(row.room)
            ? roomToken(Number(row.room))
            : undefined,
          value: projectValue(row.value, `row:${row.room}`),
        })),
        value: projectValue(value, "aggregate"),
        second: projectValue(second, "comparison-second"),
        change: projectValue(change, "comparison-change"),
        percent:
          percent == null
            ? percent
            : scalar("RATE", percent, JSON.stringify(args), "percentage"),
      };
    }
    if (result.list) {
      const { rows, filter, count, totalDue } = result.list;
      return {
        filter: projectFilter(filter),
        hasMore: count > rows.length,
        totalDue: scalar(
          "MONEY",
          totalDue,
          JSON.stringify(filter),
          "total-due",
        ),
        rows: rows.map((row) => ({
          room: /^\d+$/.test(row.room)
            ? roomToken(Number(row.room))
            : undefined,
          invoice: options
            ? projectEntity(
                "INVOICE",
                row.id,
                `Hóa đơn phòng ${row.room} · ${row.period.split("-").reverse().join("/")}`,
              )
            : issue(
                "INVOICE",
                row.id,
                row.id,
                "invoice",
                `Hóa đơn phòng ${row.room} · ${row.period.split("-").reverse().join("/")}`,
              ),
          period: periodToken(row.period),
          status: row.status,
          due: scalar("MONEY", row.due, row.id, "due"),
          total: scalar("MONEY", row.total, row.id, "total"),
          paid: scalar("MONEY", row.paid, row.id, "paid"),
          moved: scalar("MONEY", row.moved, row.id, "moved"),
        })),
      };
    }
    if (name === "search_guidance") return guidanceResult.parse(data);
    if ("active" in data) return { active: false };
    const source = JSON.stringify([args.room, args.period]);
    if (name === "get_room") {
      const room = z
        .strictObject({
          start: z.string(),
          rent: z.number(),
          electricityPrice: z.number(),
          waterFee: z.number(),
        })
        .parse(data);
      return {
        contract: result.contractId
          ? options
            ? projectEntity("CONTRACT", result.contractId, "")
            : issue(
                "CONTRACT",
                result.contractId,
                result.contractId,
                "display-contract",
                `Hợp đồng phòng ${args.room}`,
              )
          : undefined,
        start: scalar("DATE", room.start, source, "contract-start"),
        rent: scalar("MONEY", room.rent, source, "rent"),
        electricityPrice: scalar(
          "RATE",
          room.electricityPrice,
          source,
          "electricity-rate",
        ),
        waterFee: scalar("MONEY", room.waterFee, source, "water-fee"),
      };
    }
    if (name === "quote_electricity" && "amount" in data && "usage" in data) {
      const quote = z
        .object({
          period: z.string(),
          usage: z.number(),
          amount: z.number(),
          issued: z.boolean(),
        })
        .parse(data);
      return {
        period: periodToken(quote.period),
        usage: scalar("READING", quote.usage, source, "usage"),
        amount: scalar("MONEY", quote.amount, source, "electricity-cost"),
        issued: quote.issued,
      };
    }
    if (name === "get_meter_readings") {
      const meter = z
        .strictObject({
          contractStartIndex: z.number().nullable(),
          readings: z.array(
            z.strictObject({
              period: z.string(),
              previousIndex: z.number(),
              index: z.number(),
              usage: z.number().nullable(),
            }),
          ),
        })
        .parse(data);
      return {
        contractStartIndex:
          meter.contractStartIndex === null
            ? null
            : scalar(
                "READING",
                meter.contractStartIndex,
                source,
                "initial-index",
              ),
        readings: meter.readings.map((row) => ({
          period: periodToken(row.period),
          previousIndex: scalar(
            "READING",
            row.previousIndex,
            JSON.stringify([args.room, row.period]),
            "period-start",
          ),
          usage:
            row.usage === null
              ? null
              : scalar(
                  "READING",
                  row.usage,
                  JSON.stringify([args.room, row.period]),
                  "period-usage",
                ),
          index: scalar(
            "READING",
            row.index,
            JSON.stringify([args.room, row.period]),
            "meter-index",
          ),
        })),
      };
    }
    throw new Error("Unsupported private tool result");
  }

  async function display(text: string | number) {
    if (typeof text === "number") return text.toLocaleString("vi-VN");
    const parts = text.split(/(\[[A-Z]+_[a-f0-9]{32}\])/g);
    return (
      await Promise.all(
        parts.map(async (part, index) => {
          if (index % 2 === 0) return part;
          const canonical = aliases.get(part) ?? part;
          const option = optionByToken.get(canonical);
          if (option)
            return option.kind === "room" ? String(option.room) : option.label;
          const label = currentLabels.get(canonical);
          if (label) return label;
          if (options && !registry.isScalar(canonical))
            return "[Không có dữ liệu]";
          const value = await registry.resolveDisplay(
            part,
            (entry) =>
              !entry.source.startsWith("mention:") || scopeByToken.has(part),
          );
          if (value === undefined) return "[Không có dữ liệu]";
          if (part.startsWith("[ROOM_")) return String(value);
          if (typeof value === "number") return value.toLocaleString("vi-VN");
          if (part.startsWith("[PERIOD_") || part.startsWith("[DATE_"))
            return value.split("-").reverse().join("/");
          return value;
        }),
      )
    ).join("");
  }
  return {
    safe,
    activeContractTokens,
    decode,
    project,
    display,
    indexText: hybrid ? originalMessage : (structured?.index ?? ""),
  };
}
