import { z } from "zod";
import { MAX_METER_INDEX } from "@/domain/billing/reading";
import { optional, requiredText, wholeNumber } from "@/lib/forms";
import { readReading } from "@/lib/reading-form";

export const MAX_CHARGES = 10;

const settlementForm = z.object({
  rentChoice: z.enum(
    ["unchanged", "waive", "charge", "refund"],
    "Chọn cách xử lý tiền phòng",
  ),
  retain: wholeNumber(),
  endedOn: z.iso.date("Cần chọn ngày"),
  extraRefund: wholeNumber(),
  waterMonths: optional(wholeNumber(120)).optional(),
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

function readElectricity(data: FormData) {
  const values = Object.fromEntries(data);
  if (!data.has("electricityMode")) return undefined;
  const { electricityMode } = z
    .object({
      electricityMode: z.enum(["common", "monthly"], "Chọn cách tính điện"),
    })
    .parse(values);
  if (electricityMode === "common") {
    const { commonPrice } = z
      .object({ commonPrice: wholeNumber() })
      .parse(values);
    return { mode: electricityMode, price: commonPrice };
  }
  const indexes: Record<string, number> = {};
  for (const key of data.keys()) {
    if (!key.startsWith("index-")) continue;
    indexes[key.slice(6)] = z
      .object({ [key]: wholeNumber(MAX_METER_INDEX) })
      .parse(values)[key];
  }
  const replacementPeriod = data.has("meterReplaced")
    ? z.object({ replacementPeriod: requiredText(7) }).parse(values)
        .replacementPeriod
    : undefined;
  return { mode: electricityMode, indexes, replacementPeriod };
}

export function readSettlement(contractId: string, formData: FormData) {
  const { waterMonths, note, rentChoice, retain, ...values } =
    settlementForm.parse(Object.fromEntries(formData));
  return {
    contractId,
    agreement: {
      rent: rentChoice,
      retain,
      waiveElectricity: formData.get("waiveElectricity") === "on",
      rentAmount:
        rentChoice === "refund" || rentChoice === "charge"
          ? z
              .object({ rentAmount: wholeNumber() })
              .parse(Object.fromEntries(formData)).rentAmount
          : 0,
    },
    ...values,
    waterMonths: waterMonths ?? undefined,
    note: note || undefined,
    reading: readReading(formData),
    electricity: readElectricity(formData),
    waterPeriods: formData.has("waterSelection")
      ? [...formData.keys()]
          .filter((k) => k.startsWith("water-"))
          .map((k) => k.slice(6))
      : undefined,
    charges: readCharges(formData),
  };
}
