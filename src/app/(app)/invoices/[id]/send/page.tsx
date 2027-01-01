import { ImageDown } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ledgerView } from "@/assistant/guest-view";
import { PageHeader } from "@/components/page-header";

import { findInvoice } from "@/domain/billing/overview";
import { canWrite, requireUser } from "@/lib/auth/session";
import { getBankAccount } from "@/lib/env";
import { invoiceTitle } from "../../labels";
import { NextRoom } from "../../next-room";
import { SendButtons } from "./send-buttons";

export default async function SendInvoicePage({
  params,
  searchParams,
}: PageProps<"/invoices/[id]/send">) {
  const user = await requireUser();
  const { id } = await params;
  const invoice = await ledgerView(user, (db) => findInvoice(db, id));
  if (!invoice || invoice.voidedAt) {
    notFound();
  }
  const title = `${invoiceTitle(invoice)}, phòng ${invoice.contract.roomNumber}`;
  const showNote = !!invoice.note && (await searchParams).note === "1";
  const image = `/invoices/${invoice.id}/image${showNote ? "?note=1" : ""}`;
  return (
    <>
      <div className="mx-auto max-w-md space-y-4 print:hidden">
        <PageHeader
          icon={ImageDown}
          back={{ href: `/invoices/${invoice.id}`, label: "Hóa đơn" }}
          title="Gửi khách"
          description={title}
        />
        {invoice.note && (
          <Link
            className="block text-primary underline"
            href={showNote ? `/invoices/${invoice.id}/send` : "?note=1"}
          >
            {showNote ? "Ẩn ghi chú trên ảnh" : "Thêm ghi chú vào ảnh"}
          </Link>
        )}
        <SendButtons
          key={image}
          image={image}
          fileName={`${invoice.kind === "settlement" ? "thanh-ly" : "hoa-don"}-${invoice.contract.roomNumber}-${invoice.period}.png`}
        />
        <NextRoom invoice={invoice} editable={canWrite(user)} />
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
        className="mx-auto w-full max-w-md rounded-2xl bg-white shadow-panel print:max-w-full print:border-0"
      />
    </>
  );
}
