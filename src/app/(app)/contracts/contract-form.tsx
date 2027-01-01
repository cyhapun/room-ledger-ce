"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useRef, useState } from "react";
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
import { usualEnd } from "@/domain/contracts/terms";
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
  agreedDeposit?: number | null;
  startDate: string;
  plannedEndDate: string | null;
  startMeterIndex?: number;
};

export function ContractForm({
  action,
  rooms,
  tenants,
  initial,
  isNew = false,
  suggestedTermMonths,
  billed = false,
  cancelHref,
}: {
  action: FormAction;
  rooms: RoomOption[];
  tenants: Person[];
  initial: ContractValues;
  /** Fills in the usual deposit and term. */
  isNew?: boolean;
  suggestedTermMonths?: number;
  /** Once there is an invoice, what it is based on cannot change. */
  billed?: boolean;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [roomId, setRoomId] = useState(initial.roomId);
  const [startDate, setStartDate] = useState(initial.startDate);
  const room = rooms.find(({ id }) => id === roomId);
  const isInitialRoom = roomId === initial.roomId;
  // Another room brings its own price and meter index.
  const roomState: FormState =
    (state.values?.roomId ?? initial.roomId) === roomId
      ? state
      : { ...state, values: undefined };
  // So does another start date: update the new contract’s suggested end.
  const endState: FormState =
    (state.values?.startDate ?? initial.startDate) === startDate
      ? state
      : { ...state, values: undefined };
  const suggestedEnd =
    isNew && startDate
      ? usualEnd(startDate, 1, suggestedTermMonths)
      : initial.plannedEndDate;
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
      <TenantPicker tenants={tenants} initial={initial.tenants} state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          key={`rent-${roomId}`}
          name="rent"
          label="Tiền thuê mỗi tháng (đ)"
          hint={billed ? "Giá mới áp dụng từ hóa đơn lập sau này." : undefined}
          state={roomState}
          defaultValue={rent?.toString() && formatNumber(rent)}
          money
          required
        />
        <TextField
          name="agreedDeposit"
          label="Tiền cọc thỏa thuận (đ)"
          state={state}
          defaultValue={formatNumber(
            initial.agreedDeposit ?? initial.deposit ?? 0,
          )}
          money
          required
        />
        <TextField
          name="deposit"
          label="Tổng tiền cọc đã nhận (đ)"
          hint="Nhập 0 nếu chưa thu. Khi nhận thêm, cập nhật tổng đã thu, không nhập riêng lần mới nhất."
          state={state}
          defaultValue={
            initial.deposit == null ? "" : formatNumber(initial.deposit)
          }
          money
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
            onChange={(event) => setStartDate(event.target.value)}
            required
          />
        )}
        <TextField
          key={isNew ? `end-${startDate}` : undefined}
          name="plannedEndDate"
          label="Ngày kết thúc dự kiến"
          hint={
            isNew
              ? "Có thể sửa ngày gợi ý. Để trống nếu chưa hẹn trước."
              : "Để trống nếu chưa hẹn trước."
          }
          type="date"
          state={endState}
          defaultValue={suggestedEnd ?? ""}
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
        {!billed && (
          <SelectField
            key={`reason-${roomId}`}
            name="handoverReason"
            label="Lý do nếu chỉ số bàn giao khác kỳ trước"
            hint="Chỉ chọn khi đã đối chiếu công tơ."
            state={roomState}
            options={[
              { value: "", label: "Không chênh lệch hoặc chưa có chỉ số" },
              ...[
                "Điện phòng trống",
                "Thay công tơ",
                "Đã đối chiếu lại chỉ số",
              ].map((value) => ({ value, label: value })),
            ]}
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
  state,
}: {
  tenants: Person[];
  initial: Person[];
  state: FormState;
}) {
  const error = state.fieldErrors?.tenantIds;
  const nextRow = useRef(1);
  const [newRows, setNewRows] = useState<number[]>([]);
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
      {newRows.map((row) => (
        <div
          key={row}
          className="grid gap-3 rounded-lg border border-blue-200 bg-secondary p-3 sm:grid-cols-2"
        >
          <div className="flex items-end gap-2 *:first:flex-1 sm:col-span-2">
            <TextField
              name={`newTenants.${row}.fullName`}
              label="Họ và tên khách mới"
              state={state}
              autoFocus
              required
            />
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setNewRows(newRows.filter((other) => other !== row))
              }
            >
              Bỏ
            </Button>
          </div>
          <TextField
            name={`newTenants.${row}.phone`}
            label="Số điện thoại (nếu có)"
            state={state}
            inputMode="tel"
          />
          <TextField
            name={`newTenants.${row}.nationalId`}
            label="Số CCCD (nếu có)"
            state={state}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          // A removed row can still have submitted values in the last error.
          setNewRows([...newRows, nextRow.current++]);
        }}
      >
        <UserPlus aria-hidden /> Khách mới
      </Button>
    </fieldset>
  );
}
