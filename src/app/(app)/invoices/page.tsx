import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDatabase } from "@/db/client";
import { contractsToBill, listInvoices } from "@/domain/billing/overview";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { InvoiceBadges, invoiceTitle } from "./labels";

const FILTERS = [
  { value: "open", label: "Chưa xong" },
  { value: "month", label: "Tháng này" },
  { value: "all", label: "Tất cả" },
  { value: "void", label: "Đã hủy" },
] as const;

type Invoice = Awaited<ReturnType<typeof listInvoices>>[number];

function OpenLink({ invoice }: { invoice: Invoice }) {
  return (
    <LinkButton
      href={`/invoices/${invoice.id}`}
      aria-label={`Xem hóa đơn phòng ${invoice.contract.roomNumber}, ${invoiceTitle(invoice)}`}
      variant="outline"
      size="sm"
    >
      Xem
    </LinkButton>
  );
}

export default async function InvoicesPage({
  searchParams,
}: PageProps<"/invoices">) {
  const user = await requireUser();
  const { status } = await searchParams;
  const filter = FILTERS.find(({ value }) => value === status)?.value ?? "open";
  const day = today();
  const period = periodOf(day);
  const [invoices, toBill] = await Promise.all([
    listInvoices(getDatabase(), filter, period),
    contractsToBill(getDatabase(), period),
  ]);

  return (
    <>
      <PageHeader title="Hóa đơn" />
      {toBill.length > 0 && (
        <section aria-labelledby="to-bill" className="space-y-3">
          <h2 id="to-bill" className="font-semibold text-lg">
            Cần lập hóa đơn ({toBill.length})
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {toBill.map(({ contract, period: month, dueOn }) => (
              <li key={contract.id}>
                <Card className="h-full justify-between gap-2 px-4">
                  <div>
                    <h3 className="font-semibold">
                      Phòng {contract.roomNumber}
                    </h3>
                    <p>{contract.tenants[0]?.fullName}</p>
                    <p
                      className={
                        dueOn < day
                          ? "text-destructive text-sm"
                          : "text-muted-foreground text-sm"
                      }
                    >
                      Tháng {formatPeriod(month)},{" "}
                      {dueOn < day ? "đã tới hạn" : "tới hạn"}{" "}
                      {formatDate(dueOn)}
                    </p>
                  </div>
                  {canWrite(user) && (
                    <LinkButton
                      href={`/contracts/${contract.id}/bill?period=${month}`}
                      aria-label={`Lập hóa đơn phòng ${contract.roomNumber}`}
                      size="sm"
                      className="self-start"
                    >
                      Lập hóa đơn
                    </LinkButton>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="issued" className="space-y-3">
        <h2 id="issued" className="font-semibold text-lg">
          Hóa đơn đã lập
        </h2>
        <FilterLinks path="/invoices" filters={FILTERS} current={filter} />
        {invoices.length === 0 ? (
          <p className="text-muted-foreground">Không có hóa đơn nào.</p>
        ) : (
          <>
            <ul className="space-y-3 md:hidden">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Card className="gap-2 px-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-lg">
                        Phòng {invoice.contract.roomNumber}
                      </h3>
                      <InvoiceBadges invoice={invoice} />
                    </div>
                    <p>
                      {invoiceTitle(invoice)}
                      {" · "}
                      {invoice.contract.tenants[0]?.fullName}
                    </p>
                    <div className="flex items-end justify-between gap-2">
                      <p>
                        <Due invoice={invoice} />
                        <span className="block text-muted-foreground text-sm">
                          Tổng {formatMoney(invoice.total)}
                        </span>
                      </p>
                      <OpenLink invoice={invoice} />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
            <Card className="hidden py-0 md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Phòng</TableHead>
                    <TableHead>Khách thuê</TableHead>
                    <TableHead>Kỳ</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Tổng</TableHead>
                    <TableHead className="text-right">Còn lại</TableHead>
                    <TableHead>
                      <span className="sr-only">Thao tác</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((invoice) => (
                    <TableRow key={invoice.id}>
                      <TableCell className="font-semibold">
                        {invoice.contract.roomNumber}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {invoice.contract.tenants[0]?.fullName}
                      </TableCell>
                      <TableCell>{invoiceTitle(invoice)}</TableCell>
                      <TableCell>
                        <InvoiceBadges invoice={invoice} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(invoice.total)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {!invoice.voidedAt &&
                          invoice.due !== 0 &&
                          formatMoney(invoice.due)}
                      </TableCell>
                      <TableCell className="text-right">
                        <OpenLink invoice={invoice} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </>
        )}
      </section>
    </>
  );
}

function Due({ invoice }: { invoice: Invoice }) {
  if (invoice.voidedAt || invoice.due === 0) {
    return null;
  }
  return (
    <strong>
      {invoice.due > 0
        ? `Còn nợ ${formatMoney(invoice.due)}`
        : `Trả khách ${formatMoney(Math.abs(invoice.due))}`}
    </strong>
  );
}
