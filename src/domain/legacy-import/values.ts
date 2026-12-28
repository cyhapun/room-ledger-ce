/** Reads loosely typed values the way the legacy Python code did. */

export type LegacyDocument = { _id: unknown; [field: string]: unknown };
export type LegacyData = Record<
  | "rooms"
  | "tenants"
  | "contracts"
  | "bills"
  | "electric_readings"
  | "payments"
  | "accounts",
  LegacyDocument[]
>;

const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

/** ObjectIds and strings become plain text; missing values become "". */
export function toText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

/** Null when Python's `int()` would fail. */
export function toInteger(value: unknown): number | null {
  if (typeof value === "string" && !/^\s*[+-]?\d+\s*$/.test(value)) {
    return null;
  }
  const text = toText(value);
  const number = text === "" ? Number.NaN : Math.trunc(Number(text));
  // Adding 0 turns -0 into 0.
  return Number.isSafeInteger(number) ? number + 0 : null;
}

/**
 * The number as it is stored, or the text itself when it is not a whole number,
 * so that a value the import could not read shows up as a difference.
 */
export function storedAmount(value: unknown): number | string {
  const text = toText(value);
  const number = Number(text);
  return Number.isSafeInteger(number) ? number + 0 : text;
}

/** The first value that is not empty or zero, like `a or b or 0`. */
export function firstAmount(...values: unknown[]): number {
  const found = values.find(
    (value) => toText(value) !== "" && Number(value) !== 0,
  );
  return toInteger(found) ?? 0;
}

export function toTimestamp(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  // Times without a zone were written in UTC.
  const text = toText(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return null;
  }
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/.test(text.slice(10));
  const date = new Date(text.length > 10 && !zoned ? `${text}Z` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** A calendar date in Vietnam, YYYY-MM-DD. */
export function toDate(value: unknown): string | null {
  const text = value instanceof Date ? "" : toText(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00Z`);
    const exists =
      !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
    return exists ? text : null;
  }
  const timestamp = toTimestamp(value);
  return timestamp
    ? new Date(timestamp.getTime() + VIETNAM_OFFSET).toISOString().slice(0, 10)
    : null;
}

/** When MongoDB created the record, taken from its ObjectId. */
export function createdAt(document: LegacyDocument): Date {
  const stored = toTimestamp(document.created_at);
  if (stored) {
    return stored;
  }
  const id = toText(document._id);
  return /^[0-9a-f]{24}$/.test(id)
    ? new Date(Number.parseInt(id.slice(0, 8), 16) * 1000)
    : new Date(0);
}
