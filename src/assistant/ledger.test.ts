import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { auditLog, rooms, tariffs, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { recordPayment } from "@/domain/billing/payments";
import { addMonths, periodOf } from "@/domain/billing/period";
import { contractInvoices, contractReadings } from "@/domain/billing/queries";
import { actor, addContract, payment } from "@/domain/billing/testing";
import { today } from "@/lib/dates";
import { createVault } from "@/lib/vault";
import { converse } from "./history";
import { ledgerContext } from "./ledger";
import { listBills } from "./tools";
import { fixture, start, step } from "./workflow";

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
    const interrupted = randomUUID();
    async function turn(
      revision: number,
      text: string,
      reply: import("./llm").Answer | import("./workflow").Proposal,
    ) {
      return (
        await converse(
          db,
          vault,
          owner[0].id,
          { id: interrupted, revision, event: { text } },
          async (state) => {
            if (revision === 3)
              expect(state).toMatchObject({
                room: 9,
                status: "falling",
                period: current,
              });
            return reply;
          },
          true,
        )
      )[0];
    }
    await turn(0, "Tạo hóa đơn phòng 9", { room: 9, mode: "invoice" });
    expect((await turn(1, "111", { room: 9, index: 111 })).state.status).toBe(
      "falling",
    );
    const aside = await turn(2, "Bạn giúp được gì?", {
      answer: "Tra cứu hóa đơn.",
    });
    expect(aside.state.actions).toEqual([]);
    const resumed = await turn(3, "à nhầm 1040", { room: 9, index: 1040 });
    expect(resumed.state).toMatchObject({
      room: 9,
      period: current,
      index: 1040,
      status: "preview",
    });
    await turn(4, "Bạn giúp được gì?", { answer: "Tra cứu hóa đơn." });
    const restored = await turn(5, "xác nhận", {
      answer: "This model reply must not be used.",
    });
    expect(restored.state.status).toBe("preview");
    expect(restored.state.actions).toContain("confirm");
    expect(await contractReadings(db, contract.id)).toHaveLength(0);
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
    const continued = (await send(id, 4, { text: "lập hóa đơn p9" }))[0];
    expect(continued.id).toBe(id);
    expect(continued.turns).toHaveLength(5);
    expect(continued.state.draft?.total).toBe(2190000);
    const chat = await converse(
      db,
      vault,
      owner[0].id,
      { id, revision: 5, event: { text: "Bạn giúp được gì?" } },
      async (_, text, recent) => {
        expect(text).toBe("Bạn giúp được gì?");
        expect(recent).toEqual([]);
        return { answer: "Tra cứu hóa đơn." };
      },
      true,
    );
    expect(chat[0].state.actions).toEqual([]);
    await expect(send(id, 6, { button: "confirm" })).rejects.toThrow();
    await converse(
      db,
      vault,
      owner[0].id,
      { id, revision: 6, event: { text: "Còn gì nữa?" } },
      async (_, __, recent) => {
        expect(recent).toEqual([
          { question: "Bạn giúp được gì?", answer: "Tra cứu hóa đơn." },
        ]);
        return { answer: "Ghi điện." };
      },
      true,
    );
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
      (await send(randomUUID(), 0, { text: "Tạo hóa đơn P9" }))[0].state.link,
    ).toContain("/invoices/");
    expect(
      await db.select().from(auditLog).where(eq(auditLog.source, "assistant")),
    ).toHaveLength(2);
  } finally {
    await db.$client.close();
  }
});

it("shows December and January and follows up in the same room", async () => {
  const db = await createTestDatabase();
  try {
    const contract = await addContract(db, { startDate: "2026-12-01" });
    await db
      .update(rooms)
      .set({ number: "5" })
      .where(eq(rooms.id, contract.roomId));
    await db.insert(tariffs).values({
      roomId: contract.roomId,
      effectiveFrom: "2026-12-01",
      electricityPrice: 3500,
      waterFee: 50000,
    });
    const dec = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2026-12",
    });
    await recordPayment(db, actor, payment(dec.id, 2050000));
    const jan = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2027-01",
      reading: { currentIndex: 1040 },
    });
    const open = await listBills(db, { status: "open" });
    expect(open.rows.map((row) => row.id)).toEqual([jan.id]);
    expect(open.totalDue).toBe(2190000);
    await recordPayment(db, actor, payment(jan.id, 100000));
    const partial = await listBills(db, {
      status: "partial",
      period: "2027-01",
    });
    expect(partial.totalDue).toBe(2090000);
    expect((await listBills(db, { status: "open", room: 5 })).rows).toEqual(
      partial.rows,
    );
    expect((await listBills(db, { status: "open", room: 4 })).count).toBe(0);
    const lookup = await ledgerContext(db, 5, "2026-12-31");
    const first = step(
      start,
      { text: "Tạo hóa đơn phòng 5" },
      1000,
      () => lookup,
      true,
    );
    expect(first.message).toContain("12/2026 đã thanh toán");
    expect(first.message).toContain("01/2027 đã thu một phần");
    const january = await ledgerContext(db, 5, "2026-12-31", "01");
    const follow = step(
      first,
      { text: "tháng 1" },
      2000,
      (_, period) => {
        expect(period).toBe("01");
        return january;
      },
      true,
    );
    expect(follow.room).toBe(5);
    expect(follow.link).toBe(`/invoices/${jan.id}`);
    expect(follow.actions).not.toContain("confirm");
    expect(
      (await ledgerContext(db, 5, "2026-12-31", "01")).existingInvoiceId,
    ).toBe(jan.id);
    expect(
      (await ledgerContext(db, 5, "2027-01-01", "12")).existingInvoiceId,
    ).toBe(dec.id);
  } finally {
    await db.$client.close();
  }
});

it("discards approvals and readings when changing rooms or periods", () => {
  const old = step(start, { text: "lập hóa đơn p9 12548" }, 1, fixture, true);
  expect(old.status).toBe("preview");
  for (const text of ["p8", "tháng 2/2027"]) {
    const next = step(old, { text }, 2, fixture, true);
    expect(next.status).toBe("reading");
    expect(next.index).toBeUndefined();
    expect(step(next, { button: "confirm" }, 3, fixture, true).status).not.toBe(
      "complete",
    );
  }
});

it("keeps two scoped invoice results when the model contradicts the ledger", async () => {
  const db = await createTestDatabase();
  try {
    const { agentTurn } = await import("./llm");
    const { ReferenceRegistry } = await import("./reference-registry");
    const current = periodOf(today());
    const options = [];
    for (const [room, rent] of [
      [71, 120000],
      [72, 80000],
    ] as const) {
      const contract = await addContract(db, {
        startDate: `${current}-01`,
        rent,
      });
      await db
        .update(rooms)
        .set({ number: String(room) })
        .where(eq(rooms.id, contract.roomId));
      await issueMonthlyInvoice(db, actor, {
        contractId: contract.id,
        period: current,
      });
      options.push({
        kind: "room" as const,
        room,
        id: contract.roomId,
        label: `Phòng ${room}`,
      });
    }
    const targets = options.map(({ room, id, kind }, i) => ({
      room,
      kind,
      entityId: id,
      alias: `@ref_1_${i}`,
    }));
    const registry = new ReferenceRegistry({
      owner: "synthetic-editor",
      threadId: randomUUID(),
      revision: 0,
      expiresAt: Date.now() + 60000,
    });
    let round = 0;
    const result = await agentTurn(
      db,
      "mock",
      start,
      "Kiểm tra @ref_1_0 và @ref_1_1",
      [],
      () => {},
      async (_, init) => {
        const body = JSON.parse(String(init?.body));
        const context = JSON.parse(body.contents[0].parts[0].text);
        const parts =
          round < 2
            ? [
                {
                  functionCall: {
                    name: "list_invoices",
                    args: {
                      room: context.references[1 - round].reference,
                      period: current,
                    },
                  },
                },
              ]
            : [{ text: "Không có hóa đơn. Hãy bấm nút xác nhận để lập." }];
        round++;
        return Response.json({
          candidates: [
            { finishReason: "STOP", content: { role: "model", parts } },
          ],
        });
      },
      undefined,
      false,
      targets,
      { registry, options, hybrid: true },
    );
    expect(result).toMatchObject({
      answer: expect.stringContaining("đã tìm thấy"),
      lists: [
        {
          filter: { room: 72, period: current },
          count: 1,
          rows: [{ room: "72" }],
        },
        {
          filter: { room: 71, period: current },
          count: 1,
          rows: [{ room: "71" }],
        },
      ],
    });
  } finally {
    await db.$client.close();
  }
});

it("quotes electricity using billing calculations without writing a draft", async () => {
  const db = await createTestDatabase();
  try {
    const { executeTool } = await import("./tools");
    const current = periodOf(today());
    const previous = addMonths(current, -1);
    const contract = await addContract(db, { startDate: `${previous}-01` });
    await db
      .update(rooms)
      .set({ number: "71" })
      .where(eq(rooms.id, contract.roomId));
    await db.insert(tariffs).values({
      roomId: contract.roomId,
      effectiveFrom: `${previous}-01`,
      electricityPrice: 2000,
      waterFee: 0,
    });
    await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: previous,
    });
    const args = { room: 71, period: current, index: "1060" };
    const result = await executeTool(
      db,
      "quote_electricity",
      args,
      start,
      "1060",
      today(),
    );
    expect(result).toEqual({
      data: { period: current, usage: 60, amount: 120000, issued: false },
    });
    expect(await contractReadings(db, contract.id)).toHaveLength(0);
    expect(await contractInvoices(db, contract.id)).toHaveLength(1);
  } finally {
    await db.$client.close();
  }
});
