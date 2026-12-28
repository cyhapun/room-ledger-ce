import { type LegacyDocument, toInteger, toText } from "./values";

// What the legacy app shows for an invoice: a port of `list_bills_data` in
// `routers/bills.py`. It is written apart from the conversion on purpose, so
// that the comparison can find mistakes in it.

/** Python: `int(a or b or 0)`, and 0 when that fails. */
function intOr(...values: unknown[]): number {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "" && value !== 0) {
      return toInteger(value) ?? 0;
    }
  }
  return 0;
}

export function legacyInvoiceView(
  bill: LegacyDocument,
  payments: LegacyDocument[],
  waterFee: number,
) {
  const rent = intOr(bill.room_price, bill.rent_amount);
  const electricity = intOr(
    bill.electric_cost,
    bill.electric_amount,
    bill.electric,
  );
  const other = intOr(bill.other_cost);
  let water = intOr(bill.water_cost, bill.water_amount, bill.water);

  let total: number;
  if (bill.total === undefined || bill.total === null) {
    if (!water && !("water_cost" in bill)) {
      water = waterFee;
    }
    total = rent + electricity + other + water;
  } else {
    total = toInteger(bill.total) ?? rent + electricity + other + water;
  }

  const paid =
    bill.paid_amount === undefined || bill.paid_amount === null
      ? payments.reduce((sum, payment) => sum + intOr(payment.amount), 0)
      : (toInteger(bill.paid_amount) ?? 0);
  const status =
    toText(bill.status) || (paid >= total && total > 0 ? "paid" : "unpaid");
  return {
    rent,
    electricity,
    water,
    other,
    total,
    paid,
    remaining: Math.max(0, total - paid),
    status,
  };
}
