import { BusinessRuleError } from "@/domain/errors";
import {
  changeLine,
  electricityLine,
  type InvoiceLine,
  invoiceTotal,
  type MeterReading,
  rentLine,
  usageOf,
  waterLine,
} from "./calculate";
import { formatPeriod } from "./period";
import {
  assertNotBelow,
  buildReading,
  type CorrectionInput,
  isUnusual,
  type ReadingInput,
} from "./reading";

/** What a monthly invoice is calculated from, apart from the new index. */
export type MonthToBill = {
  rent: number;
  waterFee: number;
  period: string;
  /** Null for the first month, when nothing has been used yet. */
  utilities: {
    usedIn: string;
    previousIndex: number;
    electricityPrice: number;

    usualUsage: number | null;
    /** A later bill may already depend on the index being re-entered. */
    next?: { previousIndex: number; period: string };
  } | null;
};

export type MonthlyDraft = {
  lines: InvoiceLine[];
  total: number;
  reading?: MeterReading;
  /** The normal and the new use, when the new one is far above it. */
  unusual?: { usage: number; usual: number };
};

/**
 * Prepaid rent and water plus electricity consumed in the preceding period. The form
 * calls this while an index is typed, and the server calls it again on saving.
 */
export function draftMonthlyInvoice(
  { rent, period, utilities, waterFee }: MonthToBill,
  input?: ReadingInput,
): MonthlyDraft {
  const lines = [rentLine(rent, period)];
  const water = waterLine({ months: 1, fee: waterFee }, period);
  if (!utilities) {
    lines.push(water);
    if (input) {
      throw new BusinessRuleError(
        "Hóa đơn tháng đầu gồm tiền phòng và nước. Điện được tính vào tháng sau",
      );
    }
    return { lines, total: invoiceTotal(lines) };
  }
  if (!input) {
    throw new BusinessRuleError("Cần nhập chỉ số điện");
  }
  const { usedIn, previousIndex, electricityPrice } = utilities;
  const reading = buildReading(input, previousIndex, electricityPrice);
  const { next } = utilities;
  if (next && next.previousIndex !== reading.currentIndex) {
    throw new BusinessRuleError(
      `Chỉ số mới phải là ${next.previousIndex} để khớp với tháng ${formatPeriod(next.period)}`,
    );
  }
  lines.push(electricityLine(reading, usedIn), water);
  const usage = usageOf(reading);
  const usual = utilities.usualUsage;
  return {
    lines,
    total: invoiceTotal(lines),
    reading,
    unusual:
      usual !== null && isUnusual(usage, usual) ? { usage, usual } : undefined,
  };
}

/** An issued invoice, as far as a correction needs it. */
export type InvoiceToCorrect = {
  lines: InvoiceLine[];
  reading: MeterReading | null;
  usualUsage?: number | null;
};

/**
 * The invoice with another index or rent. All other lines and the prices of
 * then stay. Shared by the form and the server, like the draft above.
 */
export function draftCorrection(
  { lines, reading, usualUsage: usual }: InvoiceToCorrect,
  { rent, currentIndex }: CorrectionInput,
): MonthlyDraft {
  const corrected = reading && {
    previousIndex: reading.previousIndex,
    currentIndex: currentIndex ?? reading.currentIndex,
    replacedMeterUsage: reading.replacedMeterUsage,
    unitPrice: reading.unitPrice,
  };
  if (corrected) {
    assertNotBelow(
      corrected.currentIndex,
      corrected.previousIndex,
      "Chỉ số mới",
    );
  }
  const newIndex = corrected && corrected.currentIndex !== reading.currentIndex;
  if (newIndex) {
    // Some imported bills stored the whole electricity cost as one unit.
    const electricity = lines.filter((line) => line.kind === "electricity");
    if (
      electricity.length !== 1 ||
      electricity[0].quantity !== usageOf(reading) ||
      electricity[0].unitPrice !== reading.unitPrice
    ) {
      throw new BusinessRuleError(
        "Không xác định được đơn giá điện từ hóa đơn cũ. Hãy kiểm tra lại trước khi sửa chỉ số.",
      );
    }
  }
  const changed = lines.map(
    ({ kind, description, quantity, unitPrice, amount }) => {
      const line = { kind, description, quantity, unitPrice, amount };
      if (kind === "rent" && rent !== undefined) {
        return changeLine(line, { unitPrice: rent });
      }
      return kind === "electricity" && newIndex
        ? changeLine(line, { quantity: usageOf(corrected) })
        : line;
    },
  );
  if (
    !newIndex &&
    changed.every(({ amount }, index) => amount === lines[index].amount)
  ) {
    throw new BusinessRuleError("Chưa có gì thay đổi");
  }
  const usage = corrected ? usageOf(corrected) : 0;
  return {
    unusual:
      newIndex && usual != null && isUnusual(usage, usual)
        ? { usage, usual }
        : undefined,
    lines: changed,
    total: invoiceTotal(changed),
    reading: corrected ?? undefined,
  };
}
