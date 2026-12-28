import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import { ForbiddenError } from "./auth/session";
import { today } from "./dates";
import { parseWholeNumber } from "./numbers";

/** What a form action returns when nothing was saved. */
export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  /** What was typed, so that nothing has to be typed again. */
  values?: Record<string, string>;
};

/** Accepts "2000000" and "2.000.000", but not "1,5". */
export function wholeNumber(max = 1_000_000_000) {
  return z
    .string()
    .trim()
    .min(1, "Cần nhập ô này")
    .transform((text) => parseWholeNumber(text) ?? Number.NaN)
    .refine((value) => !Number.isNaN(value), {
      error: "Cần nhập số nguyên, không âm",
      abort: true,
    })
    .refine((value) => value <= max, "Số quá lớn");
}

const yearError = "Cần nhập năm sinh gồm 4 chữ số, ví dụ 1995";
export const birthYear = z
  .string()
  .regex(/^\d{4}$/, yearError)
  .transform(Number)
  .refine((year) => year >= 1900, "Năm sinh phải từ 1900")
  .refine(
    (year) => year <= Number(today().slice(0, 4)),
    "Năm sinh ở tương lai",
  );

export function requiredText(max: number) {
  return z
    .string()
    .trim()
    .min(1, "Cần nhập ô này")
    .max(max, `Tối đa ${max} ký tự`);
}

/** An empty field becomes null; anything else goes through the schema. */
export function optional<T extends z.ZodType<unknown, string>>(schema: T) {
  return z
    .string()
    .trim()
    .transform((text) => text || null)
    .pipe(schema.nullable());
}

/** Passwords are left out: they never go back to the browser. */
export function typedValues(formData: FormData): Record<string, string> {
  return Object.fromEntries(
    [...formData].filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" &&
        !entry[0].startsWith("$ACTION") &&
        entry[0] !== "password",
    ),
  );
}

/**
 * Runs a form action. Expected failures are returned to the form; anything
 * else, including the redirect after a success, is thrown.
 */
export async function submitForm<T extends FormState = never>(
  formData: FormData,
  action: () => Promise<T>,
): Promise<T | FormState> {
  try {
    return await action();
  } catch (error) {
    const values = typedValues(formData);
    if (error instanceof z.ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        fieldErrors[issue.path.join(".")] ??= issue.message;
      }
      return { error: "Hãy sửa các ô được đánh dấu.", fieldErrors, values };
    }
    if (error instanceof BusinessRuleError) {
      return { error: error.message, values };
    }
    if (error instanceof ForbiddenError) {
      return { error: "Tài khoản của bạn chỉ được xem.", values };
    }
    throw error;
  }
}
