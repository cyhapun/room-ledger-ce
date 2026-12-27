import { describe, expect, it } from "vitest";
import {
  electricityLine,
  invoiceBalance,
  invoiceTotal,
  rentLine,
  settlementLines,
  waterLine,
} from "./calculate";

const reading = {
  previousIndex: 1000,
  currentIndex: 1100,
  replacedMeterUsage: 0,
  unitPrice: 3500,
};

describe("invoice lines", () => {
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
      rentLine(2_000_000),
      electricityLine(reading),
      waterLine(50_000),
    ];
    expect(invoiceTotal(lines)).toBe(2_400_000);
  });

  it.each([1.5, Number.NaN, -1])("refuses the rent %s", (rent) => {
    expect(() => rentLine(rent)).toThrow(RangeError);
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

  it("treats an invoice for nothing as paid", () => {
    expect(invoiceBalance(0, []).status).toBe("paid");
  });
});

describe("settlementLines", () => {
  const charges = {
    reading,
    waterFee: 50_000,
    otherCharges: [{ description: "Sửa khóa", amount: 100_000 }],
    deposit: 1_000_000,
  };

  it("applies part of the deposit and refunds the rest", () => {
    const { lines, depositToRefund } = settlementLines({
      ...charges,
      depositApplied: 500_000,
    });
    expect(invoiceTotal(lines)).toBe(0);
    expect(depositToRefund).toBe(500_000);
  });

  it("leaves out water that is already billed", () => {
    const { lines } = settlementLines({
      ...charges,
      waterFee: null,
      depositApplied: 0,
    });
    expect(lines.map((line) => line.kind)).toEqual(["electricity", "other"]);
  });

  it("refuses to apply more than the charges or the deposit", () => {
    expect(() =>
      settlementLines({ ...charges, depositApplied: 500_001 }),
    ).toThrow(RangeError);
    expect(() =>
      settlementLines({ ...charges, deposit: 100, depositApplied: 101 }),
    ).toThrow(RangeError);
  });
});
