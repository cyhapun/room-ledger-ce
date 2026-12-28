import { z } from "zod";
import { optional, requiredText, wholeNumber } from "@/lib/forms";
import { readReading } from "@/lib/reading-form";

export const MAX_CHARGES = 10;

const settlementForm = z.object({
  endedOn: z.iso.date("Cần chọn ngày"),
  extraRefund: wholeNumber(),
  waterMonths: optional(wholeNumber(120)),
  note: z.string().trim().max(1000, "Tối đa 1000 ký tự"),
});

/** The charges are numbered fields. A row left empty is ignored. */
function readCharges(formData: FormData) {
  return Array.from({ length: MAX_CHARGES }, (_, row) => {
    const description = `chargeDescription-${row}`;
    const amount = `chargeAmount-${row}`;
    if (!formData.get(description) && !formData.get(amount)) {
      return [];
    }
    const charge = z
      .object({ [description]: requiredText(200), [amount]: wholeNumber() })
      .parse(Object.fromEntries(formData));
    return [
      {
        description: String(charge[description]),
        amount: Number(charge[amount]),
      },
    ];
  }).flat();
}

export function readSettlement(contractId: string, formData: FormData) {
  const { waterMonths, note, ...values } = settlementForm.parse(
    Object.fromEntries(formData),
  );
  return {
    contractId,
    ...values,
    waterMonths: waterMonths ?? undefined,
    note: note || undefined,
    reading: readReading(formData),
    charges: readCharges(formData),
  };
}
