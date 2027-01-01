import { afterEach, expect, it, vi } from "vitest";
import { firstManagedPeriod } from "@/domain/billing/invoices";
import { contractDefaults } from "./terms";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("uses neutral defaults and accepts editable contract settings", () => {
  expect(contractDefaults()).toEqual({ amount: 0, term: 12 });
  expect(contractDefaults("450000", "3")).toEqual({ amount: 450000, term: 3 });
});

it.each([
  ["-1", "12"],
  ["123.5", "1"],
  ["1000000001", "1"],
  ["0", "0"],
  ["0", "121"],
  ["0", "bad"],
])("rejects unsafe defaults %s and %s", (deposit, months) => {
  expect(() => contractDefaults(deposit, months)).toThrow(
    "Invalid contract defaults",
  );
});

it("only limits imported history when a valid month is configured", () => {
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", undefined);
  expect(firstManagedPeriod()).toBe("");
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", "2032-04");
  expect(firstManagedPeriod()).toBe("2032-04");
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", "2032-13");
  expect(firstManagedPeriod).toThrow("Invalid LEDGER_FIRST_MANAGED_PERIOD");
});
