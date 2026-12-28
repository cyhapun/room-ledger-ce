import { randomBytes } from "node:crypto";
import { expect, it } from "vitest";
import { createVault } from "@/lib/vault";
import { convert } from "./convert";
import {
  bill,
  contract,
  hex,
  legacyData,
  legacyKey,
  oid,
  reading,
} from "./testing";
import type { LegacyDocument } from "./values";

/** Months of one room: the price per kWh and the water fee of each. */
function room(
  name: string,
  months: Record<string, [number, number]>,
): Record<
  "rooms" | "contracts" | "bills" | "electric_readings",
  LegacyDocument[]
> {
  const ids = { room_id: hex(name), contract_id: hex(`contract ${name}`) };
  return {
    rooms: [{ _id: oid(name), room_number: name, price: 2_000_000 }],
    contracts: [contract(`contract ${name}`, { room_id: hex(name) })],
    bills: Object.entries(months).map(([month, [price, water]]) =>
      bill(`bill ${name} ${month}`, {
        ...ids,
        month,
        kwh_price: price,
        electric_cost: 100 * price,
        water_cost: water,
        total: 2_000_000 + 100 * price + water,
      }),
    ),
    electric_readings: Object.entries(months).map(([month, [price]]) =>
      reading(`reading ${name} ${month}`, {
        ...ids,
        month,
        price_per_kwh: price,
      }),
    ),
  };
}

function convertRoomsOf(...rooms: ReturnType<typeof room>[]) {
  const all = (key: keyof ReturnType<typeof room>) =>
    rooms.flatMap((one) => one[key]);
  const { tariffs, issues, ...converted } = convert(
    legacyData({
      rooms: all("rooms"),
      contracts: all("contracts"),
      bills: all("bills"),
      electric_readings: all("electric_readings"),
    }),
    {
      vault: createVault(randomBytes(32).toString("base64")),
      legacyKey,
      legacyWaterFee: 50_000,
    },
  );
  const numbers = new Map(converted.rooms.map((row) => [row.id, row.number]));
  return {
    codes: issues.map(({ code }) => code),
    prices: tariffs.map((row) => [
      row.roomId ? numbers.get(row.roomId) : "all",
      row.effectiveFrom,
      row.electricityPrice,
      row.waterFee,
    ]),
  };
}

it("adds a price only when it changes, from the month of use", () => {
  const { prices } = convertRoomsOf(
    room("1", {
      "2026-02": [3000, 50_000],
      "2026-03": [3000, 50_000],
      "2026-04": [3500, 50_000],
      "2026-05": [3500, 60_000],
    }),
  );
  expect(prices).toEqual([
    ["all", "2026-01-01", 3000, 50_000],
    ["all", "2026-03-01", 3500, 50_000],
    ["all", "2026-04-01", 3500, 60_000],
  ]);
});

it("gives a room its own price when its last one is unusual", () => {
  const { prices, codes } = convertRoomsOf(
    room("1", { "2026-02": [3000, 50_000] }),
    room("2", { "2026-02": [3000, 50_000] }),
    room("3", { "2026-02": [2500, 50_000] }),
  );
  expect(prices).toEqual([
    ["all", "2026-01-01", 3000, 50_000],
    ["3", "2026-01-01", 2500, 50_000],
  ]);
  expect(codes).toContain("price_of_room");
});

it("does not take an old reading for a price of its own", () => {
  const { prices } = convertRoomsOf(
    room("1", { "2026-02": [3000, 50_000], "2026-03": [3500, 50_000] }),
    room("2", { "2026-02": [3000, 50_000] }),
  );
  expect(prices).toEqual([
    ["all", "2026-01-01", 3000, 50_000],
    ["all", "2026-02-01", 3500, 50_000],
  ]);
});

it("has no price without readings", () => {
  expect(convertRoomsOf(room("1", {})).prices).toEqual([]);
});
