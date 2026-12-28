import {
  FileSignature,
  HandCoins,
  History,
  Pencil,
  ReceiptText,
  Users,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { Person } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { paymentStatuses } from "@/domain/billing/overview";
import { contractInvoices } from "@/domain/billing/queries";
import { listRenewals } from "@/domain/contracts/queries";
import { findContract } from "@/domain/contracts/service";
import { renewedEnd } from "@/domain/contracts/terms";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today, vietnamDate } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { InvoiceList } from "../../invoices/invoice-list";
import { RenewButton } from "../renew-button";
import { PaymentBadge, TermBadges } from "../status";

export default async function ContractPage({
  params,
}: PageProps<"/contracts/[id]">) {
  const user = await requireUser();
  const contract = await findContract(getDatabase(), (await params).id);
  if (!contract) {
    notFound();
  }
  const invoices = await contractInvoices(getDatabase(), contract.id);
  const renewals = await listRenewals(getDatabase(), contract.id);
  const day = today();
  const status = (await paymentStatuses(getDatabase(), [contract], day)).get(
    contract.id,
  );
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
        status={
          <>
            {status && <PaymentBadge status={status} />}
            <TermBadges contract={contract} day={day} />
          </>
        }
      >
        {canWrite(user) && !contract.endedOn && (
          <>
            <LinkButton
              href={`/contracts/${contract.id}/edit`}
              variant="outline"
            >
              <Pencil aria-hidden /> Sửa
            </LinkButton>
            <RenewButton
              contractId={contract.id}
              roomNumber={contract.roomNumber}
              suggestedEnd={renewedEnd(contract.plannedEndDate, day)}
            />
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
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <ReceiptText aria-hidden />
              <h2>Hóa đơn</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <InvoiceList invoices={invoices.toReversed()} />
          </CardContent>
        </Card>
        <TermHistory contract={contract} renewals={renewals} />
      </div>
    </>
  );
}

/** The first term and every renewal, newest first. */
function TermHistory({
  contract,
  renewals,
}: {
  contract: { startDate: string; plannedEndDate: string | null };
  renewals: Awaited<ReturnType<typeof listRenewals>>;
}) {
  const untilDate = (end: string | null) =>
    end ? `tới ${formatDate(end)}` : "không hẹn ngày";
  const firstEnd = renewals[0]
    ? renewals[0].previousEndDate
    : contract.plannedEndDate;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <History aria-hidden />
          <h2>Lịch sử gia hạn</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {renewals.toReversed().map((renewal) => (
            <li
              key={renewal.id}
              className="flex flex-wrap justify-between gap-x-4 py-2.5"
            >
              <span className="font-semibold">
                Gia hạn {untilDate(renewal.newEndDate)}
              </span>
              <span className="text-muted-foreground">
                Ghi ngày {formatDate(vietnamDate(renewal.createdAt))}
              </span>
            </li>
          ))}
          <li className="flex flex-wrap justify-between gap-x-4 py-2.5">
            <span className="font-semibold">
              Hợp đồng đầu {untilDate(firstEnd)}
            </span>
            <span className="text-muted-foreground">
              Từ {formatDate(contract.startDate)}
            </span>
          </li>
        </ul>
      </CardContent>
    </Card>
  );
}
