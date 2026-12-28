import { describe, expect, it } from "vitest";
import { addMonths, dueDate, lastRentPeriod, monthsBetween } from "./period";

describe("periods", () => {
  it.each([
    ["2027-01", -1, "2026-12"],
    ["2027-12", 1, "2028-01"],
    ["2027-05", 0, "2027-05"],
  ])("%s plus %i months", (period, months, expected) => {
    expect(addMonths(period, months)).toBe(expected);
    expect(monthsBetween(period, expected)).toBe(months);
  });
});

describe("lastRentPeriod", () => {
  it.each([
    ["2027-05-20", "2027-05-25", "2027-05"],
    ["2027-05-20", "2027-06-19", "2027-05"],
    ["2027-05-20", "2027-06-20", "2027-05"],
    ["2027-05-20", "2027-06-21", "2027-06"],
    ["2027-05-01", "2027-06-30", "2027-06"],
    ["2027-05-20", "2027-05-20", "2027-05"],
    // February has no 31st, so rent is due on the 28th.
    ["2027-01-31", "2027-02-28", "2027-01"],
    ["2027-01-31", "2027-03-01", "2027-02"],
  ])("moved in %s, left %s", (startDate, endedOn, expected) => {
    expect(lastRentPeriod(startDate, endedOn)).toBe(expected);
  });
});

describe("dueDate", () => {
  it.each([
    ["2027-05-20", "2027-06", "2027-06-20"],
    ["2027-01-31", "2027-02", "2027-02-28"],
  ])("moved in %s, month %s", (startDate, period, expected) => {
    expect(dueDate(startDate, period)).toBe(expected);
  });
});
