"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  previewSettlement,
  type SettlementPreview,
  settleContract,
} from "@/domain/billing/settlement";
import type { UtilityBasis } from "@/domain/billing/settlement-utilities";
import { BusinessRuleError } from "@/domain/errors";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm, typedValues } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { readSettlement } from "./read-form";

export type SettleState = FormState & {
  preview?: SettlementPreview;
};

export async function settle(
  contractId: string,
  basis: UtilityBasis,
  state: SettleState,
  formData: FormData,
): Promise<SettleState> {
  return submitForm<SettleState>(formData, async () => {
    const user = await requirePermission("records:write");
    const input = readSettlement(contractId, formData);
    if (basis.deposit > 0) {
      const choice = formData.get("depositChoice");
      if (choice === "keep") input.agreement.retain = basis.deposit;
      else if (choice === "return") input.agreement.retain = 0;
      else if (choice !== "partial")
        throw new BusinessRuleError("Hãy chọn cách xử lý tiền cọc.");
      else if (
        input.agreement.retain <= 0 ||
        input.agreement.retain >= basis.deposit
      )
        throw new BusinessRuleError(
          "Tiền giữ lại một phần phải lớn hơn 0 và nhỏ hơn cọc đã nhận.",
        );
    }
    const intent = z.enum(["preview", "save"]).parse(formData.get("intent"));
    if (intent === "preview") {
      const { debts: _, ...preview } = await previewSettlement(
        getDatabase(),
        input,
        basis,
      );
      return { preview, values: typedValues(formData) };
    }
    if (!state.preview) {
      throw new BusinessRuleError("Cần xem trước khi xác nhận thanh lý.");
    }
    if (formData.get("reviewed") !== "on")
      throw new BusinessRuleError(
        "Hãy kiểm tra và xác nhận các khoản thanh lý.",
      );
    const { id } = await settleContract(
      getDatabase(),
      { id: user.id, source: "ui" },
      input,
      state.preview,
    );
    return finish(`/invoices/${id}`, "Đã thanh lý hợp đồng");
  });
}
