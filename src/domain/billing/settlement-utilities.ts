import { z } from "zod";
import { BusinessRuleError } from "@/domain/errors";
import { electricityLine, type InvoiceLine, waterLine } from "./calculate";
import {
  addMonths,
  firstDayOf,
  formatPeriod,
  lastRentPeriod,
  monthsBetween,
  PERIOD_PATTERN,
} from "./period";
import { amount, buildReading, meterIndex, type ReadingInput } from "./reading";

export const electricityChoice = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("common"), price: amount }),
  z.object({
    mode: z.literal("monthly"),
    indexes: z.record(z.string().regex(PERIOD_PATTERN), meterIndex),
    replacementPeriod: z.string().regex(PERIOD_PATTERN).optional(),
  }),
]);

export type Rate = {
  effectiveFrom: string;
  electricityPrice: number;
  waterFee: number;
};
export type UtilityBasis = {
  deposit: number;
  uncollectedDeposit?: number;
  startDate: string;
  firstKnown: string;
  billed: string[];
  debt?: number;
  collected?: {
    period: string;
    rent: number;
    water: number;
    total: number;
    paid: number;
  }[];
  lastReading: string | null;
  previousIndex: number;
  rates: Rate[];
};

// Room-specific rates come first, newest first within each group.
export function availableRate(rates: Rate[], period: string) {
  return rates.find((r) => r.effectiveFrom <= firstDayOf(period));
}

export class MissingRateError extends BusinessRuleError {}

export function rateFor(rates: Rate[], period: string) {
  const rate = availableRate(rates, period);
  if (!rate)
    throw new MissingRateError(
      `Chưa có giá điện nước áp dụng từ ngày 01/${formatPeriod(period)}`,
    );
  return rate;
}

function range(from: string, to: string) {
  return Array.from(
    { length: Math.max(monthsBetween(from, to) + 1, 0) },
    (_, i) => addMonths(from, i),
  );
}

/** Water is prepaid. Only electricity is billed in arrears. */
export function utilityPeriods(basis: UtilityBasis, endedOn: string) {
  const last = lastRentPeriod(basis.startDate, endedOn);
  const periods = range(basis.firstKnown, last);
  const billed = new Set(basis.billed);
  const water = periods.filter((p) => !billed.has(p));
  const from = basis.lastReading ?? basis.firstKnown;
  const electricity = from < last ? range(from, last) : [last];
  // Consumption before the most recent reading cannot be reconstructed from the final index.
  const missingElectricity = periods.filter(
    (p) => p < from && !billed.has(addMonths(p, 1)),
  );
  return {
    water,
    electricity,
    missingElectricity,
    unbilledRentPeriods: periods.filter((p) => !billed.has(p)),
  };
}

type Input = {
  endedOn: string;
  reading: ReadingInput;
  electricity?: z.output<typeof electricityChoice>;
  waterPeriods?: string[];
  waterMonths?: number;
};

function waterCharges(periods: string[], input: Input, rates: Rate[]) {
  const selected = new Set(input.waterPeriods ?? periods);
  if (
    selected.size !== (input.waterPeriods ?? periods).length ||
    [...selected].some((period) => !periods.includes(period))
  ) {
    throw new BusinessRuleError(
      "Các tháng tiền nước đã thay đổi. Hãy tải lại trang để kiểm tra.",
    );
  }
  // Older clients supplied only a count. Keep zero and the full count unambiguous.
  if (input.waterMonths === 0) return [];
  if (input.waterMonths !== undefined && input.waterMonths !== selected.size)
    throw new BusinessRuleError("Hãy chọn từng tháng cần tính tiền nước.");
  const groups: { from: string; to: string; months: number; fee: number }[] =
    [];
  for (const period of periods) {
    if (!selected.has(period)) continue;
    const fee = rateFor(rates, period).waterFee;
    const last = groups.at(-1);
    if (last && last.fee === fee && addMonths(last.to, 1) === period) {
      last.to = period;
      last.months++;
    } else groups.push({ from: period, to: period, months: 1, fee });
  }
  return groups.map((group) => {
    const line = waterLine(group, group.from);
    if (group.months > 1) line.description += ` – ${formatPeriod(group.to)}`;
    return line;
  });
}

export function settlementUtilities(basis: UtilityBasis, input: Input) {
  const {
    electricity: periods,
    water,
    ...warnings
  } = utilityPeriods(basis, input.endedOn);
  const prices = periods.map((p) => rateFor(basis.rates, p).electricityPrice);
  const choice = input.electricity;
  if (!choice && new Set(prices).size > 1)
    throw new BusinessRuleError(
      "Giá điện đã thay đổi. Hãy chọn cách tính điện.",
    );
  if (choice && periods.length === 1)
    throw new BusinessRuleError(
      "Kỳ điện đã thay đổi. Hãy tải lại trang để kiểm tra.",
    );
  const price =
    choice?.mode === "common" ? choice.price : prices[prices.length - 1];
  // One closing reading for the meter history. The lines retain the individual tariffs.
  const reading = buildReading(input.reading, basis.previousIndex, price);
  const electricity: InvoiceLine[] = [];
  if (choice?.mode === "monthly") {
    const replacement = choice.replacementPeriod;
    if (
      input.reading.replacedMeter &&
      (!replacement || !periods.includes(replacement))
    ) {
      throw new BusinessRuleError("Cần chọn đúng tháng thay công tơ.");
    }
    let previous = basis.previousIndex;
    for (const [i, period] of periods.entries()) {
      const index =
        i === periods.length - 1
          ? input.reading.currentIndex
          : choice.indexes[period];
      if (index === undefined)
        throw new BusinessRuleError(
          `Cần nhập chỉ số cuối tháng ${formatPeriod(period)}.`,
        );
      const replacedMeter =
        period === replacement ? input.reading.replacedMeter : undefined;
      const part = buildReading(
        { currentIndex: index, replacedMeter },
        previous,
        prices[i],
      );
      const line = electricityLine(part, period);
      line.description = `Điện ${formatPeriod(period)} (${previous} → ${replacedMeter ? `${replacedMeter.finalIndex}, ${replacedMeter.newStartIndex} → ` : ""}${index})`;
      electricity.push(line);
      previous = index;
    }
    if (Object.keys(choice.indexes).length !== periods.length - 1)
      throw new BusinessRuleError(
        "Kỳ điện đã thay đổi. Hãy kiểm tra lại các tháng.",
      );
  } else {
    const line = electricityLine(reading);
    if (periods.length > 1)
      line.description = `Điện ${formatPeriod(periods[0])} – ${formatPeriod(periods[periods.length - 1])} (giá chung)`;
    electricity.push(line);
  }
  return {
    reading,
    utilities: [...electricity, ...waterCharges(water, input, basis.rates)],
    omittedWater: water.filter(
      (p) =>
        input.waterMonths === 0 ||
        (input.waterPeriods && !input.waterPeriods.includes(p)),
    ),
    electricityPeriods: periods,
    ...warnings,
  };
}
