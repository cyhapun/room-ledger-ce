import { BSON } from "bson";
import { describe, expect, it } from "vitest";
import { firstAmount, toDate, toInteger, toTimestamp } from "./values";

describe("legacy values", () => {
  it.each([
    [12, 12],
    [2000.9, 2000],
    [" 15 ", 15],
    [BSON.Long.fromNumber(5), 5],
    [BSON.Decimal128.fromString("7"), 7],
    ["1.5", null],
    ["", null],
    [null, null],
    [Number.NaN, null],
  ])("reads the number %s", (value, expected) => {
    expect(toInteger(value)).toBe(expected);
  });

  it("takes the first amount that is set", () => {
    expect(firstAmount(0, undefined, "", 300)).toBe(300);
    expect(firstAmount(null, 0)).toBe(0);
  });

  it.each([
    ["2026-01-31", "2026-01-31"],
    ["2026-02-31", null],
    // 18:00 UTC is already the next day in Vietnam.
    [new Date("2026-01-31T18:00:00Z"), "2026-02-01"],
    ["2026-01-31T18:00:00", "2026-02-01"],
    ["2026-01-31T01:00:00+07:00", "2026-01-31"],
    ["31/01/2026", null],
    [undefined, null],
  ])("reads the date %s", (value, expected) => {
    expect(toDate(value)).toBe(expected);
  });

  it("reads a time without a zone as UTC", () => {
    expect(toTimestamp("2026-01-31T18:00:00.123456")?.toISOString()).toBe(
      "2026-01-31T18:00:00.123Z",
    );
  });
});
