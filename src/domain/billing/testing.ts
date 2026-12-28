import { randomUUID } from "node:crypto";
import type { Database } from "@/db/client";
import { contracts, rooms, tariffs } from "@/db/schema";
import type { Actor } from "@/domain/audit/log";

export const actor: Actor = { id: null, source: "cli" };

/** Rent 2,000,000, water 50,000 and 3,500 per kWh from meter index 1000. */
export async function addContract(
  db: Database,
  values: Partial<typeof contracts.$inferInsert> = {},
) {
  await db
    .insert(tariffs)
    .values({
      electricityPrice: 3500,
      waterFee: 50_000,
      effectiveFrom: "2027-01-01",
    })
    .onConflictDoNothing();
  const [room] = await db
    .insert(rooms)
    .values({ number: randomUUID(), listPrice: 2_000_000 })
    .returning();
  const [contract] = await db
    .insert(contracts)
    .values({
      roomId: room.id,
      rent: 2_000_000,
      deposit: 1_000_000,
      startDate: "2027-05-20",
      startMeterIndex: 1000,
      ...values,
    })
    .returning();
  return contract;
}

export function payment(invoiceId: string, amount: number) {
  return {
    invoiceId,
    amount,
    method: "cash" as const,
    paidAt: new Date("2027-06-20T03:00:00Z"),
    idempotencyKey: randomUUID(),
  };
}
