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
import { invoiceBalance } from "@/domain/billing/calculate";
import { draftCorrection, type InvoiceToCorrect } from "@/domain/billing/draft";
import { correctionSchema } from "@/domain/billing/reading";
import { BusinessRuleError } from "@/domain/errors";
import { formatMoney, formatNumber } from "@/lib/format";
import { parseWholeNumber } from "@/lib/numbers";

/** Undefined while nothing has changed or a number is half typed. */
function draftOf(invoice: InvoiceToCorrect, formData: FormData) {
  const read = (name: string) =>
    formData.has(name)
      ? parseWholeNumber(String(formData.get(name)))
      : undefined;
  const values = correctionSchema.safeParse({
    rent: read("rent"),
    currentIndex: read("currentIndex"),
  }).data;
  if (!values) {
    return undefined;
  }
  try {
    return draftCorrection(invoice, values);
  } catch (error) {
    // Saving it gives the reason.
    if (error instanceof BusinessRuleError) {
      return undefined;
    }
    throw error;
  }
}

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
  const [draft, setDraft] = useState<ReturnType<typeof draftOf>>();
  const { reading, total, paid } = invoice;
  const rent = invoice.lines.find(({ kind }) => kind === "rent");
  const due = draft && invoiceBalance(draft.total, [paid]).due;

  return (
    <form
      action={formAction}
      onInput={(event) =>
        setDraft(draftOf(invoice, new FormData(event.currentTarget)))
      }
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {reading && (
          <TextField
            name="currentIndex"
            label="Chỉ số điện mới"
            hint={`Chỉ số cũ: ${formatNumber(reading.previousIndex)}`}
            state={state}
            defaultValue={formatNumber(reading.currentIndex)}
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
      <section
        aria-label="Hóa đơn sau khi sửa"
        className="rounded-lg bg-muted p-3 sm:p-4"
      >
        <InvoiceLines
          lines={draft?.lines ?? invoice.lines}
          reading={draft?.reading ?? reading}
        />
        <dl className="grid grid-cols-2 gap-y-1 border-t pt-3 tabular-nums *:even:text-right">
          <dt>Tổng cũ</dt>
          <dd>{formatMoney(total)}</dd>
          <dt className="font-bold text-lg">Tổng mới</dt>
          <dd className="font-bold text-lg">
            {formatMoney(draft?.total ?? total)}
          </dd>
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
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu hóa đơn mới"}
        </Button>
        <LinkButton href={cancelHref} variant="outline">
          Thôi
        </LinkButton>
      </FormActions>
    </form>
  );
}
