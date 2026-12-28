import { describe, expect, it } from "vitest";
import { groupDigits, parseWholeNumber } from "./numbers";

/** The bar is the cursor. */
function type(shown: string) {
  const result = groupDigits(shown.replace("|", ""), shown.indexOf("|"));
  return (
    result &&
    `${result.text.slice(0, result.cursor)}|${result.text.slice(result.cursor)}`
  );
}

describe("groupDigits", () => {
  it.each([
    ["5|", "5|"],
    ["1500|", "1.500|"],
    ["1.5000|", "15.000|"],
    ["12|.000", "12|.000"],
    ["19|.500.000", "19|.500.000"],
    // A digit removed in the middle.
    ["1.50|.000", "150|.000"],
    // The dot itself removed: the next backspace takes the digit before it.
    ["1|000", "1|.000"],
    ["0|5", "|5"],
  ])("turns %s into %s", (typed, expected) => {
    expect(type(typed)).toBe(expected);
  });

  it.each(["|", "1,5|", "-5|", "12a|"])("leaves %s alone", (typed) => {
    expect(type(typed)).toBeNull();
  });
});

describe("parseWholeNumber", () => {
  it.each([
    ["2000000", 2_000_000],
    [" 2.000.000 ", 2_000_000],
    ["1,5", null],
    ["-1", null],
    ["", null],
  ])("reads %j as %s", (text, value) => {
    expect(parseWholeNumber(text)).toBe(value);
  });
});
