import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { auditLog, rooms, tariffs, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { addMonths, periodOf } from "@/domain/billing/period";
import { contractInvoices, contractReadings } from "@/domain/billing/queries";
import { actor, addContract } from "@/domain/billing/testing";
import { today } from "@/lib/dates";
import { createVault } from "@/lib/vault";
import { converse } from "./history";

it("commits standalone readings and the corresponding bill only after confirmed revisions", async () => {
  const db = await createTestDatabase();
  try {
    const vault = createVault(randomBytes(32).toString("base64"));
    const owner = await db
      .insert(user)
      .values({
        name: "Writer",
        username: "writer",
        email: "writer@example.invalid",
        role: "manager",
        id: "writer",
      })
      .returning();
    const reader = await db
      .insert(user)
      .values({
        name: "Reader",
        username: "reader",
        email: "reader@example.invalid",
        role: "user",
        id: "reader",
      })
      .returning();
    const current = periodOf(today()),
      previous = addMonths(current, -1);
    const contract = await addContract(db, { startDate: `${previous}-01` });
    await db
      .update(rooms)
      .set({ number: "9" })
      .where(eq(rooms.id, contract.roomId));
    await db.insert(tariffs).values({
      roomId: contract.roomId,
      effectiveFrom: `${previous}-01`,
      electricityPrice: 3500,
      waterFee: 50000,
    });
    await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: previous,
    });
    const id = randomUUID();
    const send = (id: string, revision: number, event: object) =>
      converse(
        db,
        vault,
        owner[0].id,
        { id, revision, event },
        undefined,
        true,
      );
    await expect(
      converse(
        db,
        vault,
        reader[0].id,
        { id, revision: 0, event: { text: "P9 điện 1040" } },
        undefined,
        true,
      ),
    ).rejects.toThrow();
    expect((await send(id, 0, { text: "P9 điện 1040" }))[0].state.status).toBe(
      "choice",
    );
    expect((await send(id, 1, { button: "meter" }))[0].state.status).toBe(
      "preview",
    );
    expect(await contractReadings(db, contract.id)).toHaveLength(0);
    expect((await send(id, 2, { text: "ok" }))[0].state.status).toBe("preview");
    expect(await contractReadings(db, contract.id)).toHaveLength(0);
    expect(
      (await send(id, 3, { button: "confirm" }))[0].state.receipt?.kind,
    ).toBe("meter");
    await expect(send(id, 3, { button: "confirm" })).rejects.toThrow();
    const reading = (await contractReadings(db, contract.id))[0];
    expect(reading.currentIndex).toBe(1040);
    expect(await contractInvoices(db, contract.id)).toHaveLength(1);
    const bill = randomUUID();
    expect(
      (await send(bill, 0, { text: "Tạo hóa đơn P9" }))[0].state.draft?.total,
    ).toBe(2190000);
    expect(
      (await send(bill, 1, { button: "confirm" }))[0].state.receipt?.kind,
    ).toBe("invoice");
    const stored = (await contractInvoices(db, contract.id)).at(-1);
    expect(stored?.readingId).toBe(reading.id);
    expect(await contractReadings(db, contract.id)).toHaveLength(1);
    expect(
      (await send(randomUUID(), 0, { text: "Tạo hóa đơn P9" }))[0].state
        .actions,
    ).toContain("view");
    expect(
      await db.select().from(auditLog).where(eq(auditLog.source, "assistant")),
    ).toHaveLength(2);
  } finally {
    await db.$client.close();
  }
});
