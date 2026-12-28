import { formatNumber } from "./format";

const WHOLE_NUMBER = /^(?:\d+|\d{1,3}([., \u00a0\u202f])\d{3}(?:\1\d{3})*)$/;

/** Reads "2000000" and "2.000.000". Anything else, such as "1,5", is null. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(/\D/g, ""));
  return Number.isSafeInteger(value) ? value : null;
}

/** More digits than any amount has. */
const MAX_DIGITS = 12;

/**
 * Adds the dots to an amount that is being typed, and says where the cursor
 * goes: it keeps the same digits after it. Null when it is not a number.
 */
export function groupDigits(
  text: string,
  cursor: number,
  previous = "",
): { text: string; cursor: number } | null {
  // A digit edit may have displaced grouping dots we supplied. Never
  // strip a separator from newly pasted text or a half-typed decimal.
  const regroup = previous.includes(".") && WHOLE_NUMBER.test(previous);
  if (!regroup && !WHOLE_NUMBER.test(text)) {
    return null;
  }
  const digits = text.replaceAll(".", "");
  if (!/^\d+$/.test(digits) || digits.length > MAX_DIGITS) {
    return null;
  }
  const grouped = formatNumber(Number(digits));
  const after = text.slice(cursor).replaceAll(".", "").length;
  let position = grouped.length;
  for (let left = after; left > 0 && position > 0; position--) {
    if (grouped[position - 1] !== ".") {
      left--;
    }
  }
  // In front of a dot, so that the backspace key reaches a digit.
  if (after > 0 && grouped[position - 1] === ".") {
    position--;
  }
  return { text: grouped, cursor: position };
}
