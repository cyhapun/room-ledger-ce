"use client";

import { useActionState, useState } from "react";
import {
  type FormAction,
  FormActions,
  FormError,
  LABEL,
  SelectField,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { formatNumber } from "@/lib/format";
import type { FormState } from "@/lib/forms";

type RoomOption = {
  id: string;
  label: string;
  listPrice: number;
  meterIndex: number | null;
};
type Person = { id: string; fullName: string };

export type ContractValues = {
  roomId: string;
  tenants: Person[];
  rent?: number;
  deposit?: number;
  startDate: string;
  plannedEndDate: string | null;
  startMeterIndex?: number;
};

export function ContractForm({
  action,
  rooms,
  tenants,
  initial,
  billed = false,
  cancelHref,
}: {
  action: FormAction;
  rooms: RoomOption[];
  tenants: Person[];
  initial: ContractValues;
  /** Once there is an invoice, what it is based on cannot change. */
  billed?: boolean;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [roomId, setRoomId] = useState(initial.roomId);
  const room = rooms.find(({ id }) => id === roomId);
  const isInitialRoom = roomId === initial.roomId;
  // Another room brings its own price and meter index.
  const roomState: FormState =
    (state.values?.roomId ?? initial.roomId) === roomId
      ? state
      : { ...state, values: undefined };
  const rent = (isInitialRoom ? initial.rent : undefined) ?? room?.listPrice;
  const meterIndex =
    (isInitialRoom ? initial.startMeterIndex : undefined) ?? room?.meterIndex;

  return (
    <form action={formAction} className="space-y-4">
      {!billed && (
        <SelectField
          name="roomId"
          label="Phòng"
          state={state}
          defaultValue={initial.roomId}
          onChange={setRoomId}
          options={[
            { value: "", label: "Chọn phòng" },
            ...rooms.map(({ id, label }) => ({ value: id, label })),
          ]}
        />
      )}
      <TenantPicker
        tenants={tenants}
        initial={initial.tenants}
        error={state.fieldErrors?.tenantIds}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          key={`rent-${roomId}`}
          name="rent"
          label="Tiền thuê mỗi tháng (đ)"
          hint={billed ? "Giá mới áp dụng từ hóa đơn lập sau này." : undefined}
          state={roomState}
          defaultValue={rent?.toString() && formatNumber(rent)}
          inputMode="numeric"
          required
        />
        <TextField
          name="deposit"
          label="Tiền cọc (đ)"
          state={state}
          defaultValue={formatNumber(initial.deposit ?? 0)}
          inputMode="numeric"
          required
        />
        {!billed && (
          <TextField
            name="startDate"
            label="Ngày bắt đầu"
            hint="Tiền phòng tới hạn vào ngày này mỗi tháng."
            type="date"
            state={state}
            defaultValue={initial.startDate}
            required
          />
        )}
        <TextField
          name="plannedEndDate"
          label="Ngày kết thúc dự kiến"
          hint="Để trống nếu chưa hẹn trước."
          type="date"
          state={state}
          defaultValue={initial.plannedEndDate ?? ""}
        />
        {!billed && (
          <TextField
            key={`index-${roomId}`}
            name="startMeterIndex"
            label="Chỉ số điện lúc vào ở"
            state={roomState}
            defaultValue={meterIndex?.toString()}
            inputMode="numeric"
            required
          />
        )}
      </div>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu"}
        </Button>
        <LinkButton href={cancelHref} variant="outline">
          Hủy
        </LinkButton>
      </FormActions>
    </form>
  );
}

function TenantPicker({
  tenants,
  initial,
  error,
}: {
  tenants: Person[];
  initial: Person[];
  error?: string;
}) {
  const [chosen, setChosen] = useState(initial);
  const others = tenants.filter(
    (tenant) => !chosen.some(({ id }) => id === tenant.id),
  );
  return (
    <fieldset className="space-y-1.5">
      <legend className={LABEL}>Khách thuê</legend>
      <ul className="space-y-2 empty:hidden">
        {chosen.map((tenant, position) => (
          <li
            key={tenant.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
          >
            <input type="hidden" name="tenantIds" value={tenant.id} />
            <span>
              {tenant.fullName}
              {position === 0 && (
                <span className="block text-muted-foreground text-sm">
                  Đứng tên trên hóa đơn
                </span>
              )}
            </span>
            <span className="flex gap-2">
              {position > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setChosen([
                      tenant,
                      ...chosen.filter(({ id }) => id !== tenant.id),
                    ])
                  }
                >
                  Cho đứng tên
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Bỏ ${tenant.fullName}`}
                onClick={() =>
                  setChosen(chosen.filter(({ id }) => id !== tenant.id))
                }
              >
                Bỏ
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <NativeSelect
        aria-label="Thêm khách vào hợp đồng"
        aria-invalid={error ? true : undefined}
        className="w-full"
        value=""
        onChange={(event) => {
          const added = others.find(({ id }) => id === event.target.value);
          if (added) {
            setChosen([...chosen, added]);
          }
        }}
      >
        <NativeSelectOption value="">
          {chosen.length === 0 ? "Chọn khách thuê" : "Thêm người ở cùng"}
        </NativeSelectOption>
        {others.map(({ id, fullName }) => (
          <NativeSelectOption key={id} value={id}>
            {fullName}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </fieldset>
  );
}
