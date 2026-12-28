import { type LegacyDocument, toDate, toText } from "./values";

type Format = "text" | "number" | "date" | "list";

/** Every field the legacy app has written, with the format it should have. */
const FIELDS: Record<string, Record<string, Format>> = {
  rooms: {
    room_number: "text",
    price: "number",
    // Worked out from contracts in the new app.
    status: "text",
    current_electric_index: "number",
    created_at: "date",
  },
  tenants: {
    full_name: "text",
    cccd: "text",
    cccd_hash: "text",
    phone: "text",
    phone_hash: "text",
    gender: "text",
    birth_year: "number",
    rental_status: "text",
    created_at: "date",
  },
  contracts: {
    tenant_id: "text",
    room_id: "text",
    start_date: "date",
    end_date: "date",
    termination_date: "date",
    contract_type: "text",
    deposit: "number",
    created_at: "date",
  },
  bills: {
    contract_id: "text",
    room_id: "text",
    tenant_id: "text",
    month: "text",
    type: "text",
    status: "text",
    room_price: "number",
    rent_amount: "number",
    electric_cost: "number",
    electric_amount: "number",
    electric: "number",
    water_cost: "number",
    water_amount: "number",
    water: "number",
    other_cost: "number",
    total: "number",
    prev_index: "number",
    curr_index: "number",
    usage: "number",
    kwh_price: "number",
    paid_amount: "number",
    paid_method: "text",
    paid_at: "date",
    payment_history: "list",
    created_at: "date",
  },
  electric_readings: {
    room_id: "text",
    month: "text",
    old_index: "number",
    new_index: "number",
    usage: "number",
    price_per_kwh: "number",
    total: "number",
    created_at: "date",
  },
  payments: {
    bill_id: "text",
    amount: "number",
    method: "text",
    payment_date: "date",
    created_at: "date",
  },
  accounts: {
    username: "text",
    password: "text",
    role: "text",
    created_at: "date",
  },
};

export const PROBLEMS = {
  unknown_collection: "Bảng này không có trong mã nguồn app cũ",
  unknown_field: "Cột này không có trong mã nguồn app cũ",
  not_a_number: "Không phải số",
  fraction: "Số lẻ, trong khi app mới dùng số nguyên",
  not_a_date: "Không phải ngày",
} as const;

export type Finding = {
  collection: string;
  field: string;
  problem: keyof typeof PROBLEMS;
  documents: number;
  /** One of the documents, to look at. Values are never shown. */
  example: string;
};

/**
 * Looks for data the import does not expect. Nothing here is lost, since every
 * document is also kept verbatim, but it is not shown in the new app.
 */
export function survey(
  collections: Record<string, LegacyDocument[]>,
): Finding[] {
  const findings = new Map<string, Finding>();
  const add = (
    collection: string,
    field: string,
    problem: Finding["problem"],
    document: LegacyDocument,
  ) => {
    const key = `${collection} ${field} ${problem}`;
    const finding = findings.get(key) ?? {
      collection,
      field,
      problem,
      documents: 0,
      example: toText(document._id),
    };
    finding.documents++;
    findings.set(key, finding);
  };

  for (const [collection, documents] of Object.entries(collections)) {
    const fields = FIELDS[collection];
    for (const { _id, ...document } of documents) {
      if (!fields) {
        add(collection, "", "unknown_collection", { _id });
        continue;
      }
      for (const [field, value] of Object.entries(document)) {
        if (toText(value) === "") {
          continue;
        }
        const problem = Object.hasOwn(fields, field)
          ? problemOf(value, fields[field])
          : "unknown_field";
        if (problem) {
          add(collection, field, problem, { _id });
        }
      }
    }
  }
  return [...findings.values()];
}

function problemOf(value: unknown, format: Format) {
  if (format === "number") {
    const number = Number(toText(value));
    if (!Number.isFinite(number)) {
      return "not_a_number";
    }
    return Number.isInteger(number) ? undefined : "fraction";
  }
  return format === "date" && toDate(value) === null ? "not_a_date" : undefined;
}
