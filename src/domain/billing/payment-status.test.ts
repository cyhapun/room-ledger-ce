import { describe, expect, it } from "vitest";
import type { InvoiceStatus } from "./calculate";
import { type PaymentStatus, paymentStatus } from "./payment-status";

const DAY = "2027-06-20";
const invoice = (period: string, status: InvoiceStatus, due = 0) => ({
  period,
  status,
  due,
});
const paidJune = invoice("2027-06", "paid");

describe("paymentStatus", () => {
  it.each<[string, ReturnType<typeof invoice>[], string | null, PaymentStatus]>(
    [
      ["five days left", [], "2027-06-25", "not_due"],
      ["three days left", [], "2027-06-23", "due_soon"],
      ["today", [], "2027-06-20", "due_today"],
      ["a day late", [], "2027-06-19", "overdue"],
      ["this month paid", [paidJune], "2027-07-15", "paid"],
      ["next month almost due", [paidJune], "2027-06-22", "due_soon"],
      [
        "this month not paid",
        [invoice("2027-06", "unpaid", 100)],
        "2027-07-15",
        "unpaid",
      ],
      [
        "this month partly paid",
        [invoice("2027-06", "partial", 50)],
        "2027-07-15",
        "partial",
      ],
      [
        "an earlier debt behind a paid month",
        [invoice("2027-05", "partial", 50), paidJune],
        "2027-07-15",
        "previous_unpaid",
      ],
      [
        "too much paid",
        [invoice("2027-06", "refund_due", -50)],
        "2027-07-15",
        "refund_due",
      ],
      [
        "a debt before money to give back",
        [
          invoice("2027-05", "refund_due", -50),
          invoice("2027-06", "unpaid", 100),
        ],
        "2027-07-15",
        "unpaid",
      ],
    ],
  )("%s", (_, invoices, nextDueOn, expected) => {
    expect(paymentStatus({ ended: false, invoices, nextDueOn }, DAY)).toBe(
      expected,
    );
  });

  it("of an ended contract is about open money only", () => {
    const status = (...invoices: ReturnType<typeof invoice>[]) =>
      paymentStatus({ ended: true, invoices, nextDueOn: null }, DAY);
    expect(status(invoice("2027-01", "paid"))).toBe("ended");
    expect(status(invoice("2027-01", "unpaid", 10))).toBe("unpaid");
    expect(status(invoice("2027-01", "refund_due", -10))).toBe("refund_due");
  });
});
