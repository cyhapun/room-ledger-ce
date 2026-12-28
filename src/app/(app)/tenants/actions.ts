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
import {
  birthYear,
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
  birthYear: optional(birthYear),
  nationalId: optional(nationalIdSchema),
  phone: optional(phoneSchema),
});

export async function saveTenant(
  target: { id: string; version: string } | null,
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
    if (target) {
      const { id, version } = target;
      await updateTenant(getDatabase(), getVault(), actor, id, values, version);
      return finish(`/tenants/${id}`, "Đã lưu khách thuê");
    }
    const added = await createTenant(getDatabase(), getVault(), actor, values);
    return finish(`/tenants/${added.id}`, "Đã thêm khách thuê");
  });
}

export async function archiveTenant(
  id: string,
  version: string,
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
      version,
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
