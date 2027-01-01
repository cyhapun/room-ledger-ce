import {
  FileSignature,
  HandCoins,
  History,
  Images,
  Pencil,
  ReceiptText,
  Users,
} from "lucide-react";
import { notFound } from "next/navigation";
import { ledgerView } from "@/assistant/guest-view";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { depositShortfall } from "@/domain/billing/calculate";
import { paymentStatuses } from "@/domain/billing/overview";
import { contractInvoices } from "@/domain/billing/queries";
import { suggestedRenewalEnd } from "@/domain/contracts/defaults";
import { listPhotos } from "@/domain/contracts/photos";
import { listRenewals } from "@/domain/contracts/queries";
import { findContract } from "@/domain/contracts/service";

import { canWrite, requireUser } from "@/lib/auth/session";
import { today, vietnamDate } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { InvoiceList } from "../../invoices/invoice-list";
import { People } from "../people";
import { Photos } from "../photos";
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
  const { invoices, status } = await ledgerView(user, async (db) => ({
    invoices: await contractInvoices(db, contract.id),
    status: (await paymentStatuses(db, [contract], today())).get(contract.id),
  }));
  const renewals = await listRenewals(getDatabase(), contract.id);
  const day = today();

  const facts = [
    { label: "Tiền thuê", value: `${formatMoney(contract.rent)}/tháng` },
    {
      label: "Cọc thỏa thuận",
      value: formatMoney(contract.agreedDeposit ?? contract.deposit),
    },
    { label: "Cọc đã nhận", value: formatMoney(contract.deposit) },
    ...(!contract.endedOn && depositShortfall(contract) > 0
      ? [
          {
            label: "Cọc còn thiếu",
            value: formatMoney(depositShortfall(contract)),
          },
        ]
      : []),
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
              currentEnd={contract.plannedEndDate}
              suggestedEnd={suggestedRenewalEnd(contract.plannedEndDate, day)}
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
              <h2>Người ở ({contract.tenants.length})</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <People contract={contract} editable={canWrite(user)} />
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
        <div className="space-y-5">
          <TermHistory contract={contract} renewals={renewals} />
          <Card>
            <CardHeader>
              <CardTitle>
                <Images aria-hidden />
                <h2>Ảnh hợp đồng</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Photos
                contractId={contract.id}
                photos={await listPhotos(getDatabase(), contract.id)}
                editable={canWrite(user)}
              />
            </CardContent>
          </Card>
        </div>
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
