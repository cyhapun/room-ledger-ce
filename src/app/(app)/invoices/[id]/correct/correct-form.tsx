"use client";

import { useActionState, useState } from "react";
import { InvoiceLines } from "@/app/(app)/invoices/lines";
import {
  type FormAction,
  FormActions,
  FormError,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { UsageCheck } from "@/components/usage-check";
import { invoiceBalance } from "@/domain/billing/calculate";
import { draftCorrection, type InvoiceToCorrect } from "@/domain/billing/draft";
import { formatMoney, formatNumber } from "@/lib/format";
import { previewInvoice, readCorrection } from "@/lib/reading-form";

export function CorrectForm({
  action,
  invoice,
  cancelHref,
}: {
  action: FormAction;
  invoice: InvoiceToCorrect & { total: number; paid: number };
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [{ draft, error }, setPreview] = useState<{
    draft?: ReturnType<typeof draftCorrection>;
    error?: string;
  }>({});
  const { reading, total, paid } = invoice;
  const rent = invoice.lines.find(({ kind }) => kind === "rent");
  const due = draft && invoiceBalance(draft.total, [paid]).due;

  return (
    <form
      action={formAction}
      onInput={(event) => {
        const fields = new FormData(event.currentTarget);
        setPreview(
          previewInvoice(() =>
            draftCorrection(invoice, readCorrection(fields)),
          ),
        );
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {reading && (
          <TextField
            name="currentIndex"
            label="Chỉ số điện mới"
            hint={`Chỉ số cũ: ${formatNumber(reading.previousIndex)}`}
            state={state}
            defaultValue={String(reading.currentIndex)}
            inputMode="numeric"
            required
          />
        )}
        {rent && (
          <TextField
            name="rent"
            label="Tiền phòng (đ)"
            hint="Chỉ đổi ở hóa đơn này, hợp đồng giữ nguyên."
            state={state}
            defaultValue={formatNumber(rent.unitPrice)}
            money
            required
          />
        )}
      </div>
      {draft?.unusual && <UsageCheck {...draft.unusual} />}
      <section
        aria-label="Hóa đơn sau khi sửa"
        className="rounded-lg bg-muted p-3 sm:p-4"
      >
        {error ? (
          <p role="status" className="text-destructive text-sm">
            {error}
          </p>
        ) : (
          <InvoiceLines
            lines={draft?.lines ?? invoice.lines}
            reading={draft?.reading ?? reading}
          />
        )}
        <dl className="grid grid-cols-2 gap-y-1 border-t pt-3 tabular-nums *:even:text-right">
          <dt>Tổng cũ</dt>
          <dd>{formatMoney(total)}</dd>
          {draft && (
            <>
              <dt className="font-bold text-lg">Tổng mới</dt>
              <dd className="font-bold text-lg">{formatMoney(draft.total)}</dd>
            </>
          )}
          {paid > 0 && (
            <>
              <dt>Khách đã đóng</dt>
              <dd>{formatMoney(paid)}</dd>
            </>
          )}
          {due !== undefined && (
            <>
              <dt>{due < 0 ? "Phải trả lại khách" : "Khách còn nợ"}</dt>
              <dd className="font-semibold text-red-700">
                {formatMoney(Math.abs(due))}
              </dd>
            </>
          )}
        </dl>
      </section>
      <p className="text-muted-foreground text-sm">
        Hóa đơn cũ chuyển sang mục Đã hủy. Các lần khách đã đóng được giữ nguyên
        ngày và số tiền.
      </p>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending || !draft}>
          {pending ? "Đang lưu…" : "Lưu hóa đơn mới"}
        </Button>
        <LinkButton href={cancelHref} variant="outline">
          Thôi
        </LinkButton>
      </FormActions>
    </form>
  );
}
