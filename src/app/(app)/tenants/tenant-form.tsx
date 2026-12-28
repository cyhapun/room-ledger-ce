"use client";

import { useActionState } from "react";
import {
  type FormAction,
  FormActions,
  FormError,
  SelectField,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";

const GENDERS = ["Nam", "Nữ"];

export function TenantForm({
  action,
  tenant,
}: {
  action: FormAction;
  tenant?: {
    fullName: string;
    gender: string | null;
    birthYear: number | null;
    nationalId: string | null;
    phone: string | null;
  };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const genders =
    tenant?.gender && !GENDERS.includes(tenant.gender)
      ? [...GENDERS, tenant.gender]
      : GENDERS;
  const keepHint = (masked?: string | null) =>
    masked ? `Đang lưu ${masked}. Để trống nếu không đổi.` : undefined;
  return (
    <form action={formAction} className="space-y-4">
      <TextField
        name="fullName"
        label="Họ và tên"
        state={state}
        defaultValue={tenant?.fullName}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="nationalId"
          label="Số CCCD"
          hint={keepHint(tenant?.nationalId) ?? "Có thể bổ sung sau."}
          state={state}
        />
        <TextField
          name="phone"
          label="Số điện thoại"
          hint={keepHint(tenant?.phone)}
          state={state}
          inputMode="tel"
        />
        <SelectField
          name="gender"
          label="Giới tính"
          state={state}
          defaultValue={tenant?.gender ?? ""}
          options={[
            { value: "", label: "Chưa ghi" },
            ...genders.map((value) => ({ value, label: value })),
          ]}
        />
        <TextField
          name="birthYear"
          label="Năm sinh"
          state={state}
          defaultValue={tenant?.birthYear?.toString()}
          inputMode="numeric"
        />
      </div>
      <FormError state={state} />
      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu"}
        </Button>
        <LinkButton href="/tenants" variant="outline">
          Hủy
        </LinkButton>
      </FormActions>
    </form>
  );
}
