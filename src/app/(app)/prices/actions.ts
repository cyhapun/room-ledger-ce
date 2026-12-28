"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  addTariff,
  removeTariff,
  tariffSchema,
} from "@/domain/tariffs/service";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm, wholeNumber } from "@/lib/forms";
import { finish } from "@/lib/notice";

const priceForm = z.object({
  roomId: z
    .string()
    .transform((value) => value || null)
    .pipe(tariffSchema.shape.roomId),
  period: tariffSchema.shape.period,
  electricityPrice: wholeNumber(),
  waterFee: wholeNumber(),
});

export async function savePrice(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const values = priceForm.parse(Object.fromEntries(formData));
    await addTariff(getDatabase(), { id: user.id, source: "ui" }, values);
    return finish("/prices", "Đã thêm giá mới");
  });
}

export async function deletePrice(
  id: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await removeTariff(getDatabase(), { id: user.id, source: "ui" }, id);
    return finish("/prices", "Đã xóa giá");
  });
}
