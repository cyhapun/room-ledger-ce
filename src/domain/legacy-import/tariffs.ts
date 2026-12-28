import { randomUUID } from "node:crypto";
import type { tariffs } from "@/db/schema";
import { addMonths, firstDayOf } from "@/domain/billing/period";
import { formatMoney } from "@/lib/format";
import type { ConvertedData } from "./convert";
import type { Issue } from "./issues";

type Tariff = typeof tariffs.$inferInsert;

/**
 * The legacy app had no price list, only the price on each reading and
 * invoice. The usual price of each month becomes a price of the whole house. A
 * room whose last reading used another price gets a price of its own.
 */
export function convertTariffs(
  {
    readings,
    invoices,
    lines,
    contracts,
    rooms,
  }: Omit<ConvertedData, "issues" | "tariffs">,
  defaultWaterFee: number,
  issues: Issue[],
): Tariff[] {
  const priced = readings.filter(
    (reading) => reading.unitPrice > 0 && !reading.needsReview,
  );
  const water = new Map<string, number[]>();
  const monthly = new Map(
    invoices
      .filter((invoice) => invoice.kind === "monthly")
      .map((invoice) => [invoice.id, invoice.period]),
  );
  for (const { invoiceId, kind, amount } of lines) {
    const period = monthly.get(invoiceId);
    if (period && kind === "water") {
      water.set(period, [...(water.get(period) ?? []), amount]);
    }
  }
  const electricity = Map.groupBy(priced, ({ period }) => period);
  const periods = [...new Set([...electricity.keys(), ...water.keys()])].sort();

  const house: Tariff[] = [];
  let price: number | undefined;
  let fee: number | undefined;
  for (const period of periods) {
    const last = house.at(-1);
    price =
      mostCommon(electricity.get(period)?.map((r) => r.unitPrice)) ?? price;
    fee = mostCommon(water.get(period)) ?? fee;
    if (
      price !== undefined &&
      (last?.electricityPrice !== price ||
        last.waterFee !== (fee ?? defaultWaterFee))
    ) {
      house.push({
        id: randomUUID(),
        roomId: null,
        electricityPrice: price,
        waterFee: fee ?? defaultWaterFee,
        effectiveFrom: usedFrom(period),
      });
    }
  }

  const current = house.at(-1);
  if (!current) {
    return [];
  }
  const own: Tariff[] = [];
  const active = contracts.filter((row) => !row.endedOn && !row.needsReview);
  for (const { id, roomId } of active) {
    const last = priced
      .filter((reading) => reading.contractId === id)
      .sort((a, b) => a.period.localeCompare(b.period))
      .at(-1);
    const usual =
      last &&
      house.findLast((row) => row.effectiveFrom <= usedFrom(last.period));
    if (!last || last.unitPrice === usual?.electricityPrice) {
      continue;
    }
    own.push({
      id: randomUUID(),
      roomId,
      electricityPrice: last.unitPrice,
      waterFee: current.waterFee,
      effectiveFrom: usedFrom(last.period),
    });
    issues.push({
      code: "price_of_room",
      collection: "electric_readings",
      legacyId: last.legacyId ?? "",
      room: rooms.find((room) => room.id === roomId)?.number,
      period: last.period,
      detail: `phòng ${formatMoney(last.unitPrice)}, giá chung ${formatMoney(usual?.electricityPrice ?? 0)}`,
    });
  }
  return [...house, ...own];
}

/** An invoice charges what was used in the month before it. */
function usedFrom(period: string): string {
  return firstDayOf(addMonths(period, -1));
}

/** The highest of the most common values. */
function mostCommon(values: number[] | undefined): number | undefined {
  const groups = [...Map.groupBy(values ?? [], (value) => value)];
  return groups.sort(
    ([a, first], [b, second]) => second.length - first.length || b - a,
  )[0]?.[0];
}
