import { afterEach, describe, expect, it, vi } from "vitest";
import { readContractDefaults, suggestedRenewalEnd } from "./defaults";
import { usualEnd } from "./terms";

describe("server-side contract defaults", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("applies configured defaults to new and renewed contracts", () => {
    vi.stubEnv("DEFAULT_CONTRACT_DEPOSIT", "123000");
    vi.stubEnv("DEFAULT_CONTRACT_TERM_MONTHS", "3");

    const { amount, term } = readContractDefaults();
    expect(amount).toBe(123000);
    expect(usualEnd("2030-01-31", 1, term)).toBe("2030-04-30");
    expect(suggestedRenewalEnd("2030-01-31", "2030-04-30")).toBe("2030-07-31");
  });

  it("rejects out-of-range settings", () => {
    vi.stubEnv("DEFAULT_CONTRACT_TERM_MONTHS", "121");
    expect(() => readContractDefaults()).toThrow("Invalid contract defaults");
  });
});
