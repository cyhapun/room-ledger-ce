import { expect, it } from "vitest";
import { meterReadings } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { addMonths, periodOf } from "./period";
import { monthlyElectricityByContract } from "./queries";
import { addContract } from "./testing";

it("uses only the validated prior-month monthly reading on the same contract", async () => {
  const db = await createTestDatabase();
  try {
    const period = addMonths(periodOf("2030-01-02"), -1);
    const selected = await addContract(db);
    const zero = await addContract(db);
    const missing = await addContract(db);
    const other = await addContract(db);
    const base = {
      contractId: selected.id,
      roomId: selected.roomId,
      period,
      previousIndex: 5,
      currentIndex: 20,
      replacedMeterUsage: 22,
      unitPrice: 3500,
    };
    await db.insert(meterReadings).values([
      base,
      { ...base, currentIndex: 240, voidedAt: new Date("2030-01-02") },
      { ...base, currentIndex: 240, needsReview: true },
      { ...base, currentIndex: 240, kind: "settlement" },
      { ...base, period: "2030-01", currentIndex: 240 },
      {
        ...base,
        period: "2029-11",
        contractId: missing.id,
        roomId: missing.roomId,
      },
      { ...base, contractId: other.id, roomId: other.roomId },
      {
        ...base,
        contractId: zero.id,
        roomId: zero.roomId,
        previousIndex: 150,
        currentIndex: 150,
        replacedMeterUsage: 0,
      },
    ]);
    const readings = await monthlyElectricityByContract(
      db,
      [selected.id, zero.id, missing.id],
      period,
    );
    expect(readings).toEqual(
      new Map([
        [selected.id, { index: 20, usage: 37 }],
        [zero.id, { index: 150, usage: 0 }],
      ]),
    );
    expect(await monthlyElectricityByContract(db, [], period)).toEqual(
      new Map(),
    );
  } finally {
    await db.$client.close();
  }
});
