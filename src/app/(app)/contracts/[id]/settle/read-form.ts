import { z } from "zod";
import { MAX_METER_INDEX } from "@/domain/billing/reading";
import { optional, requiredText, wholeNumber } from "@/lib/forms";
import { readReading } from "@/lib/reading-form";

export const MAX_CHARGES = 10;

const settlementForm = z.object({
  rentAmount: wholeNumber(),
  depositRefund: wholeNumber(),
  waterRefund: wholeNumber().default(0),
  debtWaiver: wholeNumber().default(0),
  endedOn: z.iso.date("Cần chọn ngày"),
  extraRefund: wholeNumber(),
  waterMonths: optional(wholeNumber(120)).optional(),
  note: z.string().trim().max(1000, "Tối đa 1000 ký tự"),
});

/** The charges are numbered fields. A row left empty is ignored. */
function readCharges(formData: FormData, prefix: string) {
  return Array.from({ length: MAX_CHARGES }, (_, row) => {
    const description = `${prefix}Description-${row}`;
    const amount = `${prefix}Amount-${row}`;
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

export function readSettlement(
  contractId: string,
  formData: FormData,
  deposit = 0,
) {
  const {
    waterMonths,
    note,
    rentAmount,
    depositRefund,
    waterRefund,
    debtWaiver,
    ...values
  } = settlementForm.parse(Object.fromEntries(formData));
  if (depositRefund > deposit)
    throw new z.ZodError([
      {
        code: "custom",
        path: ["depositRefund"],
        message: "Tiền hoàn cọc vượt quá cọc đã nhận.",
      },
    ]);
  const rent = formData.has("missingRent")
    ? rentAmount
      ? "charge"
      : "waive"
    : rentAmount
      ? "refund"
      : "unchanged";
  return {
    contractId,
    agreement: {
      rent: rent as "charge" | "waive" | "refund" | "unchanged",
      retain: deposit - depositRefund,
      waterRefund,
      debtWaiver,
      rentAmount,
      waiveElectricity: formData.get("waiveElectricity") === "on",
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
    charges: readCharges(formData, "charge"),
    allowances: readCharges(formData, "allowance"),
  };
}
