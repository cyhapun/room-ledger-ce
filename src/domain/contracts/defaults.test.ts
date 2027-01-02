import { afterEach, describe, expect, it, vi } from "vitest";
import { firstManagedPeriod } from "@/domain/billing/invoices";
import { readContractDefaults, suggestedRenewalEnd } from "./defaults";
import { usualEnd } from "./terms";

afterEach(() => vi.unstubAllEnvs());

describe("server-side contract defaults", () => {
  it("applies configured defaults to new and renewed contracts", () => {
    vi.stubEnv("DEFAULT_CONTRACT_DEPOSIT", "123000");
    vi.stubEnv("DEFAULT_CONTRACT_TERM_MONTHS", "3");

    const { amount, term } = readContractDefaults();
    expect(amount).toBe(123000);
    expect(usualEnd("2030-01-31", 1, term)).toBe("2030-04-30");
    expect(suggestedRenewalEnd("2030-01-31", "2030-04-30")).toBe("2030-07-31");
  });

  it("uses neutral defaults without configured settings", () => {
    vi.stubEnv("DEFAULT_CONTRACT_DEPOSIT", undefined);
    vi.stubEnv("DEFAULT_CONTRACT_TERM_MONTHS", undefined);
    expect(readContractDefaults()).toEqual({ amount: 0, term: 12 });
  });

  it.each([
    ["-1", "12"],
    ["123.5", "1"],
    ["1000000001", "1"],
    ["0", "0"],
    ["0", "121"],
    ["0", "bad"],
  ])("rejects unsafe defaults %s and %s", (deposit, months) => {
    vi.stubEnv("DEFAULT_CONTRACT_DEPOSIT", deposit);
    vi.stubEnv("DEFAULT_CONTRACT_TERM_MONTHS", months);
    expect(readContractDefaults).toThrow("Invalid contract defaults");
  });
});

it("only limits imported history when a valid month is configured", () => {
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", undefined);
  expect(firstManagedPeriod()).toBe("");
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", "2032-04");
  expect(firstManagedPeriod()).toBe("2032-04");
  vi.stubEnv("LEDGER_FIRST_MANAGED_PERIOD", "2032-13");
  expect(firstManagedPeriod).toThrow("Invalid LEDGER_FIRST_MANAGED_PERIOD");
});
