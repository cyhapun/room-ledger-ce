"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { InvoiceLines } from "@/app/(app)/invoices/lines";
import { RefundReminder } from "@/app/(app)/invoices/refund-reminder";
import { FormActions, FormError, LABEL, TextField } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { formatPeriod } from "@/domain/billing/period";
import type { UtilityBasis } from "@/domain/billing/settlement-utilities";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SettleState } from "./actions";
import { UtilityFields } from "./utility-fields";

export function SettleForm({
  action,
  contractId,
  deposit,
  basis,
  day,
  maxCharges,
}: {
  action: (state: SettleState, formData: FormData) => Promise<SettleState>;
  contractId: string;
  deposit: number;
  basis: UtilityBasis;
  day: string;
  maxCharges: number;
}) {
  const [state, formAction, pending] = useActionState<SettleState, FormData>(
    action,
    {},
  );
  const [endedOn, setEndedOn] = useState(day);
  const [charges, setCharges] = useState<
    { row: number; addedAfter: SettleState }[]
  >([]);
  function addCharge() {
    // Reuse a vacant slot without restoring a removed charge from the last preview.
    let row = 0;
    while (charges.some((charge) => charge.row === row)) row++;
    setCharges(
      [...charges, { row, addedAfter: state }].sort((a, b) => a.row - b.row),
    );
    setChangedState(state);
  }
  // Typing after a preview makes it out of date.
  const [changedState, setChangedState] = useState<SettleState>();
  const preview = state === changedState ? undefined : state.preview;

  return (
    <form
      action={formAction}
      onChange={() => setChangedState(state)}
      className="space-y-4"
    >
      <p className="flex justify-between gap-4 rounded-[10px] bg-secondary px-3.5 py-2.5">
        Tiền cọc lúc đầu <strong>{formatMoney(deposit)}</strong>
      </p>
      <TextField
        name="endedOn"
        label="Ngày trả phòng"
        type="date"
        state={state}
        defaultValue={day}
        onChange={(event) => setEndedOn(event.target.value)}
        required
      />
      <UtilityFields endedOn={endedOn} basis={basis} state={state} />
      <TextField
        name="extraRefund"
        label="Tiền hoàn thêm cho khách (đ)"
        hint="Ngoài tiền cọc, ví dụ tiền phòng những ngày không ở."
        state={state}
        defaultValue="0"
        money
        required
      />
      <fieldset className="space-y-3">
        <legend className={cn(LABEL, "mb-2")}>Khoản khác khách phải trả</legend>
        {charges.map(({ row, addedAfter }) => (
          <div
            key={row}
            className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"
          >
            <TextField
              name={`chargeDescription-${row}`}
              label="Nội dung"
              state={addedAfter === state ? {} : state}
            />
            <TextField
              name={`chargeAmount-${row}`}
              label="Số tiền (đ)"
              state={addedAfter === state ? {} : state}
              money
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-end sm:col-span-2"
              disabled={pending}
              onClick={() => {
                setCharges(charges.filter((charge) => charge.row !== row));
                setChangedState(state);
              }}
            >
              Bỏ khoản {row + 1}
            </Button>
          </div>
        ))}
        {charges.length < maxCharges && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={addCharge}
          >
            Thêm khoản
          </Button>
        )}
      </fieldset>
      <TextField name="note" label="Ghi chú" state={state} />

      {preview && <Preview preview={preview} contractId={contractId} />}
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
            Xác nhận thanh lý
          </Button>
        )}
        <LinkButton href={`/contracts/${contractId}`} variant="outline">
          Hủy
        </LinkButton>
      </FormActions>
    </form>
  );
}

function Preview({
  preview,
  contractId,
}: {
  preview: NonNullable<SettleState["preview"]>;
  contractId: string;
}) {
  const { deposit, extraRefund, owed, refund, unbilledRentPeriods } = preview;
  return (
    <section aria-label="Xem trước" className="space-y-3">
      {preview.endsEarly && preview.plannedEndDate && (
        <Warning>
          Khách trả phòng trước hạn đã hẹn ({formatDate(preview.plannedEndDate)}
          ).
        </Warning>
      )}
      {unbilledRentPeriods.length > 0 && (
        <Warning>
          Chưa lập hóa đơn tiền phòng tháng{" "}
          {unbilledRentPeriods.map(formatPeriod).join(", ")}. Khoản này chưa
          được tính ở đây.{" "}
          <Link
            href={`/contracts/${contractId}/bill?period=${unbilledRentPeriods[0]}`}
            className="underline"
          >
            Lập hóa đơn trước
          </Link>
        </Warning>
      )}
      {preview.missingElectricity.length > 0 && (
        <Warning>
          Chưa tính tiền điện tháng{" "}
          {preview.missingElectricity.map(formatPeriod).join(", ")} do thiếu hóa
          đơn giữa kỳ. Chỉ tiếp tục nếu đã kiểm tra khoản này.
        </Warning>
      )}
      <RefundReminder refunds={preview.otherRefunds} />
      {preview.invoicesToReview > 0 && (
        <Warning>
          Có {preview.invoicesToReview} hóa đơn cũ cần kiểm tra và chưa được
          tính ở đây.
        </Warning>
      )}
      <div className="rounded-lg bg-muted p-3 sm:p-4">
        <h2 className="font-semibold">Khách phải trả</h2>
        <InvoiceLines
          lines={preview.lines.filter(
            ({ kind }) => kind !== "deposit" && kind !== "refund",
          )}
          reading={preview.reading}
        />
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t pt-3 tabular-nums">
          <dt>Tiền cọc</dt>
          <dd className="text-right">{formatMoney(deposit)}</dd>
          <dt>Cộng tiền hoàn thêm</dt>
          <dd className="text-right">{formatMoney(extraRefund)}</dd>
          <dt>Trừ khách phải trả</dt>
          <dd className="text-right">{formatMoney(owed)}</dd>
          <dt className="font-bold text-base sm:text-lg">
            {refund < 0 ? "Khách trả thêm" : "Trả lại khách"}
          </dt>
          <dd className="text-right font-bold text-base sm:text-lg">
            {formatMoney(Math.abs(refund))}
          </dd>
        </dl>
      </div>
    </section>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg bg-amber-100 px-3 py-2 text-amber-950 text-sm">
      {children}
    </p>
  );
}
