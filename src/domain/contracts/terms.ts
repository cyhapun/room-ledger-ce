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

/** Still lived in after the agreed end. */
export function isPastEnd(
  contract: { endedOn: string | null; plannedEndDate: string | null },
  day: string,
): boolean {
  return (
    contract.endedOn === null &&
    contract.plannedEndDate !== null &&
    contract.plannedEndDate < day
  );
}
