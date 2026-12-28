import type { InvoiceStatus } from "./calculate";
import { periodOf } from "./period";

export type PaymentStatus =
  | "previous_unpaid"
  | "unpaid"
  | "partial"
  | "refund_due"
  | "overdue"
  | "due_today"
  | "due_soon"
  | "paid"
  | "not_due"
  | "ended";

/** How many days before the due day rent counts as due soon. */
export const SOON_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

/**
 * Where a contract stands on the given day. Open money comes first, the oldest
 * before all, so that a paid month never hides an earlier debt.
 */
export function paymentStatus(
  contract: {
    ended: boolean;
    /** Every invoice that is not void. */
    invoices: readonly { period: string; due: number; status: InvoiceStatus }[];
    /** When the first month without an invoice falls due. */
    nextDueOn: string | null;
  },
  day: string,
): PaymentStatus {
  const { ended, invoices, nextDueOn } = contract;
  const period = periodOf(day);
  const unpaid = invoices.filter(({ due }) => due > 0);
  if (unpaid.some((invoice) => invoice.period < period)) {
    return ended ? "unpaid" : "previous_unpaid";
  }
  if (unpaid.length > 0) {
    return unpaid.some(({ status }) => status === "partial")
      ? "partial"
      : "unpaid";
  }
  if (invoices.some(({ due }) => due < 0)) {
    return "refund_due";
  }
  if (ended) {
    return "ended";
  }
  const daysLeft = nextDueOn === null ? null : daysBetween(day, nextDueOn);
  if (daysLeft !== null && daysLeft <= SOON_DAYS) {
    return daysLeft < 0 ? "overdue" : daysLeft === 0 ? "due_today" : "due_soon";
  }
  return invoices.some((invoice) => invoice.period >= period)
    ? "paid"
    : "not_due";
}
