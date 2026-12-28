"use client";

import { useActionState } from "react";
import {
  type FormAction,
  FormError,
  NewPasswordField,
  SelectField,
  TextField,
} from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/auth/permissions";

const ROLES: { value: Role; label: string }[] = [
  { value: "user", label: "Chỉ xem" },
  { value: "manager", label: "Quản lý: xem và ghi dữ liệu" },
  { value: "admin", label: "Quản trị: thêm quyền quản lý tài khoản" },
];

export function AccountForm({
  action,
  account,
  passwordHint,
}: {
  action: FormAction;
  account?: { username: string; role: Role };
  /** Asks for a password when given. */
  passwordHint?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <TextField
        name="username"
        label="Tên đăng nhập"
        state={state}
        defaultValue={account?.username}
        required
      />
      {passwordHint && (
        <NewPasswordField
          name="password"
          label="Mật khẩu"
          hint={passwordHint}
          state={state}
        />
      )}
      <SelectField
        name="role"
        label="Quyền"
        state={state}
        defaultValue={account?.role ?? "user"}
        options={ROLES}
      />
      <FormError state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu"}
        </Button>
        <LinkButton href="/accounts" variant="outline">
          Hủy
        </LinkButton>
      </div>
    </form>
  );
}

export function PasswordForm({
  action,
  hint,
}: {
  action: FormAction;
  hint: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <NewPasswordField
        name="password"
        label="Mật khẩu mới"
        hint={hint}
        state={state}
      />
      <FormError state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Đặt mật khẩu"}
      </Button>
    </form>
  );
}
