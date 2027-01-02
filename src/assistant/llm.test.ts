import { expect, it, vi } from "vitest";
import type { Database } from "@/db/client";
import { agentTurn, Overloaded } from "./llm";
import { start, step } from "./workflow";

const db = {} as Database;
const result = (...parts: object[]) =>
  Response.json({
    candidates: [{ finishReason: "STOP", content: { role: "model", parts } }],
  });
const call = (name: string, args: object) => ({ functionCall: { name, args } });
const prior = step(start, { text: "lập hóa đơn phòng 9" }, 1000);
it("keeps Vietnamese and numbers and sends only four recent exchanges", async () => {
  const message = "tôi muốn tìm các phòng chưa thanh toán á";
  const recent = Array.from({ length: 5 }, (_, i) => ({
    question: `P${i + 1}`,
    answer: "Tháng 1 á",
  }));
  const answer = await agentTurn(
    db,
    "fake",
    start,
    message,
    recent,
    vi.fn(),
    async (_, init) => {
      const body = JSON.parse(String(init?.body));
      const context = JSON.parse(body.contents[0].parts[0].text);
      expect(context.message).toBe(message);
      expect(context.recent).toEqual(recent.slice(1));
      return result({ text: "Bạn muốn xem kỳ nào?" });
    },
  );
  expect(answer).toMatchObject({ answer: "Bạn muốn xem kỳ nào?" });
});
it("preserves corrections and dotted readings while rejecting made-up values", async () => {
  for (const index of ["12333", "12.548"]) {
    const proposal = await agentTurn(
      db,
      "fake",
      prior,
      `tui nhầm á, ${index}`,
      [],
      vi.fn(),
      async () => result(call("prepare_invoice", { room: 9, index })),
    );
    if ("answer" in proposal) throw Error("Expected a proposal");
    expect(
      step(prior, { text: index }, 1001, undefined, true, proposal).status,
    ).toBe(index === "12333" ? "falling" : "meterFormat");
  }
  await expect(
    agentTurn(db, "fake", prior, "12333", [], vi.fn(), async () =>
      result(call("prepare_invoice", { room: 9, index: "12548" })),
    ),
  ).rejects.toThrow();
});
it("passes a guidance result and original signature back to Gemini", async () => {
  const quota = vi.fn();
  const reply = await agentTurn(
    db,
    "fake",
    start,
    "tạo hóa đơn",
    [],
    quota,
    async (_, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.contents.length === 1)
        return result({
          ...call("search_guidance", { topic: "invoice" }),
          thoughtSignature: "signed",
        });
      expect(body.contents[1].parts[0].thoughtSignature).toBe("signed");
      expect(
        body.contents[2].parts[0].functionResponse.response.rules.length,
      ).toBeGreaterThan(0);
      return result({ text: "Phòng nào?" });
    },
  );
  expect(reply).toMatchObject({ answer: "Phòng nào?" });
  expect(quota).toHaveBeenCalledTimes(2);
});
it("rejects unknown tools, writes, invalid fields and incomplete responses", async () => {
  for (const part of [
    call("confirm", {}),
    call("prepare_invoice", { room: 9, confirm: true }),
    call("list_invoices", { sql: "x" }),
    {},
  ]) {
    await expect(
      agentTurn(db, "fake", prior, "ok", [], vi.fn(), async () => result(part)),
    ).rejects.toThrow();
  }
});
it("distinguishes upstream failures", async () => {
  for (const [status, msg] of [
    [403, "truy cập"],
    [429, "giới hạn"],
    [503, "tạm thời"],
    [400, "chấp nhận"],
  ] as const)
    await expect(
      agentTurn(
        db,
        "fake",
        prior,
        "ok",
        [],
        vi.fn(),
        async () => new Response(null, { status }),
      ),
    ).rejects.toThrow(msg);
});

it("extracts a first-turn title and reports the actual tool without exposing its arguments", async () => {
  const progress = vi.fn();
  const response = await agentTurn(
    db,
    "fake",
    start,
    "Lập hóa đơn phòng 8",
    [],
    vi.fn(),
    async () =>
      result(call("prepare_invoice", { room: 8, title: "Hóa đơn phòng 8" })),
    progress,
    true,
  );
  expect(response).toMatchObject({
    room: 8,
    title: "Hóa đơn phòng 8",
    mode: "invoice",
  });
  expect(progress.mock.calls).toEqual([["Kiểm tra kỳ và hóa đơn"]]);
  const direct = await agentTurn(
    db,
    "fake",
    start,
    "bạn giúp gì?",
    [],
    vi.fn(),
    async () =>
      result({ text: "TITLE: Khám phá trợ lý\nTôi có thể ghi điện." }),
    progress,
    true,
  );
  expect(direct).toMatchObject({
    title: "Khám phá trợ lý",
    answer: "Tôi có thể ghi điện.",
  });
});
it("marks only provider 503 as automatically retryable", async () => {
  for (const code of [429, 500, 503]) {
    const promise = agentTurn(
      db,
      "fake",
      start,
      "P8",
      [],
      vi.fn(),
      async () => new Response(null, { status: code }),
    );

    if (code === 503) await expect(promise).rejects.toBeInstanceOf(Overloaded);
    else await expect(promise).rejects.not.toBeInstanceOf(Overloaded);
  }
});

it("passes only public reference aliases and binds the draft to the selected room", async () => {
  const alias = "@ref_0_1";
  const resolved = await agentTurn(
    db,
    "fake",
    start,
    `Ghi điện ${alias} là 12548`,
    [],
    vi.fn(),
    async (_, init) => {
      const body = JSON.parse(String(init?.body));
      const context = JSON.parse(body.contents[0].parts[0].text);
      expect(context.references).toEqual([{ alias, kind: "tenant" }]);
      expect(context.message).toBe(`Ghi điện ${alias} là 12548`);
      return result(
        call("prepare_meter_reading", {
          reference: alias,
          index: "12548",
          room: 4,
        }),
      );
    },
    undefined,
    false,
    [{ alias, kind: "tenant", room: 9, contractId: "internal-only" }],
  );
  expect(resolved).toMatchObject({ room: 9, index: 12548, mode: "meter" });
});

it("does not accept a reference number as a meter reading", async () => {
  const alias = "@ref_0_1";
  await expect(
    agentTurn(
      db,
      "fake",
      start,
      `Ghi điện ${alias}`,
      [],
      vi.fn(),
      async () =>
        result(call("prepare_meter_reading", { reference: alias, index: "1" })),
      undefined,
      false,
      [{ alias, kind: "room", room: 9 }],
    ),
  ).rejects.toThrow();
});

it("projects each V2 provider round and resolves only issued references on display", async ({
  onTestFinished,
}) => {
  // Exercise the month boundary where today's public date contains the private period.
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  vi.setSystemTime(new Date("2026-12-31T17:00:00Z"));
  const { ReferenceRegistry } = await import("./reference-registry");
  const registry = new ReferenceRegistry({
    owner: "synthetic-user",
    threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
    revision: 0,
    expiresAt: Date.now() + 60000,
  });
  const safeDraft = { ...prior, period: "2027-01", index: 88776 };
  const synthetic = {
    select: () => ({
      from: () => ({
        innerJoin: () => ({
          where: async () => [],
        }),
      }),
    }),
  } as unknown as Database;
  const requests: string[] = [];
  let sentRoom = "";
  const response = await agentTurn(
    synthetic,
    "fake",
    safeDraft,
    "xem phòng @ref_0_1",
    [],
    vi.fn(),
    async (_, init) => {
      const body = JSON.parse(String(init?.body));
      requests.push(String(init?.body));
      const context = JSON.parse(body.contents[0].parts[0].text);
      if (body.contents.length === 1) {
        sentRoom = context.message.match(/\[ROOM_[a-f0-9]+\]/)[0];
        return result(
          { text: "should not replay" },
          { ...call("get_room", { room: sentRoom }), thoughtSignature: "sig" },
        );
      }
      return result({
        text: `Phòng ${sentRoom} [MONEY_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa]`,
      });
    },
    undefined,
    false,
    [{ alias: "@ref_0_1", kind: "room", room: 9 }],
    { registry, structured: { index: "88776", period: "2027-01" } },
  );
  // Assert outside the transport so assertion failures are not wrapped as network errors.
  expect(requests).toHaveLength(2);
  for (const request of requests) {
    const body = JSON.parse(request);
    const part = body.contents[0].parts[0];
    const { date, ...context } = JSON.parse(part.text);
    expect(date).toBe("2027-01-01");
    expect(context.current.period).toMatch(/^\[PERIOD_/);
    expect(context.input.period).toMatch(/^\[PERIOD_/);
    expect(context.input.index).toMatch(/^\[READING_/);
    part.text = JSON.stringify(context);
    expect(JSON.stringify(body)).not.toContain("2027-01");
    expect(request).not.toContain("88776");
    expect(request).not.toContain("should not replay");
  }
  const followUp = JSON.parse(requests[1]);
  expect(followUp.contents[1].parts).toHaveLength(1);
  expect(followUp.contents[1].parts[0].thoughtSignature).toBe("sig");
  expect(followUp.contents[2].parts[0].functionResponse.response).toEqual({
    active: false,
  });
  expect(response).toMatchObject({ answer: "Phòng 9 [Không có dữ liệu]" });
  expect(response.providerExchange?.answer).toContain(sentRoom);
  expect(response.providerExchange?.question).not.toContain("88776");
});

it("rejects V2 literal tool arguments and accepts an explicit reading as draft input", async () => {
  const { ReferenceRegistry } = await import("./reference-registry");
  const registry = new ReferenceRegistry({
    owner: "synthetic-user",
    threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
    revision: 4,
    expiresAt: Date.now() + 60000,
  });
  const privateTurn = { registry, structured: { index: "12345" } };
  await expect(
    agentTurn(
      db,
      "fake",
      prior,
      "ghi điện",
      [],
      vi.fn(),
      async () => result(call("prepare_invoice", { room: 9, index: "12345" })),
      undefined,
      false,
      [],
      privateTurn,
    ),
  ).rejects.toThrow();
  const proposal = await agentTurn(
    db,
    "fake",
    prior,
    "ghi điện",
    [],
    vi.fn(),
    async (_, init) => {
      const wire = JSON.parse(String(init?.body));
      const context = JSON.parse(wire.contents[0].parts[0].text);
      return result(
        call("prepare_invoice", {
          room: context.current.room,
          index: context.input.index,
        }),
      );
    },
    undefined,
    false,
    [],
    privateTurn,
  );
  expect(proposal).toMatchObject({ room: 9, index: 12345 });
});

it.each([false, true])(
  "gives hybrid one retry without replaying rejected tool calls (multiple=%s)",
  async (multiple) => {
    const { ReferenceRegistry } = await import("./reference-registry");
    const registry = new ReferenceRegistry({
      owner: "synthetic-user",
      threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
      revision: 4,
      expiresAt: Date.now() + 60000,
    });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        result(
          call("prepare_meter_reading", {
            room: "raw-input-identifier",
            index: "2111",
          }),
          ...(multiple ? [call("search_guidance", { topic: "reading" })] : []),
        ),
      )
      .mockImplementationOnce(async (_, init) => {
        const payload = String(init?.body);
        expect(payload).not.toContain("raw-input-identifier");
        const body = JSON.parse(payload);
        const context = JSON.parse(body.contents[0].parts[0].text);
        return result(
          call("prepare_meter_reading", {
            room: context.current.room,
            index: "2111",
          }),
        );
      });
    const proposal = await agentTurn(
      db,
      "fake",
      prior,
      "Sửa lại 2111",
      [],
      vi.fn(),
      fetcher,
      undefined,
      false,
      [],
      { registry, hybrid: true },
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(proposal).toMatchObject({ index: 2111, room: 9 });
  },
);

it("returns the verified invoice list when hybrid Gemini repeats the same lookup", async () => {
  const { createTestDatabase } = await import("@/db/testing");
  const { ReferenceRegistry } = await import("./reference-registry");
  const database = await createTestDatabase();
  try {
    const registry = new ReferenceRegistry({
      owner: "synthetic-user",
      threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
      revision: 0,
      expiresAt: Date.now() + 60000,
    });
    const transport = vi.fn<typeof fetch>(async () =>
      result(call("list_invoices", { period: "2027-01" })),
    );
    const answer = await agentTurn(
      database,
      "mock",
      start,
      "Xem hóa đơn tháng 1",
      [],
      vi.fn(),
      transport,
      undefined,
      true,
      [],
      { registry, hybrid: true },
    );
    expect(transport).toHaveBeenCalledTimes(2);
    expect(answer).toMatchObject({
      answer: "Mình không tìm thấy hóa đơn phù hợp.",
      list: { filter: { period: "2027-01" }, count: 0, rows: [] },
    });
  } finally {
    await database.$client.close();
  }
});

it("does not show a confirmation instruction from a text-only reply", async () => {
  const reply = await agentTurn(
    db,
    "fake",
    start,
    "Lập hóa đơn phòng 8 và phòng 9",
    [],
    vi.fn(),
    async () =>
      result({ text: "Tôi đã chuẩn bị hóa đơn. Hãy bấm nút xác nhận." }),
  );
  expect(reply).toMatchObject({
    answer: expect.stringContaining("Chưa có bản nháp sẵn sàng"),
  });
});
