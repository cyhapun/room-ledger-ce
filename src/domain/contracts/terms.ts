import { daysBetween } from "@/domain/billing/payment-status";
import { addMonths, dueDate, periodOf } from "@/domain/billing/period";

/** Editable defaults for new contracts. */
export const USUAL_DEPOSIT = 0;
const USUAL_MONTHS = 12;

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
