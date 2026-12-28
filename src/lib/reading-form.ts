import { z } from "zod";
import { wholeNumber } from "./forms";

const index = wholeNumber(99_999_999);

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
