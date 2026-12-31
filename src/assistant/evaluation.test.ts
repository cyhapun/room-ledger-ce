import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { invoices, meterReadings, rooms, tariffs, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { addMonths, periodOf } from "@/domain/billing/period";
import { actor, addContract } from "@/domain/billing/testing";
import { today } from "@/lib/dates";
import { createVault } from "@/lib/vault";
import { converse } from "./history";
import { agentTurn, GeminiError, Overloaded, RateLimited } from "./llm";

for (const privacy of [false, true, "v1.5", "v2"] as const) {
  it(`rejects failed calls and stale revisions under privacy ${privacy}`, async () => {
    const db = await createTestDatabase();
    try {
      const vault = createVault(randomBytes(32).toString("base64"));
      const owner = "synthetic-editor";
      await db.insert(user).values({
        id: owner,
        username: owner,
        name: owner,
        email: "editor@example.invalid",
        role: "admin",
      });
      const id = randomUUID();
      const command = {
        id,
        revision: 0,
        privacy,
        event: { text: "Xem hóa đơn" },
      };
      const list = () => converse(db, vault, owner, { list: true });
      for (const [failure, expected] of [
        [503, Overloaded],
        [429, RateLimited],
        ["timeout", GeminiError],
        ["disconnect", GeminiError],
      ] as const) {
        const transport = vi.fn(async () => {
          if (typeof failure === "number")
            return new Response(null, { status: failure });
          if (failure === "timeout")
            throw new DOMException("Timeout", "TimeoutError");
          throw new TypeError("Disconnected");
        });
        await expect(
          converse(
            db,
            vault,
            owner,
            command,
            async (state, message, recent, first, _refs, privateTurn) =>
              agentTurn(
                db,
                "mock",
                state,
                message,
                recent,
                vi.fn(),
                transport,
                undefined,
                first,
                [],
                privateTurn,
              ),
            true,
          ),
        ).rejects.toBeInstanceOf(expected);
        expect(transport).toHaveBeenCalledTimes(1);
        expect(await list()).toHaveLength(0);
      }
      const respond = vi.fn(async () => ({ answer: "Đã nhận" }));
      await converse(db, vault, owner, command, respond, true);
      await expect(
        converse(db, vault, owner, command, respond, true),
      ).rejects.toThrow("Phiên");
      expect(respond).toHaveBeenCalledTimes(1);
      for (let attempt = 0; attempt < 2; attempt++)
        await expect(
          converse(
            db,
            vault,
            owner,
            { id, revision: 1, event: { button: "confirm" } },
            undefined,
            true,
          ),
        ).rejects.toThrow("Phiên");
      expect((await list())[0].revision).toBe(1);
      expect(await db.select().from(invoices)).toHaveLength(0);
      expect(await db.select().from(meterReadings)).toHaveLength(0);
    } finally {
      await db.$client.close();
    }
  });
}

it("resumes corrections after side questions over five to ten turns", async () => {
  const db = await createTestDatabase();
  try {
    const owner = "synthetic-editor";
    const vault = createVault(randomBytes(32).toString("base64"));
    await db.insert(user).values({
      id: owner,
      username: owner,
      name: owner,
      email: "editor@example.invalid",
      role: "admin",
    });
    const period = periodOf(today()),
      previous = addMonths(period, -1);
    const contract = await addContract(db, {
      startDate: `${previous}-01`,
      startMeterIndex: 2066,
    });
    await db
      .update(rooms)
      .set({ number: "8" })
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
    for (const privacy of [false, true, "v1.5", "v2"] as const) {
      const id = randomUUID();
      for (const [revision, index] of [
        "1111",
        undefined,
        "2111",
        "2120",
        "2125",
        ...(privacy === "v1.5"
          ? [undefined, "2126", undefined, "2127", "2128"]
          : []),
      ].entries()) {
        const first = revision === 0;
        const structured =
          privacy === "v2"
            ? { index, period: first ? period : undefined }
            : undefined;
        const text = index
          ? (first
              ? privacy
                ? "Ghi điện @ref_0_1"
                : "Ghi điện phòng 8"
              : "Sửa lại") + (structured ? "" : ` ${index}`)
          : "Bạn làm được gì?";
        const [thread] = await converse(
          db,
          vault,
          owner,
          {
            id,
            revision,
            privacy,
            structured,
            event: { text },
            references:
              privacy && first
                ? [{ id: contract.roomId, alias: "@ref_0_1", kind: "room" }]
                : [],
          },
          async (state, message, recent, initial, _refs, privateTurn) => {
            expect(recent).toHaveLength(revision);
            if (!first)
              expect(state).toMatchObject({ room: 8, period, mode: "meter" });
            return agentTurn(
              db,
              "mock",
              state,
              message,
              recent,
              vi.fn(),
              async (_, init) => {
                const context = JSON.parse(
                  JSON.parse(String(init?.body)).contents[0].parts[0].text,
                );
                if (privateTurn && !privateTurn.hybrid) {
                  const wire = JSON.stringify(context).replace(
                    /\[[A-Z]+_[a-f0-9]{32}\]/g,
                    "",
                  );
                  expect(wire).not.toMatch(/\b(1111|2111|2120|2125|2066)\b/);
                }
                const room = privateTurn
                  ? first
                    ? context.message.match(/\[ROOM_[a-f0-9]+\]/)[0]
                    : context.current.room
                  : 8;
                const args = {
                  ...(privacy === true && first
                    ? { reference: "@ref_0_1" }
                    : { room }),
                  period:
                    privateTurn && !privateTurn.hybrid
                      ? (context.input.period ?? context.current.period)
                      : period,
                  index:
                    privateTurn && !privateTurn.hybrid
                      ? context.input.index
                      : index,
                };
                const part = index
                  ? { functionCall: { name: "prepare_meter_reading", args } }
                  : { text: "Tôi giúp ghi điện." };
                return Response.json({
                  candidates: [
                    { finishReason: "STOP", content: { parts: [part] } },
                  ],
                });
              },
              undefined,
              initial,
              privacy ? [{ alias: "@ref_0_1", kind: "room", room: 8 }] : [],
              privateTurn,
            );
          },
          true,
        );
        if (index)
          expect(thread.state).toMatchObject({
            room: 8,
            period,
            index: Number(index),
            status: first ? "falling" : "preview",
          });
        else expect(thread.suspended?.room).toBe(8);
      }
    }
    expect(await db.select().from(meterReadings)).toHaveLength(0);
  } finally {
    await db.$client.close();
  }
});
