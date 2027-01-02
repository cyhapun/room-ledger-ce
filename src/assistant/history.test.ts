import { randomBytes, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { invoices, meterReadings, rehearsals, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createVault } from "@/lib/vault";
import { chatPrivacy, converse } from "./history";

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

it("persists V2 references and provider history without returning either to the client", async () => {
  const db = await createTestDatabase();
  try {
    const vault = createVault(randomBytes(32).toString("base64"));
    const owner = "private-v2-editor";
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      email: "v2@example.invalid",
      role: "admin",
    });
    const id = randomUUID();
    const initial = {
      id,
      revision: 0,
      privacy: "v2",
      event: { text: "Xem tiền phòng" },
    };
    let token = "";
    const [created] = await converse(
      db,
      vault,
      owner,
      initial,
      async (_state, _text, recent, _first, _references, privateTurn) => {
        expect(recent).toEqual([]);
        token =
          privateTurn?.registry.issue({
            kind: "MONEY",
            source: "synthetic-bill",
            version: "1",
            purpose: "rent",
            value: 969696,
          }) ?? "";
        expect(token).toMatch(/^\[MONEY_/);
        return {
          answer: "969.696",
          providerExchange: { question: "Xem tiền phòng", answer: token },
        };
      },
      true,
    );
    expect(created.turns[0].answer).toBe("969.696");
    expect(JSON.stringify(created)).not.toContain(token);
    expect(created).not.toHaveProperty("registry");
    const [row] = await db
      .select()
      .from(rehearsals)
      .where(eq(rehearsals.id, id));
    expect(row.envelope).not.toContain(token);
    await expect(
      converse(
        db,
        vault,
        owner,
        { ...initial, revision: 1, privacy: true },
        async () => ({ answer: "unused" }),
        true,
      ),
    ).rejects.toThrow("mới");
    const [updated] = await converse(
      db,
      vault,
      owner,
      { ...initial, revision: 1 },
      async (_state, _text, recent, _first, _references, privateTurn) => {
        expect(recent).toEqual([{ question: "Xem tiền phòng", answer: token }]);
        expect(
          await privateTurn?.registry.resolveDisplay(token, () => true),
        ).toBe(969696);
        return { answer: "Đã kiểm tra" };
      },
      true,
    );
    await converse(db, vault, owner, {
      id,
      revision: updated.revision,
      remove: true,
    });
    expect(
      await db.select().from(rehearsals).where(eq(rehearsals.id, id)),
    ).toHaveLength(0);
  } finally {
    await db.$client.close();
  }
});

it("checks the chat limit before using a Gemini request", async () => {
  const db = await createTestDatabase();
  try {
    const owner = "synthetic-full-history";
    const vault = createVault(randomBytes(32).toString("base64"));
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      email: "full-history@example.invalid",
      role: "admin",
    });
    const create = () => ({
      id: randomUUID(),
      revision: 0,
      privacy: "v1.5",
      event: { text: "Xem hóa đơn mẫu" },
    });
    let providerCalls = 0;
    const respond = async () => {
      providerCalls++;
      return { answer: "Hóa đơn mẫu" };
    };
    const first = create();
    await converse(db, vault, owner, first, respond, true);
    for (let i = 1; i < 20; i++)
      await converse(db, vault, owner, create(), respond, true);
    const extra = create();
    await expect(
      converse(db, vault, owner, extra, respond, true),
    ).rejects.toThrow("20 cuộc trò chuyện");
    expect(providerCalls).toBe(20);
    await converse(
      db,
      vault,
      owner,
      { id: first.id, revision: 1, remove: true },
      respond,
      true,
    );
    await converse(db, vault, owner, extra, respond, true);
    expect(providerCalls).toBe(21);
  } finally {
    await db.$client.close();
  }
});

it("keeps the most recent invoice lookup after a side question without returning it as private state", async () => {
  const db = await createTestDatabase();
  try {
    const owner = "synthetic-lookup-history";
    const vault = createVault(randomBytes(32).toString("base64"));
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      email: "lookup-history@example.invalid",
      role: "admin",
    });
    const id = randomUUID();
    for (const [revision, room] of [9, 5, undefined, undefined].entries()) {
      const [current] = await converse(
        db,
        vault,
        owner,
        {
          id,
          revision,
          privacy: "v1.5",
          event: { text: "Tra cứu hóa đơn mẫu" },
        },
        async (context) => {
          expect(context.lastInvoiceLookup?.room).toBe(
            [undefined, 9, 5, 5][revision],
          );
          return {
            answer: "Đã nhận",
            list: room
              ? {
                  filter: { room, period: "2027-01" },
                  count: 0,
                  totalDue: 0,
                  rows: [],
                }
              : undefined,
          };
        },
        true,
      );
      expect(current).not.toHaveProperty("lastInvoiceLookup");
      if (!room) expect(current.state.list).toBeUndefined();
    }
  } finally {
    await db.$client.close();
  }
});

it("enforces fixed V1.5 even when the mode is omitted or tampered with", () => {
  expect(chatPrivacy(undefined, undefined, "v1.5")).toBe("v1.5");
  expect(chatPrivacy({ privacy: "v1.5" }, undefined, "v1.5")).toBe("v1.5");
  for (const mode of [false, true, "v2"] as const) {
    expect(() => chatPrivacy(undefined, mode, "v1.5")).toThrow();
    expect(() => chatPrivacy({ privacy: mode }, undefined, "v1.5")).toThrow();
  }
});

it("answers typed confirmation without the model or a ledger write when no draft exists", async () => {
  const db = await createTestDatabase();
  try {
    const vault = createVault(randomBytes(32).toString("base64"));
    const owner = "confirmation-admin";
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      role: "admin",
      email: "confirmation@example.invalid",
    });
    const id = randomUUID();
    const consult = async () => {
      throw Error("Typed confirmation must not call the model");
    };
    const [thread] = await converse(
      db,
      vault,
      owner,
      { id, revision: 0, event: { text: "xác nhận" } },
      consult,
      true,
    );
    expect(thread.state.actions).toEqual([]);
    expect(thread.state.message).toContain("Chưa có bản nháp");
    expect(await db.select().from(invoices)).toHaveLength(0);
    expect(await db.select().from(meterReadings)).toHaveLength(0);
  } finally {
    await db.$client.close();
  }
});
