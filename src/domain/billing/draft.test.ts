import { describe, expect, it } from "vitest";
import { draftMonthlyInvoice, type MonthToBill } from "./draft";
import { usualUsage } from "./reading";

const month: MonthToBill = {
  rent: 800_000,
  period: "2027-06",
  waterFee: 50_000,
  utilities: {
    usedIn: "2027-05",
    previousIndex: 1000,
    electricityPrice: 3000,

    usualUsage: 40,
  },
};
const first: MonthToBill = { ...month, utilities: null };

describe("draftMonthlyInvoice", () => {
  it("adds up rent, electricity and water", () => {
    const draft = draftMonthlyInvoice(month, { currentIndex: 1040 });
    expect(draft.lines.map(({ amount }) => amount)).toEqual([
      800_000, 120_000, 50_000,
    ]);
    expect(draft.total).toBe(970_000);
    expect(draft.unusual).toBeUndefined();
  });

  it("includes prepaid water in the first month", () => {
    expect(draftMonthlyInvoice(first).total).toBe(850_000);
    expect(() => draftMonthlyInvoice(first, { currentIndex: 1 })).toThrow(
      "gồm tiền phòng",
    );
  });

  it("refuses a missing or lower index", () => {
    expect(() => draftMonthlyInvoice(month)).toThrow("Cần nhập");
    expect(() => draftMonthlyInvoice(month, { currentIndex: 999 })).toThrow(
      "nhỏ hơn",
    );
  });

  it("counts both meters when one was replaced", () => {
    const draft = draftMonthlyInvoice(month, {
      currentIndex: 30,
      replacedMeter: { finalIndex: 1010, newStartIndex: 0 },
    });
    expect(draft.lines[1].quantity).toBe(40);
  });

  it.each([
    [80, 40, false],
    [90, 40, true],
    // Twice as much, but only a few kWh.
    [20, 5, false],
    [200, null, false],
  ])("%s kWh with a usual use of %s: unusual %s", (usage, usual, expected) => {
    const utilities = month.utilities && {
      ...month.utilities,
      usualUsage: usual,
    };
    const draft = draftMonthlyInvoice(
      { ...month, utilities },
      { currentIndex: 1000 + usage },
    );
    expect(draft.unusual !== undefined).toBe(expected);
  });
});

describe("usualUsage", () => {
  it.each([
    [[], null],
    [[40], null],
    [[40, 51], 46],
    [[40, 200, 50], 50],
    // Only the last six months count.
    [[900, 900, 900, 10, 20, 30, 40, 50, 60], 35],
  ])("of %j is %s", (usages, expected) => {
    expect(usualUsage(usages)).toBe(expected);
  });
});
