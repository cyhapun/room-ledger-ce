import { ReceiptText } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { billableMonths, describeMonth } from "@/domain/billing/invoices";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { contractInvoices } from "@/domain/billing/queries";
import { findContract } from "@/domain/contracts/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { billContract } from "./actions";
import { BillForm } from "./bill-form";

export default async function BillPage({
  params,
  searchParams,
}: PageProps<"/contracts/[id]/bill">) {
  const { id } = await params;
  if (!canWrite(await requireUser())) {
    redirect(`/contracts/${id}`);
  }
  const db = getDatabase();
  const contract = await findContract(db, id);
  if (!contract) {
    notFound();
  }
  if (contract.endedOn) {
    redirect(`/contracts/${id}`);
  }
  const billed = (await contractInvoices(db, id))
    .filter((invoice) => invoice.kind === "monthly")
    .map((invoice) => invoice.period);
  const months = billableMonths(contract, billed, periodOf(today()));
  const { period: requested } = await searchParams;
  const period =
    months.find((month) => month === requested) ??
    months[contract.legacyId ? months.length - 1 : 0];
  const month = await describeMonth(db, contract, period);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={ReceiptText}
        back={{ href: `/contracts/${id}`, label: "Hợp đồng" }}
        title={`Lập hóa đơn phòng ${contract.roomNumber}`}
        description={contract.tenants[0]?.fullName}
      />
      {months.length > 1 && (
        <nav aria-label="Chọn tháng" className="flex flex-wrap gap-2">
          {months.map((value) => (
            <LinkButton
              key={value}
              href={`/contracts/${id}/bill?period=${value}`}
              variant={value === period ? "default" : "outline"}
              size="sm"
              aria-current={value === period ? "true" : undefined}
            >
              Tháng {formatPeriod(value)}
            </LinkButton>
          ))}
        </nav>
      )}
      <Card>
        <CardContent>
          <BillForm
            key={period}
            action={billContract.bind(null, id, period)}
            period={period}
            month={month}
            cancelHref={`/contracts/${id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
