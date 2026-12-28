import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import type { MeterReading } from "./calculate";

const meterIndex = z.int().min(0).max(99_999_999);
export const amount = z.int().min(0).max(1_000_000_000);

export const readingSchema = z.object({
  currentIndex: meterIndex,
  /** Present when the meter was replaced since the previous reading. */
  replacedMeter: z
    .object({ finalIndex: meterIndex, newStartIndex: meterIndex })
    .optional(),
});

export function buildReading(
  input: z.output<typeof readingSchema>,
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

function assertNotBelow(index: number, previous: number, name: string) {
  if (index < previous) {
    throw new BusinessRuleError(
      `${name} (${index}) nhỏ hơn chỉ số trước đó (${previous})`,
    );
  }
}
