import { expect, it } from "vitest";
import { survey } from "./survey";
import { contract, hex, legacyData, oid, payment } from "./testing";

it("finds nothing in data the legacy app wrote", () => {
  const data = legacyData({ payments: [payment("payment1", "bill1")] });
  expect(survey(data)).toEqual([]);
});

it("reports fields, collections and formats it does not know", () => {
  const data = legacyData({
    rooms: [
      { _id: oid("a"), room_number: "1", price: "2.000.000đ", area: 20 },
      { _id: oid("b"), room_number: "2", price: 1_500_000.5, area: 25 },
    ],
    contracts: [contract("contract1", { start_date: "10/01/2026" })],
  });
  const found = survey({ ...data, notes: [{ _id: oid("note"), text: "x" }] });

  expect(found).toEqual([
    {
      collection: "rooms",
      field: "price",
      problem: "not_a_number",
      documents: 1,
      example: hex("a"),
    },
    {
      collection: "rooms",
      field: "area",
      problem: "unknown_field",
      documents: 2,
      example: hex("a"),
    },
    {
      collection: "rooms",
      field: "price",
      problem: "fraction",
      documents: 1,
      example: hex("b"),
    },
    {
      collection: "contracts",
      field: "start_date",
      problem: "not_a_date",
      documents: 1,
      example: hex("contract1"),
    },
    {
      collection: "notes",
      field: "",
      problem: "unknown_collection",
      documents: 1,
      example: hex("note"),
    },
  ]);
});
