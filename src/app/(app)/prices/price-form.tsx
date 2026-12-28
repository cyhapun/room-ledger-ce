"use client";

import { useActionState } from "react";
import {
  FormActions,
  FormError,
  SelectField,
  TextField,
} from "@/components/form";
import { Button } from "@/components/ui/button";
import { savePrice } from "./actions";

type Option = { value: string; label: string };

export function PriceForm({
  rooms,
  periods,
  currentPeriod,
}: {
  rooms: Option[];
  periods: Option[];
  currentPeriod: string;
}) {
  const [state, formAction, pending] = useActionState(savePrice, {});
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="roomId"
          label="Áp dụng cho"
          state={state}
          defaultValue=""
          options={[{ value: "", label: "Tất cả phòng" }, ...rooms]}
        />
        <SelectField
          name="period"
          label="Từ tháng sử dụng"
          hint="Tiền điện nước tháng này được thu trong hóa đơn tháng sau."
          state={state}
          defaultValue={currentPeriod}
          options={periods}
        />
        <TextField
          name="electricityPrice"
          label="Giá điện (đ/kWh)"
          state={state}
          inputMode="numeric"
          required
        />
        <TextField
          name="waterFee"
          label="Tiền nước mỗi phòng một tháng (đ)"
          state={state}
          inputMode="numeric"
          required
        />
      </div>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Thêm giá"}
        </Button>
      </FormActions>
    </form>
  );
}
