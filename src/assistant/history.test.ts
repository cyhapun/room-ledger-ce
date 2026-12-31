import { randomBytes, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { invoices, meterReadings, rehearsals, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createVault } from "@/lib/vault";
import { converse } from "./history";

it("isolates threads, expires history and consumes the reviewed revision once", async () => {
  const db = await createTestDatabase();
  const vault = createVault(randomBytes(32).toString("base64"));
  for (const id of ["a", "b", "reader"])
    await db.insert(user).values({
      id,
      username: id,
      name: id,
      email: `${id}@example.invalid`,
      role: id === "reader" ? "user" : "admin",
    });
  const call = (input: unknown, owner = "a") =>
    converse(db, vault, owner, input);
  const id = randomUUID();
  const create = { id, revision: 0, event: { text: "Tạo hóa đơn P9" } };
  const confirm = { id, revision: 2, event: { button: "confirm" } };
  await expect(call(create, "reader")).rejects.toThrow();
  await expect(
    call({ ...create, event: { button: "confirm" } }),
  ).rejects.toThrow();
  await call(create);
  await expect(call(create)).rejects.toThrow();
  expect(await call({ list: true }, "b")).toHaveLength(0);
  const next = { id, revision: 1, event: { text: "12548" } };
  await expect(call(next, "b")).rejects.toThrow();
  let triedModel = false;
  await expect(
    converse(db, vault, "a", next, async () => {
      triedModel = true;
      throw Error("Provider unavailable");
    }),
  ).rejects.toThrow("Provider unavailable");
  expect(triedModel).toBe(true);
  expect((await call({ list: true }))[0].revision).toBe(1);
  const modelTurn = await converse(
    db,
    vault,
    "a",
    { ...next, event: { text: "chỉ số mới là 12548" } },
    async (_state, text) => {
      expect(text).toBe("chỉ số mới là 12548");
      return "12548";
    },
  );
  expect(modelTurn[0].turns.at(-1)?.question).toBe("chỉ số mới là 12548");
  const rows = await db.select().from(rehearsals);
  expect(rows[0].envelope).not.toContain("12548");
  await expect(call(next)).rejects.toThrow();
  await expect(call({ ...confirm, remove: true })).rejects.toThrow();
  const result = await call(confirm);
  expect(result[0].state.status).toBe("complete");
  await expect(call(confirm)).rejects.toThrow();
  expect(await db.select().from(invoices)).toHaveLength(0);
  expect(await db.select().from(meterReadings)).toHaveLength(0);
  const id2 = randomUUID();
  await call({ ...create, id: id2 });
  await expect(
    call({ id: id2, revision: 1, remove: true }, "b"),
  ).rejects.toThrow();
  const [copy] = await db
    .select()
    .from(rehearsals)
    .where(eq(rehearsals.id, id2));
  await db
    .update(rehearsals)
    .set({ envelope: rows[0].envelope })
    .where(eq(rehearsals.id, id2));
  await expect(call({ list: true })).rejects.toThrow("Invalid history binding");
  await db
    .update(rehearsals)
    .set({ envelope: copy.envelope })
    .where(eq(rehearsals.id, id2));
  await call({ id: id2, revision: 1, remove: true });
  await db
    .update(rehearsals)
    .set({ createdAt: sql`now()-interval '30 days'` })
    .where(eq(rehearsals.id, id));
  expect(await call({ list: true })).toHaveLength(0);
  expect(await db.select().from(rehearsals)).toHaveLength(0);
  await db.$client.close();
});

it("locks comparison mode per thread and keeps its text out of protected history", async () => {
  const db = await createTestDatabase();
  try {
    const vault = createVault(randomBytes(32).toString("base64"));
    const owner = "privacy-editor";
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      email: "privacy@example.invalid",
      role: "admin",
    });
    const comparison = {
      id: randomUUID(),
      revision: 0,
      privacy: false,
      event: { text: "Thử gửi nguyên văn" },
    };
    const model = async () => ({ answer: "Đã nhận" });
    const threads = await converse(db, vault, owner, comparison, model, true);
    expect(threads[0].privacy).toBe(false);
    await expect(
      converse(
        db,
        vault,
        owner,
        { ...comparison, revision: 1, privacy: true },
        model,
        true,
      ),
    ).rejects.toThrow("mới");
    const protectedThreads = await converse(
      db,
      vault,
      owner,
      { id: randomUUID(), revision: 0, event: { text: "Thử gửi [Đã che]" } },
      async (_state, text, recent) => {
        expect(text).toBe("Thử gửi [Đã che]");
        expect(recent).toEqual([]);
        return model();
      },
      true,
    );
    expect(protectedThreads[0].privacy).toBe(true);
  } finally {
    await db.$client.close();
  }
});
