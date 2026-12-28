import {
  FileSignature,
  HandCoins,
  Pencil,
  ReceiptText,
  Users,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PeriodLabel, Person } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
      <PageHeader
        icon={FileSignature}
        back={{ href: "/contracts", label: "Hợp đồng" }}
        title={`Hợp đồng phòng ${contract.roomNumber}`}
        status={<ContractStatus contract={contract} day={today()} />}
      >
        {canWrite(user) && !contract.endedOn && (
          <>
            <LinkButton
              href={`/contracts/${contract.id}/edit`}
              variant="outline"
            >
              <Pencil aria-hidden /> Sửa
            </LinkButton>
            <LinkButton
              href={`/contracts/${contract.id}/settle`}
              variant="outline"
            >
              <HandCoins aria-hidden /> Thanh lý
            </LinkButton>
            <LinkButton href={`/contracts/${contract.id}/bill`}>
              <ReceiptText aria-hidden /> Lập hóa đơn
            </LinkButton>
          </>
        )}
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>
              <FileSignature aria-hidden />
              <h2>Thỏa thuận</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 sm:grid-cols-2">
              {facts.map(({ label, value }) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 border-b border-dashed py-2.5 last:border-0 sm:nth-last-2:odd:border-0"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <Users aria-hidden />
              <h2>Khách thuê</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {contract.tenants.map((tenant, position) => (
                <li key={tenant.id}>
                  <Link
                    href={`/tenants/${tenant.id}`}
                    className="block hover:text-primary"
                  >
                    <Person name={tenant.fullName}>
                      {position === 0 && contract.tenants.length > 1 && (
                        <span className="text-muted-foreground text-xs">
                          Đứng tên hợp đồng
                        </span>
                      )}
                    </Person>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <ReceiptText aria-hidden />
            <h2>Hóa đơn</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <p className="text-muted-foreground">Chưa có hóa đơn.</p>
          ) : (
            <ul className="divide-y">
              {invoices.toReversed().map((invoice) => (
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
                      {formatMoney(invoice.total)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
