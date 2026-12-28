"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDatabase } from "@/db/client";
import { createContract, updateContract } from "@/domain/contracts/service";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, optional, submitForm, wholeNumber } from "@/lib/forms";

const DATE_ERROR = "Cần chọn ngày";

const termsForm = z.object({
  rent: wholeNumber(),
  deposit: wholeNumber(),
  plannedEndDate: optional(z.iso.date(DATE_ERROR)),
  tenantIds: z.array(z.uuid()).min(1, "Cần chọn ít nhất một khách thuê"),
});

const startForm = z.object({
  roomId: z.uuid("Cần chọn phòng"),
  startDate: z.iso.date(DATE_ERROR),
  startMeterIndex: wholeNumber(),
});

function read(formData: FormData) {
  return {
    ...Object.fromEntries(formData),
    tenantIds: formData.getAll("tenantIds"),
  };
}

export async function addContract(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { id } = await createContract(
      getDatabase(),
      { id: user.id, source: "ui" },
      termsForm.extend(startForm.shape).parse(read(formData)),
    );
    redirect(`/contracts/${id}`);
  });
}

export async function changeContract(
  id: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await updateContract(
      getDatabase(),
      { id: user.id, source: "ui" },
      id,
      termsForm.extend(startForm.partial().shape).parse(read(formData)),
    );
    redirect(`/contracts/${id}`);
  });
}
