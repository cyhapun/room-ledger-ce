"use client";

import { useActionState } from "react";
import {
  type FormAction,
  FormActions,
  FormError,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";

export function RoomForm({
  action,
  room,
  cancelHref = "/rooms",
}: {
  action: FormAction;
  room?: { number: string; listPrice: number };
  cancelHref?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <TextField
        name="number"
        label="Số phòng"
        state={state}
        defaultValue={room?.number}
        required
      />
      <TextField
        name="listPrice"
        label="Giá thuê mỗi tháng (đ)"
        hint={
          room
            ? "Chỉ áp dụng cho hợp đồng mới. Khách đang thuê giữ giá trong hợp đồng của họ."
            : "Ví dụ: 2.000.000"
        }
        state={state}
        defaultValue={room && formatNumber(room.listPrice)}
        money
        required
      />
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
