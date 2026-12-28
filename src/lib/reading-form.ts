import { z } from "zod";
import { MAX_METER_INDEX } from "@/domain/billing/reading";
import { BusinessRuleError } from "@/domain/errors";
import { wholeNumber } from "./whole-number";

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

const correctionForm = z.object({
  rent: wholeNumber().optional(),
  currentIndex: index.optional(),
});

export function readCorrection(formData: FormData) {
  return correctionForm.parse(Object.fromEntries(formData));
}

const labels: Record<string, string> = {
  rent: "Tiền phòng",
  currentIndex: "Chỉ số điện mới",
  finalIndex: "Số cuối của công tơ cũ",
  newStartIndex: "Số đầu của công tơ mới",
};

/** The same fields and calculations as saving, with a live explanation. */
export function previewInvoice<T>(calculate: () => T): {
  draft?: T;
  error?: string;
} {
  try {
    return { draft: calculate() };
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const label = labels[String(issue.path[0])];
      return { error: label ? `${label}: ${issue.message}` : issue.message };
    }
    if (error instanceof BusinessRuleError) {
      return { error: error.message };
    }
    throw error;
  }
}
