import { Pencil } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { typicalUsageBefore } from "@/domain/billing/invoices";
import { findInvoice } from "@/domain/billing/overview";
import { contractReadings } from "@/domain/billing/queries";
import { canWrite, requireUser } from "@/lib/auth/session";
import { saveCorrection } from "../../actions";
import { canCorrect, invoiceTitle } from "../../labels";
import { CorrectForm } from "./correct-form";

export default async function CorrectInvoicePage({
  params,
}: PageProps<"/invoices/[id]/correct">) {
  const editable = canWrite(await requireUser());
  const invoice = await findInvoice(getDatabase(), (await params).id);
  if (!invoice) {
    notFound();
  }
  const href = `/invoices/${invoice.id}`;
  if (!editable || !canCorrect(invoice)) {
    redirect(href);
  }
  const history = await contractReadings(getDatabase(), invoice.contractId);
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader
        icon={Pencil}
        back={{ href, label: invoiceTitle(invoice) }}
        title={`Sửa hóa đơn phòng\u00a0${invoice.contract.roomNumber}`}
      />
      <Card>
        <CardContent>
          <CorrectForm
            action={saveCorrection.bind(null, invoice.id, invoice.paid)}
            invoice={{
              lines: invoice.lines,
              usualUsage: typicalUsageBefore(history, invoice.period),
              reading: invoice.reading,
              total: invoice.total,
              paid: invoice.paid,
            }}
            cancelHref={href}
          />
        </CardContent>
      </Card>
    </div>
  );
}
