import { randomUUID } from "node:crypto";
import {
  FileSignature,
  HandCoins,
  History,
  ImageDown,
  Pencil,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ledgerView } from "@/assistant/guest-view";
import { ConfirmButton } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Person } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { findInvoice } from "@/domain/billing/overview";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today, vietnamDate } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cancelInvoice, savePayment, undoPayment } from "../actions";
import { breakdown } from "../breakdown";
import { canCorrect, InvoiceBadges, invoiceTitle } from "../labels";
import { InvoiceLines } from "../lines";
import { NextRoom } from "../next-room";
import { RefundReminder } from "../refund-reminder";
import { PaymentForm } from "./payment-form";

const METHODS = {
  transfer: "Chuyển khoản",
  cash: "Tiền mặt",
  other: "Khác",
  settlement: "Chuyển sang thanh lý",
} as const;

export default async function InvoicePage({
  params,
}: PageProps<"/invoices/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const invoice = await ledgerView(user, (db) => findInvoice(db, id));
  if (!invoice) {
    notFound();
  }
  const { rows, groups } = breakdown(invoice);
  const { contract, payments } = invoice;
  const active = invoice.voidedAt === null;
  const editable = canWrite(user) && active;
  const reversed = new Set(
    payments.map(({ reversesPaymentId }) => reversesPaymentId),
  );

  return (
    <>
      <PageHeader
        icon={ReceiptText}
        back={{ href: "/invoices", label: "Hóa đơn" }}
        title={`${invoiceTitle(invoice)}, phòng\u00a0${contract.roomNumber}`}
        status={<InvoiceBadges invoice={invoice} />}
        description={`Lập ngày ${formatDate(vietnamDate(invoice.issuedAt))}`}
      >
        <LinkButton href={`/contracts/${contract.id}`} variant="outline">
          <FileSignature aria-hidden /> Hợp đồng
        </LinkButton>
        {editable && canCorrect(invoice) && (
          <LinkButton
            href={`/invoices/${invoice.id}/correct`}
            variant="outline"
          >
            <Pencil aria-hidden /> Sửa hóa đơn
          </LinkButton>
        )}
        {active && (
          <LinkButton href={`/invoices/${invoice.id}/send`}>
            <ImageDown aria-hidden /> Gửi khách
          </LinkButton>
        )}
      </PageHeader>
      <NextRoom invoice={invoice} editable={editable} />
      {active && <RefundReminder refunds={invoice.otherRefunds} />}
      {invoice.voidReason && <p>Lý do hủy: {invoice.voidReason}</p>}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {contract.tenants[0] ? (
                <Link
                  href={`/tenants/${contract.tenants[0].id}`}
                  className="hover:text-primary"
                >
                  <Person name={contract.tenants[0].fullName}>
                    <Badge variant="outline">Phòng {contract.roomNumber}</Badge>
                  </Person>
                </Link>
              ) : (
                "Chưa rõ khách thuê"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {invoice.previousInvoiceId && (
              <Link
                className="text-primary underline"
                href={`/invoices/${invoice.previousInvoiceId}`}
              >
                Xem hóa đơn trước khi sửa
              </Link>
            )}
            {invoice.needsReview && (
              <p className="text-destructive">Cần kiểm tra hóa đơn này.</p>
            )}
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2 text-sm">
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
            {groups.map((group) => (
              <section key={group.title}>
                <h2 className="font-semibold text-primary">
                  {group.title}
                  {invoice.kind === "settlement" && (
                    <span className="block tabular-nums">
                      {formatMoney(group.subtotal)}
                    </span>
                  )}
                </h2>
                <InvoiceLines lines={group.lines} reading={invoice.reading} />
              </section>
            ))}
            <dl className="grid grid-cols-2 gap-y-1 border-t pt-3">
              <dt>{invoice.total < 0 ? "Tổng trả khách" : "Tổng cộng"}</dt>
              <dd className="text-right tabular-nums">
                {formatMoney(Math.abs(invoice.total))}
              </dd>
              <dt>{invoice.paid < 0 ? "Đã trả khách" : "Đã thu"}</dt>
              <dd className="text-right font-semibold text-emerald-700 tabular-nums">
                {formatMoney(Math.abs(invoice.paid))}
              </dd>
              {invoice.movedToSettlement > 0 && (
                <>
                  <dt>Chuyển sang thanh lý</dt>
                  <dd className="text-right tabular-nums">
                    {formatMoney(invoice.movedToSettlement)}
                  </dd>
                </>
              )}
              {active && invoice.due !== 0 && (
                <>
                  <dt className="font-bold text-base">
                    {invoice.due < 0 ? "Còn phải trả khách" : "Còn nợ"}
                  </dt>
                  <dd
                    className={cn(
                      "text-right font-bold text-base tabular-nums",
                      invoice.due !== 0 && "text-red-700",
                    )}
                  >
                    {formatMoney(Math.abs(invoice.due))}
                  </dd>
                </>
              )}
            </dl>
            {active && invoice.otherDebt > 0 && (
              <p className="text-destructive text-sm">
                Khách còn nợ {formatMoney(invoice.otherDebt)} ở các hóa đơn
                khác.
              </p>
            )}
            {invoice.note && <p>Ghi chú: {invoice.note}</p>}
          </CardContent>
        </Card>

        <div className="space-y-5">
          {editable && invoice.due !== 0 && (
            <Card id="payment" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>
                  <HandCoins aria-hidden />
                  {invoice.due > 0 ? "Thu tiền" : "Trả tiền cho khách"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PaymentForm
                  key={payments.length}
                  action={savePayment.bind(null, invoice.id, invoice.due)}
                  amount={Math.abs(invoice.due)}
                  refund={invoice.due < 0}
                  day={today()}
                  requestKey={randomUUID()}
                />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>
                <History aria-hidden /> Các lần thu, trả tiền
              </CardTitle>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-muted-foreground">Chưa có.</p>
              ) : (
                <ul className="divide-y">
                  {payments.map((payment) => (
                    <li key={payment.id} className="space-y-2 py-2">
                      <div className="flex justify-between gap-4">
                        <span>
                          {payment.reversesPaymentId
                            ? "Hoàn tác"
                            : METHODS[payment.method]}
                          <span className="block text-muted-foreground text-sm">
                            {formatDate(vietnamDate(payment.paidAt))}
                            {payment.note && `. ${payment.note}`}
                            {reversed.has(payment.id) && ". Đã hoàn tác"}
                          </span>
                        </span>
                        <span className="tabular-nums">
                          {formatMoney(payment.amount)}
                        </span>
                      </div>
                      {editable &&
                        (!invoice.settled ||
                          (payment.amount < 0 &&
                            invoice.movedToSettlement === 0)) &&
                        payment.method !== "settlement" &&
                        !payment.reversesPaymentId &&
                        !reversed.has(payment.id) && (
                          <ConfirmButton
                            action={undoPayment.bind(
                              null,
                              invoice.id,
                              payment.id,
                            )}
                            label="Hoàn tác"
                            question={`Hoàn tác khoản ${payment.amount < 0 ? "trả khách" : "thu"} ${formatMoney(Math.abs(payment.amount))} của phòng ${contract.roomNumber}? Giao dịch vẫn được giữ trong lịch sử.`}
                            reasonLabel="Lý do"
                            confirmLabel="Hoàn tác"
                            size="sm"
                          />
                        )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {editable && invoice.settled && (
            <p className="text-muted-foreground text-sm">
              Hợp đồng đã thanh lý. Cần hủy thanh lý trước khi sửa hóa đơn hoặc
              hoàn tác khoản thu.
            </p>
          )}
          {editable && !invoice.settled && (
            <ConfirmButton
              action={cancelInvoice.bind(null, invoice.id)}
              label={
                invoice.kind === "settlement"
                  ? "Hủy thanh lý"
                  : "Hủy hóa đơn này"
              }
              question={
                invoice.kind === "settlement"
                  ? `Hủy thanh lý phòng ${contract.roomNumber}? Hợp đồng sẽ có hiệu lực trở lại và các khoản nợ cũ được mở lại.`
                  : `Hủy hóa đơn ${invoiceTitle(invoice).toLowerCase()} phòng ${contract.roomNumber}? Hóa đơn vẫn được giữ trong mục Đã hủy và có thể lập lại.`
              }
              reasonLabel="Lý do hủy"
              confirmLabel={
                invoice.kind === "settlement" ? "Hủy thanh lý" : "Hủy hóa đơn"
              }
            />
          )}
        </div>
      </div>
    </>
  );
}
