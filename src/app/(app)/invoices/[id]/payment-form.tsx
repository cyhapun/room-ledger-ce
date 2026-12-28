"use client";

import { useActionState } from "react";
import {
  type FormAction,
  FormActions,
  FormError,
  SelectField,
  TextField,
} from "@/components/form";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";

export function PaymentForm({
  action,
  amount,
  refund,
  day,
  requestKey,
}: {
  action: FormAction;
  amount: number;
  /** Money goes back to the tenant. */
  refund: boolean;
  day: string;
  /** New for every payment, so that a form sent twice counts once. */
  requestKey: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="idempotencyKey" value={requestKey} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="amount"
          label={refund ? "Số tiền trả khách (đ)" : "Số tiền thu (đ)"}
          state={state}
          defaultValue={formatNumber(amount)}
          inputMode="numeric"
          required
        />
        <SelectField
          name="method"
          label="Hình thức"
          state={state}
          defaultValue="transfer"
          options={[
            { value: "transfer", label: "Chuyển khoản" },
            { value: "cash", label: "Tiền mặt" },
            { value: "other", label: "Khác" },
          ]}
        />
        <TextField
          name="paidOn"
          label={refund ? "Ngày trả" : "Ngày thu"}
          type="date"
          state={state}
          defaultValue={day}
          max={day}
          required
        />
        <TextField name="note" label="Ghi chú (nếu có)" state={state} />
      </div>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : refund ? "Ghi trả tiền" : "Ghi thu tiền"}
        </Button>
      </FormActions>
    </form>
  );
}
