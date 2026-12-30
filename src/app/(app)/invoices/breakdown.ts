import { invoiceTotal } from "@/domain/billing/calculate";
import type { findInvoice } from "@/domain/billing/overview";
import { formatPeriod } from "@/domain/billing/period";
import { formatDate, formatMoney } from "@/lib/format";

type Invoice = NonNullable<Awaited<ReturnType<typeof findInvoice>>>;
export function breakdown(invoice: Invoice) {
  const rows: [string, string][] = [];
  const { checkout, contract } = invoice;
  if (invoice.kind === "monthly")
    return {
      rows,
      groups: [
        {
          title: "Tiền phòng và dịch vụ",
          subtotal: invoice.total,
          lines: invoice.lines,
        },
      ],
    };
  rows.push(["Ngày nhận phòng", formatDate(contract.startDate)]);
  const end = checkout?.endedOn ?? (invoice.voidedAt ? null : contract.endedOn);
  if (end) rows.push(["Ngày trả phòng", formatDate(end)]);
  const paid = checkout?.collected;
  if (paid) {
    const period = formatPeriod(paid.period);
    if (
      paid.paid >= paid.rent + paid.water &&
      paid.paid >= (paid.total ?? Number.POSITIVE_INFINITY)
    ) {
      rows.push(
        [`Đã thu phòng ${period}`, formatMoney(paid.rent)],
        [`Đã thu nước ${period}`, formatMoney(paid.water)],
      );
    } else rows.push([`Đã thu chung ${period}`, formatMoney(paid.paid)]);
  }
  const retained = checkout?.agreement?.retain ?? 0;
  const lines = invoice.lines.filter(
    (line) => line.amount !== 0 || line.kind === "electricity",
  );
  if (checkout)
    rows.push(
      ["Cọc thực nhận", formatMoney(checkout.deposit)],
      ...(retained
        ? [["Cọc giữ lại", formatMoney(retained)] as [string, string]]
        : []),
    );
  const retainedLine = retained
    ? lines.find(
        (line) =>
          line.kind === "other" &&
          line.description === "Giữ cọc theo thỏa thuận" &&
          line.amount === retained,
      )
    : undefined;
  const charges = lines.filter(
    (line) =>
      line !== retainedLine &&
      line.kind !== "deposit" &&
      line.kind !== "refund",
  );
  const refunds = lines
    .filter((line) => line.kind === "refund" || line.kind === "deposit")
    .map((line) => {
      const value =
        line.kind === "deposit" && retainedLine
          ? -line.amount - retained
          : -line.amount;
      return {
        ...line,
        description: line.kind === "deposit" ? "Hoàn cọc" : line.description,
        amount: value,
      };
    })
    .filter((line) => line.amount !== 0);
  return {
    rows,
    groups: [
      {
        title: "Khoản khách phải trả",
        subtotal: invoiceTotal(charges),
        lines: charges,
      },
      {
        title: "Khoản chủ trọ trả khách",
        subtotal: invoiceTotal(refunds),
        lines: refunds,
      },
    ].filter((group) => group.lines.length),
  };
}
