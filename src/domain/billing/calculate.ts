/** The only code that calculates money. Amounts are whole VND. */

export type InvoiceLine = {
  kind: "rent" | "electricity" | "water" | "other" | "deposit" | "adjustment";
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

export type InvoiceStatus = "unpaid" | "partial" | "paid";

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
  return {
    kind,
    description,
    quantity,
    unitPrice,
    amount: quantity * unitPrice,
  };
}

export function rentLine(rent: number): InvoiceLine {
  assertWholeNumber(rent, "Rent");
  return line("rent", "Tiền phòng", 1, rent);
}

export function waterLine(fee: number): InvoiceLine {
  assertWholeNumber(fee, "Water fee");
  return line("water", "Tiền nước", 1, fee);
}

export function electricityLine(reading: MeterReading): InvoiceLine {
  assertWholeNumber(reading.previousIndex, "Previous index");
  assertWholeNumber(reading.currentIndex, "Current index");
  assertWholeNumber(reading.replacedMeterUsage, "Replaced meter usage");
  assertWholeNumber(reading.unitPrice, "Electricity price");
  if (reading.currentIndex < reading.previousIndex) {
    throw new RangeError(
      `Current index ${reading.currentIndex} is below the previous index ${reading.previousIndex}`,
    );
  }
  const usage =
    reading.currentIndex - reading.previousIndex + reading.replacedMeterUsage;
  return line("electricity", "Tiền điện", usage, reading.unitPrice);
}

export function invoiceTotal(lines: readonly { amount: number }[]): number {
  return lines.reduce((sum, { amount }) => sum + amount, 0);
}

/** Reversals are negative payments, so a plain sum is always right. */
export function invoiceBalance(
  total: number,
  payments: readonly number[],
): { paid: number; due: number; status: InvoiceStatus } {
  const paid = payments.reduce((sum, amount) => sum + amount, 0);
  const due = total - paid;
  const status = due <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
  return { paid, due, status };
}

export function settlementLines(input: {
  reading: MeterReading;
  /** Null when water is already billed for the period. */
  waterFee: number | null;
  otherCharges: readonly { description: string; amount: number }[];
  deposit: number;
  depositApplied: number;
}): { lines: InvoiceLine[]; depositToRefund: number } {
  const lines = [electricityLine(input.reading)];
  if (input.waterFee !== null) {
    lines.push(waterLine(input.waterFee));
  }
  for (const { description, amount } of input.otherCharges) {
    assertWholeNumber(amount, description);
    lines.push(line("other", description, 1, amount));
  }

  const { deposit, depositApplied } = input;
  assertWholeNumber(depositApplied, "Deposit applied");
  if (depositApplied > Math.min(deposit, invoiceTotal(lines))) {
    throw new RangeError(
      "Deposit applied exceeds the deposit or the settlement charges",
    );
  }
  if (depositApplied > 0) {
    lines.push(line("deposit", "Trừ tiền cọc", 1, -depositApplied));
  }
  return { lines, depositToRefund: deposit - depositApplied };
}
