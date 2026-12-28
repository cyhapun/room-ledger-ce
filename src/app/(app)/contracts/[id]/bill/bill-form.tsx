"use client";

import { TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { InvoiceLines } from "@/app/(app)/invoices/lines";
import { type FormAction, FormActions, FormError } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { MeterFields } from "@/components/meter-fields";
import { Button } from "@/components/ui/button";
import {
  draftMonthlyInvoice,
  type MonthlyDraft,
  type MonthToBill,
} from "@/domain/billing/draft";
import { formatPeriod } from "@/domain/billing/period";
import { formatMoney, formatNumber } from "@/lib/format";
import { previewInvoice, readReading } from "@/lib/reading-form";

export function BillForm({
  action,
  month,
  cancelHref,
}: {
  action: FormAction;
  month: MonthToBill;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const { period, utilities } = month;
  const [{ draft, error }, setPreview] = useState<{
    draft?: MonthlyDraft;
    error?: string;
  }>(() => (utilities ? {} : previewInvoice(() => draftMonthlyInvoice(month))));

  return (
    <form
      action={formAction}
      onChange={(event) => {
        const fields = new FormData(event.currentTarget);
        setPreview(
          previewInvoice(() => draftMonthlyInvoice(month, readReading(fields))),
        );
      }}
      className="space-y-4"
    >
      <p>
        Hóa đơn tháng {formatPeriod(period)}:{" "}
        {utilities
          ? `tiền phòng tháng này và điện nước tháng ${formatPeriod(utilities.usedIn)}.`
          : "tháng đầu chỉ có tiền phòng."}
      </p>
      {utilities && (
        <MeterFields
          previousIndex={utilities.previousIndex}
          state={state}
          autoFocus
        />
      )}
      {draft?.unusual && <UsageCheck {...draft.unusual} />}
      <section
        aria-label="Hóa đơn sẽ lập"
        className="rounded-lg bg-muted p-3 sm:p-4"
      >
        {draft ? (
          <>
            <InvoiceLines lines={draft.lines} reading={draft.reading} />
            <p className="flex justify-between gap-4 border-t pt-3 font-bold text-lg">
              Tổng cộng <span>{formatMoney(draft.total)}</span>
            </p>
          </>
        ) : (
          <p
            role="status"
            className={
              error
                ? "text-destructive text-sm"
                : "text-muted-foreground text-sm"
            }
          >
            {error ?? "Nhập chỉ số điện mới để xem tổng tiền."}
          </p>
        )}
      </section>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending || !draft}>
          {pending ? "Đang lưu…" : "Lập hóa đơn"}
        </Button>
        <LinkButton href={cancelHref} variant="outline">
          Hủy
        </LinkButton>
      </FormActions>
    </form>
  );
}

/** The form cannot be sent before the box is ticked. */
function UsageCheck({ usage, usual }: { usage: number; usual: number }) {
  return (
    <div
      role="alert"
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-100 p-3 text-amber-950 text-sm"
    >
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4.5 shrink-0" aria-hidden />
        <span>
          Dùng <strong>{formatNumber(usage)} kWh</strong>, cao hơn nhiều so với
          bình thường (khoảng {formatNumber(usual)} kWh).
        </span>
      </p>
      <label className="flex min-h-10 w-fit items-center gap-2.5 font-semibold">
        <input
          // Another index has to be checked again.
          key={usage}
          name="confirmedUsage"
          value={usage}
          type="checkbox"
          required
          className="size-5 accent-primary"
        />
        Tôi đã xem lại số trên công tơ
      </label>
    </div>
  );
}
