import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { contractInvoices } from "@/domain/billing/queries";
import { findContract } from "@/domain/contracts/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { InvoiceBadges, invoiceTitle } from "../../invoices/labels";
import { ContractStatus } from "../status";

export default async function ContractPage({
  params,
}: PageProps<"/contracts/[id]">) {
  const user = await requireUser();
  const contract = await findContract(getDatabase(), (await params).id);
  if (!contract) {
    notFound();
  }
  const invoices = await contractInvoices(getDatabase(), contract.id);
  const facts = [
    { label: "Tiền thuê", value: `${formatMoney(contract.rent)}/tháng` },
    { label: "Tiền cọc", value: formatMoney(contract.deposit) },
    { label: "Bắt đầu", value: formatDate(contract.startDate) },
    {
      label: "Kết thúc dự kiến",
      value: contract.plannedEndDate
        ? formatDate(contract.plannedEndDate)
        : "Chưa hẹn",
    },
    {
      label: "Số điện lúc vào",
      value: formatNumber(contract.startMeterIndex),
    },
    ...(contract.legacyTerm
      ? [{ label: "Thời hạn ở app cũ", value: contract.legacyTerm }]
      : []),
  ];
  return (
    <>
      <PageHeader title={`Hợp đồng phòng ${contract.roomNumber}`}>
        {canWrite(user) && !contract.endedOn && (
          <>
            <LinkButton
              href={`/contracts/${contract.id}/edit`}
              variant="outline"
            >
              Sửa
            </LinkButton>
            <LinkButton
              href={`/contracts/${contract.id}/settle`}
              variant="outline"
            >
              Thanh lý
            </LinkButton>
            <LinkButton href={`/contracts/${contract.id}/bill`}>
              Lập hóa đơn
            </LinkButton>
          </>
        )}
      </PageHeader>
      <ContractStatus contract={contract} day={today()} />
      <Card>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1">
            {facts.map(({ label, value }) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h2 className="text-muted-foreground">Khách thuê</h2>
            <ul>
              {contract.tenants.map((tenant, position) => (
                <li key={tenant.id}>
                  <Link
                    href={`/tenants/${tenant.id}`}
                    className="text-primary underline"
                  >
                    {tenant.fullName}
                  </Link>
                  {position === 0 && contract.tenants.length > 1 && (
                    <span className="text-muted-foreground"> (đứng tên)</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
      <h2 className="font-semibold text-lg">Hóa đơn</h2>
      {invoices.length === 0 ? (
        <p className="text-muted-foreground">Chưa có hóa đơn.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {invoices.toReversed().map((invoice) => (
            <li key={invoice.id}>
              <Link
                href={`/invoices/${invoice.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-muted"
              >
                <span className="font-medium">{invoiceTitle(invoice)}</span>
                <span className="flex flex-wrap items-center gap-3">
                  <InvoiceBadges invoice={invoice} />
                  <span className="tabular-nums">
                    {formatMoney(invoice.total)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
