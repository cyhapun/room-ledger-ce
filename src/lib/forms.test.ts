import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import { birthYear, optional, submitForm, wholeNumber } from "./forms";

describe("wholeNumber", () => {
  it.each([
    ["2000000", 2_000_000],
    ["2.000.000", 2_000_000],
    [" 1 500 ", 1500],
    ["0", 0],
  ])("reads %s", (text, expected) => {
    expect(wholeNumber().parse(text)).toBe(expected);
  });

  it.each(["", "1,5", "1.50", "-5", "abc", "2000000000"])(
    "refuses %j",
    (text) => {
      expect(wholeNumber().safeParse(text).success).toBe(false);
    },
  );
});

describe("submitForm", () => {
  const form = new FormData();
  form.set("price", "abc");

  it("returns field errors with the values typed", async () => {
    const schema = z.object({ price: wholeNumber() });
    const state = await submitForm(form, async () => {
      schema.parse(Object.fromEntries(form));
      throw new Error("not reached");
    });
    expect(state.fieldErrors).toEqual({
      price: "Cần nhập số nguyên, không âm",
    });
    expect(state.values).toEqual({ price: "abc" });
  });

  it("never returns a password", async () => {
    const account = new FormData();
    account.set("username", "an");
    account.set("password", "a secret");
    const state = await submitForm(account, () =>
      Promise.reject(new BusinessRuleError("Trùng")),
    );
    expect(state.values).toEqual({ username: "an" });
  });

  it("returns broken rules and throws the rest", async () => {
    const fail = (error: Error) =>
      submitForm(form, () => Promise.reject(error));
    expect((await fail(new BusinessRuleError("Trùng"))).error).toBe("Trùng");
    await expect(fail(new Error("boom"))).rejects.toThrow("boom");
  });
});

describe("optional", () => {
  it("turns an empty field into null and checks the rest", () => {
    const schema = optional(z.string().regex(/^\d+$/));
    expect(schema.parse("  ")).toBeNull();
    expect(schema.parse("12")).toBe("12");
    expect(schema.safeParse("x").success).toBe(false);
  });
});

describe("birthYear", () => {
  it("accepts only four digits for a year", () => {
    expect(birthYear.parse("2000")).toBe(2000);
    for (const value of ["2e3", "0x7d0", "2000.0", "+2000", "1899", "9999"]) {
      expect(birthYear.safeParse(value).success).toBe(false);
    }
  });
});
