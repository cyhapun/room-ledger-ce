/** Billing months, written YYYY-MM. Dates are written YYYY-MM-DD. */

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function monthNumber(period: string): number {
  const [year, month] = period.split("-").map(Number);
  return year * 12 + month - 1;
}

export function periodOf(date: string): string {
  return date.slice(0, 7);
}

export function firstDayOf(period: string): string {
  return `${period}-01`;
}

export function formatPeriod(period: string): string {
  const [year, month] = period.split("-");
  return `${month}/${year}`;
}

export function addMonths(period: string, months: number): string {
  const total = monthNumber(period) + months;
  const year = String(Math.floor(total / 12)).padStart(4, "0");
  return `${year}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function monthsBetween(from: string, to: string): number {
  return monthNumber(to) - monthNumber(from);
}

/** Rent falls due each month on the day the contract started. */
export function dueDate(startDate: string, period: string): string {
  const [year, month] = period.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(startDate.slice(8)), daysInMonth);
  return `${period}-${String(day).padStart(2, "0")}`;
}

/**
 * The last month of rent a tenant has used. Leaving up to and including the
 * due date does not start another month.
 */
export function lastRentPeriod(startDate: string, endedOn: string): string {
  const start = periodOf(startDate);
  const end = periodOf(endedOn);
  const last = endedOn > dueDate(startDate, end) ? end : addMonths(end, -1);
  return monthsBetween(start, last) < 0 ? start : last;
}
