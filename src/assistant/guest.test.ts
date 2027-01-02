import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { rooms, tariffs, user } from "@/db/schema";
import { createServerTestDatabase, createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { addMonths, periodOf } from "@/domain/billing/period";
import { contractInvoices, contractReadings } from "@/domain/billing/queries";
import { actor, addContract } from "@/domain/billing/testing";
import { today } from "@/lib/dates";
import { createVault } from "@/lib/vault";
import { forgetGuest, reserveCall, reserveMessage, workspace } from "./guest";
import { converse } from "./history";

const setup = readFileSync("scripts/cloud/guest.sql", "utf8");
const vault = createVault(randomBytes(32).toString("base64"));
const visitor = () => ({
  sessionId: randomUUID(),
  guestUntil: Date.now() + 1800000,
});
it("isolates confirmed readings, invoices, history and repeated confirmations", async () => {
  const db = await createTestDatabase();
  try {
    await db.$client.exec(setup);
    const a = visitor(),
      b = visitor(),
      id = randomUUID();
    const previous = addMonths(periodOf(today()), -1);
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
    const send = (revision: number, event: object, who = a) =>
      workspace(db, vault, who, true, (tx) =>
        converse(
          tx,
          vault,
          who.sessionId,
          { id, revision, event },
          async (_, text) => text,
          true,
          "v1.5",
        ),
      );
    await send(0, { text: "P9 điện 1040" });
    await send(1, { button: "meter" });
    await expect(send(2, { button: "confirm" }, b)).rejects.toThrow();
    expect((await send(2, { button: "confirm" }))[0].state.receipt?.kind).toBe(
      "meter",
    );
    await expect(send(2, { button: "confirm" })).rejects.toThrow();
    expect(
      (await send(3, { text: "lập hóa đơn p9" }))[0].state.draft?.total,
    ).toBe(2190000);
    expect((await send(4, { button: "confirm" }))[0].state.receipt?.kind).toBe(
      "invoice",
    );
    const view = (who: ReturnType<typeof visitor>) =>
      workspace(db, vault, who, false, (tx) =>
        contractInvoices(tx, contract.id),
      );
    expect(await view(a)).toHaveLength(2);
    expect(await view(b)).toHaveLength(1);
    await send(0, { text: "P9 điện 1050" }, b);
    await send(1, { button: "meter" }, b);
    await send(2, { button: "confirm" }, b);
    await send(3, { text: "lập hóa đơn p9" }, b);
    await send(4, { button: "confirm" }, b);
    expect(await view(b)).toHaveLength(2);
    expect(await view(a)).not.toEqual(await view(b));
    expect(await contractReadings(db, contract.id)).toHaveLength(0);
    expect(await db.select().from(user)).toHaveLength(0);
    expect(await contractInvoices(db, contract.id)).toHaveLength(1);
    await expect(view({ ...a, guestUntil: 0 })).rejects.toThrow();
    await forgetGuest(db, vault, a.sessionId);
    expect(await view(a)).toHaveLength(1);
  } finally {
    await db.$client.close();
  }
}, 30000);
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "serializes concurrent guest quotas across workers",
  async () => {
    const { db, drop } = await createServerTestDatabase(
      process.env.TEST_DATABASE_URL ?? "",
    );
    try {
      await db.execute(sql.raw(setup));
      const a = visitor();
      await workspace(db, vault, a, true, async (tx) => {
        await tx.execute(
          sql`insert into rooms(id,number,list_price) values(gen_random_uuid(),'42',1000000)`,
        );
        expect(await tx.select().from(rooms)).toHaveLength(1);
      });
      expect(await db.select().from(rooms)).toHaveLength(0);
      const take = (x = a) => reserveMessage(db, vault, x, "127.0.0.1");
      const results = await Promise.allSettled(
        Array.from({ length: 12 }, () => take()),
      );
      expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(10);
      await take(visitor());
      await expect(take(visitor())).rejects.toThrow();
      const calls = await Promise.allSettled(
        Array.from({ length: 9 }, () => reserveCall(db)),
      );
      expect(calls.filter((x) => x.status === "fulfilled")).toHaveLength(6);
    } finally {
      await drop();
    }
  },
  30000,
);
