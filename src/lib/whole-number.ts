import { z } from "zod";
import { parseWholeNumber } from "./numbers";

/** Accepts "2000000" and "2.000.000", but not "1,5". */
export function wholeNumber(max = 1_000_000_000) {
  return z
    .string("Cần nhập ô này")
    .trim()
    .min(1, "Cần nhập ô này")
    .transform((text) => parseWholeNumber(text) ?? Number.NaN)
    .refine((value) => !Number.isNaN(value), {
      error: "Cần nhập số nguyên, không âm",
      abort: true,
    })
    .refine((value) => value <= max, "Số quá lớn");
}
