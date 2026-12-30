import type { lineKind } from "@/db/schema";
import { BusinessRuleError } from "@/domain/errors";
import { formatPeriod } from "./period";

// The only code that calculates money. Amounts are whole VND.

export type InvoiceLine = {
  kind: (typeof lineKind.enumValues)[number];
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type MeterReading = {
  previousIndex: number;
  currentIndex: number;
  /** kWh used on the old meter when it was replaced during the period. */
  replacedMeterUsage: number;
  unitPrice: number;
};

export type InvoiceStatus = "unpaid" | "partial" | "paid" | "refund_due";

function assertWholeNumber(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a whole number of at least 0`);
  }
}

function line(
  kind: InvoiceLine["kind"],
  description: string,
  quantity: number,
  unitPrice: number,
): InvoiceLine {
  // invoice_lines.amount and its quantity * unit_price check use int4.
  const amount = quantity * unitPrice;
  if (amount < -2_147_483_648 || amount > 2_147_483_647) {
    throw new BusinessRuleError(
      `${description}: số tiền quá lớn. Hãy kiểm tra lại số lượng và đơn giá.`,
    );
  }
  return {
    kind,
    description,
    quantity,
    unitPrice,
    amount,
  };
}

export function rentLine(rent: number, period: string): InvoiceLine {
  assertWholeNumber(rent, "Rent");
  return line("rent", `Tiền phòng tháng ${formatPeriod(period)}`, 1, rent);
}

/** `usedIn` is the month of use; a settlement can cover several. */
export function waterLine(
  water: { months: number; fee: number },
  usedIn?: string,
): InvoiceLine {
  assertWholeNumber(water.months, "Months of water");
  assertWholeNumber(water.fee, "Water fee");
  return line(
    "water",
    `Tiền nước ${usageLabel(usedIn)}`,
    water.months,
    water.fee,
  );
}

function usageLabel(usedIn?: string) {
  return usedIn ? `tháng ${formatPeriod(usedIn)}` : "cuối kỳ";
}

/** kWh used, on both meters when one was replaced. */
export function usageOf(reading: Omit<MeterReading, "unitPrice">): number {
  return (
    reading.currentIndex - reading.previousIndex + reading.replacedMeterUsage
  );
}

export function electricityLine(
  reading: MeterReading,
  usedIn?: string,
): InvoiceLine {
  assertWholeNumber(reading.previousIndex, "Previous index");
  assertWholeNumber(reading.currentIndex, "Current index");
  assertWholeNumber(reading.replacedMeterUsage, "Replaced meter usage");
  assertWholeNumber(reading.unitPrice, "Electricity price");
  if (reading.currentIndex < reading.previousIndex) {
    throw new RangeError(
      `Current index ${reading.currentIndex} is below the previous index ${reading.previousIndex}`,
    );
  }
  return line(
    "electricity",
    `Tiền điện ${usageLabel(usedIn)}`,
    usageOf(reading),
    reading.unitPrice,
  );
}

/** The same line with another quantity or price. */
export function changeLine(
  { kind, description, quantity, unitPrice }: InvoiceLine,
  change: { quantity?: number; unitPrice?: number },
): InvoiceLine {
  const changed = { quantity, unitPrice, ...change };
  assertWholeNumber(changed.quantity, "Quantity");
  assertWholeNumber(changed.unitPrice, "Unit price");
  return line(kind, description, changed.quantity, changed.unitPrice);
}

export function invoiceTotal(lines: readonly { amount: number }[]): number {
  return lines.reduce((sum, { amount }) => sum + amount, 0);
}

/**
 * Reversals and refunds are negative payments, so a plain sum is always right.
 * A negative amount due is owed to the tenant.
 */
export function invoiceBalance(
  total: number,
  payments: readonly number[],
): { paid: number; due: number; status: InvoiceStatus } {
  const paid = payments.reduce((sum, amount) => sum + amount, 0);
  const due = total - paid;
  if (due < 0) {
    return { paid, due, status: "refund_due" };
  }
  const status = due === 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
  return { paid, due, status };
}

export function settlementLines(input: {
  utilities: readonly InvoiceLine[];
  charges: readonly { description: string; amount: number }[];
  /** Unpaid invoices of the contract. */
  debts: readonly { period: string; amount: number }[];
  /** Money returned on top of the deposit, such as unused rent. */
  extraRefund: number;
  deposit: number;
}): InvoiceLine[] {
  const lines = [...input.utilities];
  for (const { description, amount } of input.charges) {
    assertWholeNumber(amount, description);
    lines.push(line("other", description, 1, amount));
  }
  for (const { period, amount } of input.debts) {
    assertWholeNumber(amount, `Debt of ${period}`);
    lines.push(
      line("debt", `Nợ hóa đơn tháng ${formatPeriod(period)}`, 1, amount),
    );
  }
  assertWholeNumber(input.extraRefund, "Extra refund");
  if (input.extraRefund > 0) {
    lines.push(
      line("refund", "Tiền hoàn thêm cho khách", 1, -input.extraRefund),
    );
  }
  assertWholeNumber(input.deposit, "Deposit");
  if (input.deposit > 0) {
    lines.push(line("deposit", "Tiền cọc", 1, -input.deposit));
  }
  return lines;
}

/** `refund` = deposit + extra refund - owed. Negative: the tenant pays it. */
export function settlementSummary(
  lines: readonly Pick<InvoiceLine, "kind" | "amount">[],
) {
  const sum = (kinds: InvoiceLine["kind"][]) =>
    invoiceTotal(lines.filter(({ kind }) => kinds.includes(kind)));
  const deposit = 0 - sum(["deposit"]);
  const extraRefund = 0 - sum(["refund"]);
  const refund = 0 - invoiceTotal(lines);
  return { deposit, extraRefund, owed: deposit + extraRefund - refund, refund };
}

/** A receipt shows the settled amount. A transferred balance shows zero here. */
export function invoiceDisplayAmount({
  total,
  due,
  movedToSettlement,
}: {
  total: number;
  due: number;
  movedToSettlement: number;
}) {
  return Math.abs(due === 0 && movedToSettlement === 0 ? total : due);
}

export function depositShortfall({
  deposit,
  agreedDeposit,
}: {
  deposit: number;
  agreedDeposit?: number | null;
}) {
  return (agreedDeposit ?? deposit) - deposit;
}
