import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import type { MeterReading } from "./calculate";

export const MAX_METER_INDEX = 99_999_999;
export const meterIndex = z.int().min(0).max(MAX_METER_INDEX);
export const amount = z.int().min(0).max(1_000_000_000);

export const readingSchema = z.object({
  currentIndex: meterIndex,
  /** Present when the meter was replaced since the previous reading. */
  replacedMeter: z
    .object({ finalIndex: meterIndex, newStartIndex: meterIndex })
    .optional(),
});

export type ReadingInput = z.output<typeof readingSchema>;

/** What can be corrected on an invoice. Left out: stays as it is. */
export const correctionSchema = z.object({
  confirmedUsage: z.int().nonnegative().optional(),
  rent: amount.optional(),
  currentIndex: meterIndex.optional(),
});

export type CorrectionInput = z.output<typeof correctionSchema>;

export function buildReading(
  input: ReadingInput,
  previousIndex: number,
  unitPrice: number,
): MeterReading {
  const { currentIndex, replacedMeter } = input;
  if (!replacedMeter) {
    assertNotBelow(currentIndex, previousIndex, "Chỉ số mới");
    return { previousIndex, currentIndex, replacedMeterUsage: 0, unitPrice };
  }
  const { finalIndex, newStartIndex } = replacedMeter;
  assertNotBelow(finalIndex, previousIndex, "Chỉ số cuối của công tơ cũ");
  assertNotBelow(currentIndex, newStartIndex, "Chỉ số mới");
  return {
    previousIndex: newStartIndex,
    currentIndex,
    replacedMeterUsage: finalIndex - previousIndex,
    unitPrice,
  };
}

const COMPARED_MONTHS = 6;
const UNUSUAL_FACTOR = 2;
const UNUSUAL_EXTRA_KWH = 50;

/**
 * The normal monthly use: the median, which one wrong month does not move.
 * Null when there is too little to compare with. Oldest month first.
 */
export function usualUsage(usages: readonly number[]): number | null {
  const recent = usages.slice(-COMPARED_MONTHS).sort((a, b) => a - b);
  if (recent.length < 2) {
    return null;
  }
  const middle = Math.floor(recent.length / 2);
  return recent.length % 2 === 1
    ? recent[middle]
    : Math.round((recent[middle - 1] + recent[middle]) / 2);
}

/** So far above the normal use that the index was probably misread. */
export function isUnusual(usage: number, usual: number): boolean {
  return usage > usual * UNUSUAL_FACTOR && usage - usual >= UNUSUAL_EXTRA_KWH;
}

export function assertNotBelow(index: number, previous: number, name: string) {
  if (index < previous) {
    throw new BusinessRuleError(
      `${name} (${index}) nhỏ hơn chỉ số trước đó (${previous})`,
    );
  }
}

export function assertUsageConfirmed(
  unusual: { usage: number } | undefined,
  confirmed?: number,
) {
  if (unusual && confirmed !== unusual.usage) {
    throw new BusinessRuleError(
      "Điện dùng cao bất thường. Hãy kiểm tra lại chỉ số và xác nhận trước khi lưu hóa đơn.",
    );
  }
}
