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
import { MeterFields } from "@/components/meter-fields";
import { Button } from "@/components/ui/button";
import { UsageCheck } from "@/components/usage-check";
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
  recordedIndex,
}: {
  action: FormAction;
  month: MonthToBill;
  cancelHref: string;
  recordedIndex?: number;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const { period, utilities } = month;
  const [{ draft, error }, setPreview] = useState<{
    draft?: MonthlyDraft;
    error?: string;
  }>(() =>
    utilities && recordedIndex === undefined
      ? {}
      : previewInvoice(() =>
          draftMonthlyInvoice(
            month,
            recordedIndex === undefined
              ? undefined
              : { currentIndex: recordedIndex },
          ),
        ),
  );

  return (
    <form
      action={formAction}
      onChange={(event) => {
        if (!utilities || event.target.getAttribute("name") === "note") return;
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
          ? `tiền phòng và nước tháng này, điện tháng ${formatPeriod(utilities.usedIn)}.`
          : "tháng đầu gồm tiền phòng và nước."}
      </p>
      {utilities && recordedIndex !== undefined && (
        <p>
          Chỉ số kỳ này đã ghi {formatNumber(recordedIndex)} kWh.
          <input type="hidden" name="currentIndex" value={recordedIndex} />
        </p>
      )}
      {utilities && recordedIndex === undefined && (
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
      <TextField name="note" label="Ghi chú" state={state} />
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
