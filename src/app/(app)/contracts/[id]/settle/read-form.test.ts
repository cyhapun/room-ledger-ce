import { expect, it } from "vitest";
import type { ZodError } from "zod";
import { readSettlement } from "./read-form";

const valid = {
  endedOn: "2027-06-20",
  currentIndex: "1.100",
  extraRefund: "500.000",
  waterMonths: "",
  note: "",
  rentChoice: "unchanged",
  retain: "0",
};

function form(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries({ ...valid, ...values })) {
    formData.set(name, value);
  }
  return formData;
}

it("leaves out what was not filled in", () => {
  expect(readSettlement("id", form({ "chargeAmount-0": "" }))).toEqual({
    contractId: "id",
    agreement: {
      rent: "unchanged",
      retain: 0,
      rentAmount: 0,
      waiveElectricity: false,
    },
    endedOn: "2027-06-20",
    extraRefund: 500_000,
    waterMonths: undefined,
    note: undefined,
    reading: { currentIndex: 1100 },
    charges: [],
  });
});

it("reads charges, months of water and a replaced meter", () => {
  const values = {
    waterMonths: "0",
    note: " Trả phòng sớm ",
    meterReplaced: "on",
    finalIndex: "1200",
    newStartIndex: "0",
    "chargeDescription-1": "Sửa cửa",
    "chargeAmount-1": "200.000",
  };
  expect(readSettlement("id", form(values))).toMatchObject({
    waterMonths: 0,
    note: "Trả phòng sớm",
    reading: { replacedMeter: { finalIndex: 1200, newStartIndex: 0 } },
    charges: [{ description: "Sửa cửa", amount: 200_000 }],
  });
});

it("points at the field of a half-filled charge", () => {
  try {
    readSettlement("id", form({ "chargeDescription-2": "Sửa cửa" }));
    expect.unreachable();
  } catch (error) {
    expect((error as ZodError).issues[0].path).toEqual(["chargeAmount-2"]);
  }
});

it("parses the selected water months and active electricity mode only", () => {
  const data = form({
    electricityMode: "monthly",
    "index-2027-05": "1.050",
    commonPrice: "abc",
    waterSelection: "yes",
    "water-2027-05": "on",
    "water-2027-06": "on",
  });
  expect(readSettlement("id", data)).toMatchObject({
    electricity: { mode: "monthly", indexes: { "2027-05": 1050 } },
    waterPeriods: ["2027-05", "2027-06"],
  });
  const replacement = form({
    electricityMode: "monthly",
    meterReplaced: "on",
    finalIndex: "1250",
    newStartIndex: "0",
    replacementPeriod: "",
  });
  expect(() => readSettlement("id", replacement)).toThrow();
  replacement.set("replacementPeriod", "2027-06");
  expect(readSettlement("id", replacement).electricity).toMatchObject({
    replacementPeriod: "2027-06",
  });
  data.set("index-2027-05", "1.2");
  expect(() => readSettlement("id", data)).toThrow();
  data.set("electricityMode", "common");
  data.set("commonPrice", "3.700");
  expect(readSettlement("id", data).electricity).toEqual({
    mode: "common",
    price: 3700,
  });
  data.set("commonPrice", "-1");
  expect(() => readSettlement("id", data)).toThrow();
});

it("requires an explicit choice and parses only relevant amounts", () => {
  expect(() => readSettlement("id", form({ rentChoice: "" }))).toThrow();
  expect(() =>
    readSettlement("id", form({ rentChoice: "charge", rentAmount: "-1" })),
  ).toThrow();
  expect(
    readSettlement(
      "id",
      form({
        rentChoice: "refund",
        rentAmount: "150.000",
        retain: "15.000",
        waiveElectricity: "on",
      }),
    ).agreement,
  ).toEqual({
    rent: "refund",
    rentAmount: 150000,
    retain: 15000,
    waiveElectricity: true,
  });
  expect(
    readSettlement("id", form({ rentChoice: "waive", rentAmount: "150.000" }))
      .agreement.rentAmount,
  ).toBe(0);
});
