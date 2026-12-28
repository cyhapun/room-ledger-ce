"use server";

import { getDatabase } from "@/db/client";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { readReading } from "@/lib/reading-form";

export async function billContract(
  contractId: string,
  period: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { id } = await issueMonthlyInvoice(
      getDatabase(),
      { id: user.id, source: "ui" },
      {
        contractId,
        period,
        reading: formData.has("currentIndex")
          ? readReading(formData)
          : undefined,
      },
    );
    return finish(`/invoices/${id}`, "Đã lập hóa đơn");
  });
}
