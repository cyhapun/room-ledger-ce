import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import { type InvoiceLine, invoiceTotal } from "./calculate";
import { amount } from "./reading";

export const agreementSchema = z.object({
  rent: z.enum(["unchanged", "waive", "charge", "refund"]),
  rentAmount: amount,
  retain: amount,
  waterRefund: amount.default(0),
  debtWaiver: amount.default(0),
  waiveElectricity: z.boolean(),
});

export const rentLabels = {
  unchanged: "Giữ nguyên tiền phòng đã lập hóa đơn",
  waive: "Không thu thêm tiền phòng các kỳ còn thiếu",
  charge: "Thu tiền phòng chưa lập hóa đơn",
  refund: "Hoàn tiền phòng theo thỏa thuận",
};

export function agreedLines(
  agreement: z.output<typeof agreementSchema> | undefined,
  utilities: InvoiceLine[],
  deposit: number,
  missing: string[],
  collected: { rent: number; water: number; paid: number } | undefined,
  debt: number,
) {
  const lines: InvoiceLine[] = [];
  if (!agreement) return { lines, waivedElectricity: 0 };
  const { rent, rentAmount, retain, waiveElectricity } = agreement;
  if (retain > deposit)
    throw new BusinessRuleError("Khoản giữ lại vượt quá tiền cọc.");
  if ((rent === "charge" || rent === "waive") !== Boolean(missing.length))
    throw new BusinessRuleError(
      "Hãy chọn lại cách xử lý tiền phòng theo các kỳ chưa lập hóa đơn.",
    );
  const needsAmount = rent === "charge" || rent === "refund";
  if (needsAmount ? rentAmount === 0 : rentAmount !== 0)
    throw new BusinessRuleError("Kiểm tra số tiền phòng theo thỏa thuận.");
  const rentRefund = rent === "refund" ? rentAmount : 0;
  const { waterRefund, debtWaiver } = agreement;
  if (rentRefund > (collected?.rent ?? 0))
    throw new BusinessRuleError(
      "Tiền phòng hoàn lại vượt quá tiền phòng kỳ này.",
    );
  if (waterRefund > (collected?.water ?? 0))
    throw new BusinessRuleError(
      "Tiền nước hoàn lại vượt quá tiền nước kỳ này.",
    );
  if (rentRefund + waterRefund > (collected?.paid ?? 0))
    throw new BusinessRuleError(
      "Tổng hoàn phòng và nước vượt quá số đã thu kỳ này.",
    );
  if (debtWaiver > debt)
    throw new BusinessRuleError("Số tiền miễn vượt quá nợ còn lại.");
  function add(kind: InvoiceLine["kind"], description: string, value: number) {
    lines.push({
      kind,
      description,
      quantity: 1,
      unitPrice: value,
      amount: value,
    });
  }
  if (rent === "charge") add("rent", rentLabels.charge, rentAmount);
  if (rent === "refund") add("refund", rentLabels.refund, -rentAmount);
  if (waterRefund) add("refund", "Hoàn tiền nước", -waterRefund);
  if (debtWaiver) add("other", "Miễn nợ hóa đơn cũ", -debtWaiver);
  if (retain) add("other", "Giữ cọc theo thỏa thuận", retain);
  const electric = utilities.filter((l) => l.kind === "electricity");
  if (waiveElectricity)
    for (const l of electric)
      if (l.amount) add("other", `Miễn ${l.description}`, -l.amount);
  return {
    lines,
    waivedElectricity: waiveElectricity ? invoiceTotal(electric) : 0,
  };
}
