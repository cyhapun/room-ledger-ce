import { renewedEnd } from "./terms";

/** Editable defaults for new contracts. */
function contractDefaults(deposit?: string, months?: string) {
  const amount = Number(deposit || "0");
  const term = Number(months || "12");
  if (
    !Number.isInteger(amount) ||
    amount < 0 ||
    amount > 1_000_000_000 ||
    !Number.isInteger(term) ||
    term < 1 ||
    term > 120
  ) {
    throw new Error("Invalid contract defaults");
  }
  return { amount, term };
}

export function readContractDefaults() {
  return contractDefaults(
    process.env.DEFAULT_CONTRACT_DEPOSIT,
    process.env.DEFAULT_CONTRACT_TERM_MONTHS,
  );
}

export function suggestedRenewalEnd(
  plannedEndDate: string | null,
  day: string,
) {
  return renewedEnd(plannedEndDate, day, readContractDefaults().term);
}
