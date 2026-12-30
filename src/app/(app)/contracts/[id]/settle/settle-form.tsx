"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { InvoiceLines } from "@/app/(app)/invoices/lines";
import { RefundReminder } from "@/app/(app)/invoices/refund-reminder";
import { FormActions, FormError, LABEL, TextField } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { rentLabels } from "@/domain/billing/agreement";
import { formatPeriod, lastRentPeriod } from "@/domain/billing/period";
import {
  type UtilityBasis,
  utilityPeriods,
} from "@/domain/billing/settlement-utilities";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SettleState } from "./actions";
import { UtilityFields } from "./utility-fields";

export function SettleForm({
  action,
  contractId,
  basis,
  day,
  maxCharges,
}: {
  action: (state: SettleState, formData: FormData) => Promise<SettleState>;
  contractId: string;
  basis: UtilityBasis;
  day: string;
  maxCharges: number;
}) {
  const [state, formAction, pending] = useActionState<SettleState, FormData>(
    action,
    {},
  );
  // The selected date controls which prepaid periods can be refunded.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [endedOn, setEndedOn] = useState(day);
  const { unbilledRentPeriods: gaps } = utilityPeriods(
    basis,
    /^\d{4}-\d{2}-\d{2}$/.test(endedOn) ? endedOn : basis.startDate,
  );
  const cycle = lastRentPeriod(
    basis.startDate,
    /^\d{4}-\d{2}-\d{2}$/.test(endedOn) ? endedOn : basis.startDate,
  );
  const paid = basis.collected?.find((bill) => bill.period === cycle);
  const cycleState = state.values?.endedOn === endedOn ? state : {};
  const [waive, setWaive] = useState(false);
  // Typing after a preview makes it out of date.
  const [changedState, setChangedState] = useState<SettleState>();
  const preview = state === changedState ? undefined : state.preview;

  return (
    <form
      action={formAction}
      inert={!ready}
      aria-busy={!ready || pending}
      onChange={(event) => {
        if (event.target.getAttribute("name") !== "reviewed")
          setChangedState(state);
      }}
      className="space-y-4"
    >
      <p className="flex justify-between gap-4 rounded-[10px] bg-secondary px-3.5 py-2.5">
        Cọc thực nhận <strong>{formatMoney(basis.deposit)}</strong>
      </p>
      {Boolean(basis.uncollectedDeposit) && (
        <Warning>
          Cọc chưa thu {formatMoney(basis.uncollectedDeposit ?? 0)}. Chỉ phần đã
          nhận được tính khi thanh lý.
        </Warning>
      )}
      <TextField
        name="endedOn"
        label="Ngày trả phòng"
        type="date"
        state={state}
        defaultValue={day}
        onChange={(event) => {
          setEndedOn(event.target.value);
        }}
        required
      />
      <UtilityFields endedOn={endedOn} basis={basis} state={state} />
      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className={LABEL}>Thỏa thuận trả phòng</legend>
        {gaps.length > 0 && (
          <p className="text-sm">
            Chưa lập hóa đơn tiền phòng tháng{" "}
            {gaps.map(formatPeriod).join(", ")}. Chỉ nhập tổng tiền còn phải thu
            cho các kỳ này.
          </p>
        )}
        {basis.deposit > 0 ? (
          <TextField
            state={state}
            name="depositRefund"
            defaultValue={formatNumber(basis.deposit)}
            label="Tiền cọc hoàn lại (đ)"
            hint="Nhập trước khi trừ điện và nợ. Nhập 0 nếu giữ hết cọc."
            money
            required
          />
        ) : (
          <input type="hidden" name="depositRefund" value="0" />
        )}
        {gaps.length > 0 && (
          <input type="hidden" name="missingRent" value="yes" />
        )}
        {gaps.length > 0 || paid?.rent ? (
          <TextField
            key={`rent${endedOn}`}
            name="rentAmount"
            label={
              gaps.length
                ? "Tiền phòng thu thêm (đ)"
                : "Tiền phòng hoàn lại (đ)"
            }
            hint={
              gaps.length
                ? "Nhập 0 nếu miễn toàn bộ."
                : `Tối đa ${formatMoney(Math.min(paid?.paid ?? 0, paid?.rent ?? 0))}.`
            }
            state={cycleState}
            defaultValue="0"
            money
            required
          />
        ) : (
          <input type="hidden" name="rentAmount" value="0" />
        )}
        {paid && paid.water > 0 && (
          <TextField
            key={`water${endedOn}`}
            name="waterRefund"
            label="Tiền nước hoàn lại (đ)"
            hint={`Tối đa ${formatMoney(Math.min(paid.paid, paid.water))}. Tổng hoàn phòng và nước tối đa ${formatMoney(paid.paid)}.`}
            state={cycleState}
            defaultValue="0"
            money
            required
          />
        )}
        {!!basis.debt && (
          <TextField
            name="debtWaiver"
            label="Số tiền miễn nợ (đ)"
            hint={`Khách còn thiếu ${formatMoney(basis.debt)} trên hóa đơn cũ. Nhập 0 để thu đủ.`}
            state={state}
            defaultValue="0"
            money
            required
          />
        )}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="waiveElectricity"
            key={String(waive)}
            defaultChecked={waive}
            onChange={(e) => setWaive(e.target.checked)}
            className="size-5 accent-primary"
          />
          Miễn tiền điện cuối kỳ, vẫn lưu chỉ số
        </label>
      </fieldset>
      <TextField
        name="extraRefund"
        label="Hỗ trợ thêm cho khách (đ)"
        hint="Bạn tự quyết định số tiền, kể cả khi giữ cọc. Không nhập lại tiền phòng hoặc nước đã hoàn ở trên."
        state={state}
        defaultValue="0"
        money
        required
      />
      {(["charge", "allowance"] as const).map((prefix) => (
        <AdjustmentFields
          key={prefix}
          prefix={prefix}
          state={state}
          pending={pending}
          maxCharges={maxCharges}
          invalidate={() => setChangedState(state)}
        />
      ))}
      <TextField name="note" label="Ghi chú" state={state} />

      {preview && <Preview preview={preview} contractId={contractId} />}
      {preview && (
        <label className="flex min-h-11 items-start gap-2 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            name="reviewed"
            required
          />
          Tôi đã kiểm tra tiền phòng, cọc, điện nước, công nợ và số tiền cuối
          cùng.
        </label>
      )}
      <FormError state={state} />
      <FormActions>
        {/* First in the form, so that the Enter key only asks for a preview. */}
        <Button
          type="submit"
          name="intent"
          value="preview"
          formNoValidate={Boolean(preview)}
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
  const { deposit, owed, refund, unbilledRentPeriods } = preview;
  return (
    <section aria-label="Xem trước" className="space-y-3">
      <p className="text-sm">
        Từ {formatDate(preview.cycleStart)} đến {formatDate(preview.endedOn)} ·{" "}
        {preview.stayDays} ngày tính cả ngày trả. Số ngày chỉ để tham khảo.
      </p>
      {preview.agreement && (
        <p className="text-sm">
          {rentLabels[preview.agreement.rent]}
          {preview.agreement.rentAmount > 0 && (
            <strong> · {formatMoney(preview.agreement.rentAmount)}</strong>
          )}
        </p>
      )}
      {preview.note && <p className="break-words text-sm">{preview.note}</p>}
      {preview.unusual && (
        <Warning>
          Điện cuối kỳ cao bất thường ({preview.unusual.usage} kWh, mức tham
          khảo {preview.unusual.usual} kWh). Kiểm tra lại chỉ số trước khi xác
          nhận.
        </Warning>
      )}
      {preview.omittedWater.length > 0 && (
        <Warning>
          Miễn tiền nước tháng{" "}
          {preview.omittedWater.map(formatPeriod).join(", ")}.
        </Warning>
      )}
      {preview.endsEarly && preview.plannedEndDate && (
        <Warning>
          Khách trả phòng trước hạn đã hẹn ({formatDate(preview.plannedEndDate)}
          ).
        </Warning>
      )}
      {unbilledRentPeriods.length > 0 && (
        <Warning>
          Chưa lập hóa đơn tiền phòng tháng{" "}
          {unbilledRentPeriods.map(formatPeriod).join(", ")}. Kiểm tra thỏa
          thuận trước khi tiếp tục.{" "}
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
          {preview.lines
            .filter((line) => line.kind === "refund")
            .map((line, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Fixed preview can contain duplicate labels.
              <div className="contents" key={index}>
                <dt>{line.description}</dt>
                <dd className="text-right">{formatMoney(-line.amount)}</dd>
              </div>
            ))}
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

function AdjustmentFields({
  prefix,
  state,
  pending,
  maxCharges,
  invalidate,
}: {
  prefix: "charge" | "allowance";
  state: SettleState;
  pending: boolean;
  maxCharges: number;
  invalidate: () => void;
}) {
  const owner = prefix === "allowance";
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
    invalidate();
  }
  return (
    <fieldset className="space-y-3">
      <legend className={cn(LABEL, "mb-2")}>
        {owner ? "Khoản khác chủ trọ trả khách" : "Khoản khác khách phải trả"}
      </legend>
      {charges.map(({ row, addedAfter }) => (
        <div
          key={row}
          className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"
        >
          <TextField
            name={`${prefix}Description-${row}`}
            label="Nội dung"
            state={addedAfter === state ? {} : state}
          />
          <TextField
            name={`${prefix}Amount-${row}`}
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
              invalidate();
            }}
          >
            {owner ? "Bỏ khoản trả khách" : "Bỏ khoản"} {row + 1}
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
          {owner ? "Thêm khoản trả khách" : "Thêm khoản"}
        </Button>
      )}
    </fieldset>
  );
}
