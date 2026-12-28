"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  accountSchema,
  createAccount,
  lockAccount,
  PASSWORD_MIN,
  setPassword,
  updateAccount,
} from "@/domain/accounts/service";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, requiredText, submitForm } from "@/lib/forms";
import { finish } from "@/lib/notice";

const accountForm = z.object({
  username: requiredText(100),
  role: accountSchema.shape.role,
});
const passwordForm = z.object({
  password: z
    .string()
    .min(PASSWORD_MIN, `Cần ít nhất ${PASSWORD_MIN} ký tự`)
    .max(128, "Tối đa 128 ký tự"),
});

async function administrator() {
  const user = await requirePermission("accounts:manage");
  return { id: user.id, source: "ui" as const };
}

export async function addAccount(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const actor = await administrator();
    const values = accountForm
      .extend(passwordForm.shape)
      .parse(Object.fromEntries(formData));
    await createAccount(getDatabase(), actor, values);
    return finish("/accounts", "Đã thêm tài khoản");
  });
}

export async function changeAccount(
  id: string,
  version: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const actor = await administrator();
    const values = accountForm.parse(Object.fromEntries(formData));
    await updateAccount(getDatabase(), actor, id, values, version);
    return finish("/accounts", "Đã lưu tài khoản");
  });
}

export async function changePassword(
  id: string,
  version: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const actor = await administrator();
    const { password } = passwordForm.parse(Object.fromEntries(formData));
    await setPassword(getDatabase(), actor, id, password, version);
    return finish("/accounts", "Đã đổi mật khẩu");
  });
}

export async function lock(
  id: string,
  version: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const actor = await administrator();
    await lockAccount(getDatabase(), actor, id, version);
    return finish("/accounts", "Đã khóa tài khoản");
  });
}
