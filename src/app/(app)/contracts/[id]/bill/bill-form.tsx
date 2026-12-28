"use client";

import { useActionState, useState } from "react";
import { InvoiceLines } from "@/app/(app)/invoices/lines";
import { FormActions, FormError } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { MeterFields } from "@/components/meter-fields";
import { Button } from "@/components/ui/button";
import { formatPeriod } from "@/domain/billing/period";
import { formatMoney } from "@/lib/format";
import type { BillState } from "./actions";

export function BillForm({
  action,
  period,
  month,
  cancelHref,
}: {
  action: (state: BillState, formData: FormData) => Promise<BillState>;
  period: string;
  month: { usedIn: string | null; previousIndex: number };
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<BillState, FormData>(
    action,
    {},
  );
  // Typing after a preview makes it out of date.
  const [changedState, setChangedState] = useState<BillState>();
  const preview = state === changedState ? undefined : state.preview;

  return (
    <form
      action={formAction}
      onInput={() => setChangedState(state)}
      className="space-y-4"
    >
      <p>
        Hóa đơn tháng {formatPeriod(period)}:{" "}
        {month.usedIn
          ? `tiền phòng tháng này và điện nước tháng ${formatPeriod(month.usedIn)}.`
          : "tháng đầu chỉ có tiền phòng."}
      </p>
      {month.usedIn && (
        <MeterFields previousIndex={month.previousIndex} state={state} />
      )}
      {preview && (
        <section
          aria-label="Xem trước"
          className="rounded-lg bg-muted p-3 sm:p-4"
        >
          <InvoiceLines lines={preview.lines} reading={preview.reading} />
          <p className="flex justify-between gap-4 border-t pt-3 font-bold text-lg">
            Tổng cộng <span>{formatMoney(preview.total)}</span>
          </p>
        </section>
      )}
      <FormError state={state} />
      <FormActions>
        {/* First in the form, so that the Enter key only asks for a preview. */}
        <Button
          type="submit"
          name="intent"
          value="preview"
          variant={preview ? "outline" : "default"}
          disabled={pending}
        >
          Xem trước
        </Button>
        {preview && (
          <Button type="submit" name="intent" value="save" disabled={pending}>
            Lập hóa đơn
          </Button>
        )}
        <LinkButton href={cancelHref} variant="outline">
          Hủy
        </LinkButton>
      </FormActions>
    </form>
  );
}
