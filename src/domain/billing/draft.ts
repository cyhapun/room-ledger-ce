import { BusinessRuleError } from "@/domain/errors";
import {
  electricityLine,
  type InvoiceLine,
  invoiceTotal,
  type MeterReading,
  rentLine,
  usageOf,
  waterLine,
} from "./calculate";
import { buildReading, isUnusual, type ReadingInput } from "./reading";

/** What a monthly invoice is calculated from, apart from the new index. */
export type MonthToBill = {
  rent: number;
  period: string;
  /** Null for the first month, when nothing has been used yet. */
  utilities: {
    usedIn: string;
    previousIndex: number;
    electricityPrice: number;
    waterFee: number;
    usualUsage: number | null;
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
 * A month of rent and the utilities used in the month before it. The form
 * calls this while an index is typed, and the server calls it again on saving.
 */
export function draftMonthlyInvoice(
  { rent, period, utilities }: MonthToBill,
  input?: ReadingInput,
): MonthlyDraft {
  const lines = [rentLine(rent, period)];
  if (!utilities) {
    if (input) {
      throw new BusinessRuleError(
        "Hóa đơn tháng đầu chỉ có tiền phòng. Điện nước được tính vào tháng sau",
      );
    }
    return { lines, total: invoiceTotal(lines) };
  }
  if (!input) {
    throw new BusinessRuleError("Cần nhập chỉ số điện");
  }
  const { usedIn, previousIndex, electricityPrice, waterFee } = utilities;
  const reading = buildReading(input, previousIndex, electricityPrice);
  lines.push(
    electricityLine(reading, usedIn),
    waterLine({ months: 1, fee: waterFee }, usedIn),
  );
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
