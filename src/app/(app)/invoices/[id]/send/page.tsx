import { ImageDown } from "lucide-react";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { getDatabase } from "@/db/client";
import { findInvoice } from "@/domain/billing/overview";
import { requireUser } from "@/lib/auth/session";
import { getBankAccount } from "@/lib/env";
import { invoiceTitle } from "../../labels";
import { SendButtons } from "./send-buttons";

export default async function SendInvoicePage({
  params,
}: PageProps<"/invoices/[id]/send">) {
  await requireUser();
  const invoice = await findInvoice(getDatabase(), (await params).id);
  if (!invoice || invoice.voidedAt) {
    notFound();
  }
  const title = `${invoiceTitle(invoice)}, phòng ${invoice.contract.roomNumber}`;
  const image = `/invoices/${invoice.id}/image`;
  return (
    <>
      <div className="space-y-5 print:hidden">
        <PageHeader icon={ImageDown} title="Gửi khách" description={title}>
          <LinkButton href={`/invoices/${invoice.id}`} variant="outline">
            Quay lại
          </LinkButton>
        </PageHeader>
        <SendButtons
          image={image}
          fileName={`hoa-don-${invoice.contract.roomNumber}-${invoice.period}.png`}
        />
        {!getBankAccount() && (
          <p className="text-muted-foreground text-sm">
            Chưa cài tài khoản ngân hàng nên hóa đơn không có mã QR.
          </p>
        )}
      </div>
      {/* biome-ignore lint/performance/noImgElement: a private, changing image */}
      <img
        src={image}
        alt={`Hóa đơn ${title}`}
        className="w-full max-w-md rounded-2xl bg-white shadow-panel print:max-w-full print:border-0"
      />
    </>
  );
}
