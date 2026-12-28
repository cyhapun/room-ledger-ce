"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  createTenant,
  nationalIdSchema,
  phoneSchema,
  revealTenant,
  setTenantArchived,
  updateTenant,
} from "@/domain/tenants/service";
import { requirePermission } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import {
  type FormState,
  optional,
  requiredText,
  submitForm,
} from "@/lib/forms";
import { finish } from "@/lib/notice";
import { getVault } from "@/lib/vault";

const tenantForm = z.object({
  fullName: requiredText(100),
  gender: optional(z.string().max(20)),
  birthYear: optional(
    z.coerce
      .number<string>("Cần nhập năm sinh, ví dụ 1995")
      .int("Cần nhập năm sinh, ví dụ 1995")
      .min(1900, "Cần nhập năm sinh, ví dụ 1995")
      .refine(
        (year) => year <= Number(today().slice(0, 4)),
        "Năm sinh ở tương lai",
      ),
  ),
  nationalId: optional(nationalIdSchema),
  phone: optional(phoneSchema),
});

export async function saveTenant(
  id: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const actor = { id: user.id, source: "ui" as const };
    const form = tenantForm.parse(Object.fromEntries(formData));
    const values = {
      ...form,
      nationalId: form.nationalId ?? undefined,
      phone: form.phone ?? undefined,
    };
    if (id) {
      await updateTenant(getDatabase(), getVault(), actor, id, values);
      return finish(`/tenants/${id}`, "Đã lưu khách thuê");
    }
    const added = await createTenant(getDatabase(), getVault(), actor, values);
    return finish(`/tenants/${added.id}`, "Đã thêm khách thuê");
  });
}

export async function archiveTenant(
  id: string,
  archived: boolean,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await setTenantArchived(
      getDatabase(),
      { id: user.id, source: "ui" },
      id,
      archived,
    );
    return finish(
      archived ? "/tenants" : `/tenants/${id}`,
      archived ? "Đã ẩn khách thuê" : "Đã hiện lại khách thuê",
    );
  });
}

export async function showNumbers(id: string) {
  const user = await requirePermission("records:write");
  return revealTenant(
    getDatabase(),
    getVault(),
    { id: user.id, source: "ui" },
    id,
  );
}
