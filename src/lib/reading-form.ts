import { z } from "zod";
import { MAX_METER_INDEX } from "@/domain/billing/reading";
import { wholeNumber } from "./forms";

const index = wholeNumber(MAX_METER_INDEX);

/** Reads the fields of the MeterFields component. */
export function readReading(formData: FormData) {
  const values = Object.fromEntries(formData);
  if (!formData.has("meterReplaced")) {
    return z.object({ currentIndex: index }).parse(values);
  }
  const { currentIndex, ...replacedMeter } = z
    .object({ currentIndex: index, finalIndex: index, newStartIndex: index })
    .parse(values);
  return { currentIndex, replacedMeter };
}
