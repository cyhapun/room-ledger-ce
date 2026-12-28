"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import { previewSettlement, settleContract } from "@/domain/billing/settlement";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm, typedValues } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { readSettlement } from "./read-form";

export type SettleState = FormState & {
  preview?: Omit<Awaited<ReturnType<typeof previewSettlement>>, "debts">;
};

export async function settle(
  contractId: string,
  _state: SettleState,
  formData: FormData,
): Promise<SettleState> {
  return submitForm<SettleState>(formData, async () => {
    const user = await requirePermission("records:write");
    const input = readSettlement(contractId, formData);
    const intent = z.enum(["preview", "save"]).parse(formData.get("intent"));
    if (intent === "preview") {
      const { debts: _, ...preview } = await previewSettlement(
        getDatabase(),
        input,
      );
      return { preview, values: typedValues(formData) };
    }
    const { id } = await settleContract(
      getDatabase(),
      { id: user.id, source: "ui" },
      input,
    );
    return finish(`/invoices/${id}`, "Đã thanh lý hợp đồng");
  });
}
