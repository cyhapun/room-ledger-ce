import { describe, expect, it } from "vitest";
import { contractsToRenew, isPastEnd, renewedEnd, usualEnd } from "./terms";

describe("usualEnd", () => {
  it.each([
    ["2027-05-20", "2028-05-20"],
    ["2028-02-29", "2029-02-28"],
  ])("of a contract from %s is %s", (start, end) => {
    expect(usualEnd(start)).toBe(end);
  });
});

describe("renewedEnd", () => {
  it.each([
    ["2024-11-19", "2027-11-19"],
    // Ends later: one more term.
    ["2027-01-31", "2028-01-31"],
    ["2026-06-28", "2027-06-28"],
    // The short month does not move later ends.
    ["2024-02-29", "2027-02-28"],
    [null, "2027-12-28"],
  ])("of %s is %s", (planned, expected) => {
    expect(renewedEnd(planned, "2026-12-28")).toBe(expected);
  });
});

describe("isPastEnd", () => {
  it.each([
    [null, "2026-12-27", true],
    [null, "2026-12-28", false],
    [null, null, false],
    ["2026-12-01", "2026-11-01", false],
  ])("ended %s, planned %s: %s", (endedOn, plannedEndDate, expected) => {
    expect(isPastEnd({ endedOn, plannedEndDate }, "2026-12-28")).toBe(expected);
  });
});

describe("contractsToRenew", () => {
  it("starts with the next to expire, then the latest expired", () => {
    const ending = (plannedEndDate: string | null, endedOn = null) => ({
      plannedEndDate,
      endedOn,
    });
    const found = contractsToRenew(
      [
        ending("2024-05-13"),
        ending("2027-01-28"),
        ending(null),
        ending("2027-01-27"),
        ending("2026-10-24"),
        ending("2026-12-28"),
        { plannedEndDate: "2026-12-01", endedOn: "2026-12-01" },
      ],
      "2026-12-28",
    );
    expect(found.map(({ plannedEndDate }) => plannedEndDate)).toEqual([
      "2026-12-28",
      "2027-01-27",
      "2026-10-24",
      "2024-05-13",
    ]);
  });
});
