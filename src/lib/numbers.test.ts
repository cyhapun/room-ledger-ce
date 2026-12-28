import { describe, expect, it } from "vitest";
import { groupDigits, parseWholeNumber } from "./numbers";

/** The bar is the cursor. */
function type(shown: string, previous = "") {
  const result = groupDigits(
    shown.replace("|", ""),
    shown.indexOf("|"),
    previous,
  );
  return (
    result &&
    `${result.text.slice(0, result.cursor)}|${result.text.slice(result.cursor)}`
  );
}

describe("groupDigits", () => {
  it.each([
    ["5|", "5|"],
    ["1500|", "1.500|"],
    ["1.5000|", "15.000|", "1.500"],
    ["12|.000", "12|.000"],
    ["19|.500.000", "19|.500.000"],
    // A digit removed in the middle.
    ["1.50|.000", "150|.000", "1.500.000"],
    // The dot itself removed: the next backspace takes the digit before it.
    ["1|000", "1|.000"],
    ["0|5", "|5"],
  ])("turns %s into %s", (typed, expected, previous = "") => {
    expect(type(typed, previous)).toBe(expected);
  });

  it.each([
    "|",
    "1,5|",
    "1.|",
    "1.5|",
    "1.50|",
    ".500|",
    "1..000|",
    "-5|",
    "12a|",
  ])("leaves %s alone", (typed) => {
    expect(type(typed)).toBeNull();
  });
});

describe("parseWholeNumber", () => {
  it.each([
    ["2000000", 2_000_000],
    [" 2.000.000 ", 2_000_000],
    ["1,5", null],
    ["1.00", null],
    ["1.000,000", null],
    ["1 000.000", null],
    ["1,000,000", 1000000],
    ["1 000 000", 1000000],
    ["9007199254740993", null],
    ["-1", null],
    ["", null],
  ])("reads %j as %s", (text, value) => {
    expect(parseWholeNumber(text)).toBe(value);
  });
});
