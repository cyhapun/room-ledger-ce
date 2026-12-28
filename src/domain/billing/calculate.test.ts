import { describe, expect, it } from "vitest";
import {
  electricityLine,
  invoiceBalance,
  invoiceDisplayAmount,
  invoiceTotal,
  rentLine,
  settlementLines,
  settlementSummary,
  waterLine,
} from "./calculate";

const reading = {
  previousIndex: 1000,
  currentIndex: 1100,
  replacedMeterUsage: 0,
  unitPrice: 3500,
};

describe("invoice lines", () => {
  it("rejects a line larger than a database integer before showing it", () => {
    expect(() =>
      electricityLine({ ...reading, currentIndex: 99999999 }),
    ).toThrow("quá lớn");
    expect(() => waterLine({ months: 3, fee: 1000000000 })).toThrow("quá lớn");
    expect(waterLine({ months: 2, fee: 1000000000 }).amount).toBe(2000000000);
  });

  it("uses the price on the reading (legacy defect 3)", () => {
    expect(electricityLine(reading)).toMatchObject({
      quantity: 100,
      unitPrice: 3500,
      amount: 350_000,
    });
  });

  it("adds usage from a replaced meter", () => {
    const line = electricityLine({
      ...reading,
      previousIndex: 0,
      currentIndex: 40,
      replacedMeterUsage: 25,
    });
    expect(line.quantity).toBe(65);
  });

  it("refuses an index below the previous one (legacy defect 4)", () => {
    expect(() => electricityLine({ ...reading, currentIndex: 100 })).toThrow(
      RangeError,
    );
  });

  it("totals the lines (legacy defect 10)", () => {
    const lines = [
      rentLine(2_000_000, "2027-06"),
      electricityLine(reading),
      waterLine({ months: 1, fee: 50_000 }),
    ];
    expect(invoiceTotal(lines)).toBe(2_400_000);
  });

  it.each([1.5, Number.NaN, -1])("refuses the rent %s", (rent) => {
    expect(() => rentLine(rent, "2027-06")).toThrow(RangeError);
  });
});

describe("invoiceBalance", () => {
  it.each([
    [[], 0, 2400, "unpaid"],
    [[1000], 1000, 1400, "partial"],
    [[1000, 1400], 2400, 0, "paid"],
    [[1000, -1000], 0, 2400, "unpaid"],
  ] as const)("payments %j", (payments, paid, due, status) => {
    expect(invoiceBalance(2400, payments)).toEqual({ paid, due, status });
  });

  it.each([
    [[], -600, "refund_due"],
    [[-400], -200, "refund_due"],
    [[-600], 0, "paid"],
  ] as const)("refunds %j of a negative total", (payments, due, status) => {
    expect(invoiceBalance(-600, payments)).toMatchObject({ due, status });
  });

  it("treats an invoice for nothing as paid", () => {
    expect(invoiceBalance(0, []).status).toBe("paid");
  });
});

describe("settlement", () => {
  const input = {
    utilities: [
      electricityLine(reading),
      waterLine({ months: 1, fee: 50_000 }),
    ],
    charges: [{ description: "Sửa khóa", amount: 100_000 }],
    debts: [{ period: "2027-05", amount: 200_000 }],
    extraRefund: 0,
    deposit: 1_000_000,
  };

  it("refunds what is left of the deposit", () => {
    const lines = settlementLines(input);
    expect(lines.map(({ kind, amount }) => [kind, amount])).toEqual([
      ["electricity", 350_000],
      ["water", 50_000],
      ["other", 100_000],
      ["debt", 200_000],
      ["deposit", -1_000_000],
    ]);
    expect(settlementSummary(lines)).toEqual({
      deposit: 1_000_000,
      extraRefund: 0,
      owed: 700_000,
      refund: 300_000,
    });
  });

  it("adds the extra refund to the deposit", () => {
    const lines = settlementLines({ ...input, extraRefund: 500_000 });
    expect(settlementSummary(lines)).toMatchObject({
      extraRefund: 500_000,
      refund: 800_000,
    });
  });

  it("leaves the tenant owing when the deposit is too small", () => {
    const lines = settlementLines({ ...input, deposit: 400_000 });
    expect(settlementSummary(lines).refund).toBe(-300_000);
    expect(invoiceTotal(lines)).toBe(300_000);
  });

  it("leaves out empty lines", () => {
    const lines = settlementLines({
      utilities: [electricityLine(reading)],
      charges: [],
      debts: [],
      extraRefund: 0,
      deposit: 0,
    });
    expect(lines.map((line) => line.kind)).toEqual(["electricity"]);
  });
});

it.each([
  [2_400_000, 0, 2_000_000, 0],
  [2_400_000, 400_000, 0, 400_000],
  [2_400_000, 0, 0, 2_400_000],
  [-500_000, 0, 0, 500_000],
  [2_190_000, -210_000, 0, 210_000],
])(
  "shows the correct amount on the image for total %i, due %i, transferred %i",
  (total, due, movedToSettlement, amount) => {
    expect(invoiceDisplayAmount({ total, due, movedToSettlement })).toBe(
      amount,
    );
  },
);
