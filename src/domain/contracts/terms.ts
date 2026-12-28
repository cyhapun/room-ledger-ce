import { daysBetween } from "@/domain/billing/payment-status";
import {
  addMonths,
  dueDate,
  monthsBetween,
  periodOf,
} from "@/domain/billing/period";

/** Editable defaults for new contracts. */
export function contractDefaults(deposit?: string, months?: string) {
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

const defaults = contractDefaults(
  process.env.NEXT_PUBLIC_DEFAULT_DEPOSIT,
  process.env.NEXT_PUBLIC_TERM_MONTHS,
);
export const USUAL_DEPOSIT = defaults.amount;
const USUAL_MONTHS = defaults.term;

/** The end after a number of usual terms, on the same day of the month. */
export function usualEnd(from: string, terms = 1): string {
  return dueDate(from, addMonths(periodOf(from), terms * USUAL_MONTHS));
}

/** The first end after the given day, counted on from the agreed one. */
export function renewedEnd(plannedEndDate: string | null, day: string): string {
  if (!plannedEndDate) {
    return usualEnd(day);
  }
  let terms = 1;
  while (usualEnd(plannedEndDate, terms) <= day) {
    terms++;
  }
  return usualEnd(plannedEndDate, terms);
}

type Term = { endedOn: string | null; plannedEndDate: string | null };

/** Still lived in after the agreed end. */
export function isPastEnd({ endedOn, plannedEndDate }: Term, day: string) {
  return endedOn === null && plannedEndDate !== null && plannedEndDate < day;
}

/** How many days before the agreed end the owner is reminded. */
const REMINDER_DAYS = 30;

/** About to reach the agreed end, the last day included. */
export function isExpiring({ endedOn, plannedEndDate }: Term, day: string) {
  return (
    endedOn === null &&
    plannedEndDate !== null &&
    plannedEndDate >= day &&
    daysBetween(day, plannedEndDate) <= REMINDER_DAYS
  );
}

/** The ones about to expire, the next first, then the latest expired. */
export function contractsToRenew<T extends Term>(
  contracts: readonly T[],
  day: string,
): T[] {
  const byEnd = (a: T, b: T) =>
    String(a.plannedEndDate).localeCompare(String(b.plannedEndDate));
  return [
    ...contracts.filter((contract) => isExpiring(contract, day)).sort(byEnd),
    ...contracts
      .filter((contract) => isPastEnd(contract, day))
      .sort(byEnd)
      .reverse(),
  ];
}

/** Whole months lived in since the start, and the days after the last one. */
export function stayLength(startDate: string, day: string) {
  const period = periodOf(day);
  const began =
    dueDate(startDate, period) <= day ? period : addMonths(period, -1);
  return {
    months: monthsBetween(periodOf(startDate), began),
    days: daysBetween(dueDate(startDate, began), day),
  };
}
