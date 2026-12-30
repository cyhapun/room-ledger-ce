import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import {
  billableMonths,
  describeMonth,
  firstManagedPeriod,
  monthlyRecordedReading,
} from "@/domain/billing/invoices";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { contractInvoices } from "@/domain/billing/queries";
import { MissingRateError } from "@/domain/billing/settlement-utilities";
import { findContract } from "@/domain/contracts/service";
import { BusinessRuleError } from "@/domain/errors";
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
  const billed = (await contractInvoices(db, id)).filter(
    (invoice) => invoice.kind === "monthly",
  );
  const managedFrom = contract.legacyId ? firstManagedPeriod() : "";
  const months = billableMonths(
    contract,
    billed.map((invoice) => invoice.period),
    periodOf(today()),
  );
  const { period: requested } = await searchParams;
  // A link from a stale list must never silently switch to a later month.
  const issued = billed.find((invoice) => invoice.period === requested);
  if (issued) {
    redirect(`/invoices/${issued.id}`);
  }
  const period =
    months.find((month) => month === requested) ??
    months[contract.legacyId ? months.length - 1 : 0];
  const month = await describeMonth(db, contract, period).catch(
    (error: unknown) => {
      if (error instanceof BusinessRuleError) {
        return error;
      }
      throw error;
    },
  );

  const recorded = await monthlyRecordedReading(db, contract.id, period);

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
      {months.some((value) => value < period && value >= managedFrom) && (
        <p
          role="alert"
          className="rounded-lg bg-amber-100 p-3 text-amber-950 text-sm"
        >
          Còn thiếu hóa đơn tháng{" "}
          {months
            .filter((value) => value < period && value >= managedFrom)
            .map(formatPeriod)
            .join(", ")}
          . Kiểm tra lại các kỳ này trước khi lập hóa đơn mới.
        </p>
      )}
      <Card>
        <CardContent>
          {month instanceof BusinessRuleError ? (
            <p>
              {month.message}
              {month instanceof MissingRateError && (
                <Link href="/prices" className="ml-1 text-primary underline">
                  Nhập giá điện nước
                </Link>
              )}
            </p>
          ) : (
            <BillForm
              key={period}
              action={billContract.bind(null, id, month)}
              month={month}
              recordedIndex={recorded?.currentIndex}
              cancelHref={`/contracts/${id}`}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
