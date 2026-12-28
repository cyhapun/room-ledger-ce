"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  issueMonthlyInvoice,
  previewMonthlyInvoice,
} from "@/domain/billing/invoices";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm, typedValues } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { readReading } from "@/lib/reading-form";

export type BillState = FormState & {
  preview?: Awaited<ReturnType<typeof previewMonthlyInvoice>>;
};

export async function billContract(
  contractId: string,
  period: string,
  _state: BillState,
  formData: FormData,
): Promise<BillState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const input = {
      contractId,
      period,
      reading: formData.has("currentIndex") ? readReading(formData) : undefined,
    };
    const intent = z.enum(["preview", "save"]).parse(formData.get("intent"));
    if (intent === "preview") {
      const preview = await previewMonthlyInvoice(getDatabase(), input);
      return { preview, values: typedValues(formData) };
    }
    const { id } = await issueMonthlyInvoice(
      getDatabase(),
      { id: user.id, source: "ui" },
      input,
    );
    return finish(`/invoices/${id}`, "Đã lập hóa đơn");
  });
}
