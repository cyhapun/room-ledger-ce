import Link from "next/link";
import { PeriodLabel } from "@/components/list-parts";
import { formatMoney } from "@/lib/format";
import { InvoiceBadges, invoiceTitle } from "./labels";

type Invoice = { id: string } & Parameters<typeof invoiceTitle>[0] &
  Parameters<typeof InvoiceBadges>[0]["invoice"];

/** The invoices of one contract or room, in the order given. */
export function InvoiceList({ invoices }: { invoices: Invoice[] }) {
  if (invoices.length === 0) {
    return <p className="text-muted-foreground">Chưa có hóa đơn.</p>;
  }
  return (
    <ul className="divide-y">
      {invoices.map((invoice) => (
        <li key={invoice.id}>
          <Link
            href={`/invoices/${invoice.id}`}
            className="flex items-center justify-between gap-3 rounded-lg py-3 hover:bg-muted sm:px-2"
          >
            <span className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <PeriodLabel>{invoiceTitle(invoice)}</PeriodLabel>
              <InvoiceBadges invoice={invoice} />
            </span>
            <span className="min-w-24 text-right font-semibold tabular-nums">
              {invoice.total < 0 ? "Trả " : ""}
              {formatMoney(Math.abs(invoice.total))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
