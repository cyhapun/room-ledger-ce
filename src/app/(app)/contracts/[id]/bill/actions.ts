"use server";

import { getDatabase } from "@/db/client";
import type { MonthToBill } from "@/domain/billing/draft";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { readReading } from "@/lib/reading-form";

export async function billContract(
  contractId: string,
  month: MonthToBill,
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
        period: month.period,
        note: String(formData.get("note") ?? ""),
        confirmedUsage: formData.has("confirmedUsage")
          ? Number(formData.get("confirmedUsage"))
          : undefined,
        reading: formData.has("currentIndex")
          ? readReading(formData)
          : undefined,
      },
      month,
    );
    return finish(`/invoices/${id}`, "Đã lập hóa đơn");
  });
}
