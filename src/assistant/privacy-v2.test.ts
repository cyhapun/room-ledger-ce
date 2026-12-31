import { expect, it } from "vitest";
import { privateConversation } from "./privacy-v2";
import { ReferenceRegistry } from "./reference-registry";
import { start } from "./workflow";

it("keeps invoice, contract, tariff and meter values out of tool results sent to Gemini", async () => {
  const registry = new ReferenceRegistry({
    owner: "synthetic-owner",
    threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
    revision: 0,
    expiresAt: Date.now() + 60000,
  });
  const session = privateConversation(
    { registry },
    start,
    "Tra cứu",
    [],
    [],
    "2027-01-01",
  );
  const list = session.project(
    "list_invoices",
    {
      data: {},
      list: {
        filter: { room: 8, period: "2026-11", status: "open" },
        count: 42,
        totalDue: 999333,
        rows: [
          {
            id: "synthetic-invoice-id",
            room: "8",
            period: "2026-11",
            status: "partial",
            due: 999333,
            total: 999444,
            paid: 111,
            moved: 0,
          },
        ],
      },
    },
    {},
  );
  const room = session.project(
    "get_room",
    {
      data: {
        start: "2026-07-14",
        rent: 999777,
        electricityPrice: 8881,
        waterFee: 8882,
      },
      contractId: "synthetic-contract-id",
    },
    { room: 8 },
  );
  const meter = session.project(
    "get_meter_readings",
    {
      data: {
        contractStartIndex: 66554,
        readings: [
          { period: "2026-11", previousIndex: 66700, index: 66775, usage: 75 },
        ],
      },
    },
    { room: 8 },
  );
  if (!("readings" in meter) || !meter.readings)
    throw Error("Expected meter values");
  expect(await session.display(meter.readings[0].previousIndex)).toBe("66.700");
  expect(await session.display(meter.readings[0].usage ?? "")).toBe("75");
  const outbound = JSON.stringify([list, room, meter]);
  for (const value of [
    "2026-11",
    "2026-07-14",
    "999333",
    "999444",
    "999777",
    "8881",
    "8882",
    "66554",
    "66700",
    "66775",
    "synthetic-invoice-id",
    "synthetic-contract-id",
  ]) {
    // Opaque random ids may happen to include short decimal sequences.
    expect(outbound.replace(/\[[A-Z]+_[a-f0-9]{32}\]/g, "")).not.toContain(
      value,
    );
  }
  expect(list).toMatchObject({ hasMore: true, rows: [{ status: "partial" }] });
  const invoice = outbound.match(/\[INVOICE_[a-f0-9]{32}\]/)?.[0];
  expect(await session.display(invoice ?? "")).toBe(
    "Hóa đơn phòng 8 · 11/2026",
  );
  const contract = outbound.match(/\[CONTRACT_[a-f0-9]{32}\]/)?.[0] ?? "";
  expect(await session.display(contract)).toBe("Hợp đồng phòng 8");
  expect(await session.decode("list_invoices", { invoice })).toMatchObject({
    invoiceId: "synthetic-invoice-id",
  });
  await expect(
    session.decode("prepare_invoice", { invoice }),
  ).rejects.toThrow();
  const values = outbound.match(/\[MONEY_[a-f0-9]{32}\]/g) ?? [];
  expect(await session.display(values[0] ?? "")).toBe("999.333");
});

it("uses a typed person reference for a tenant mention and resolves the room locally", async () => {
  const registry = new ReferenceRegistry({
    owner: "synthetic-owner",
    threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
    revision: 0,
    expiresAt: Date.now() + 60000,
  });
  const turn = privateConversation(
    { registry },
    start,
    "Tra cứu @ref_0_1",
    [],
    [
      {
        alias: "@ref_0_1",
        kind: "tenant",
        entityId: "tenant-id",
        label: "Nguyễn Văn Mẫu",
        room: 8,
      },
    ],
    "2027-01-01",
  );
  expect(turn.safe.message).not.toContain("Nguyễn Văn Mẫu");
  const room = turn.safe.message.match(/\[PERSON_[a-f0-9]{32}\]/)?.[0] ?? "";
  expect(await turn.decode("get_room", { room })).toMatchObject({
    args: { room: 8 },
  });
  expect(await turn.display(room)).toBe("Nguyễn Văn Mẫu");
});

it("keeps hybrid identity references opaque while retaining period and index", async () => {
  const registry = new ReferenceRegistry({
    owner: "synthetic-owner",
    threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
    revision: 0,
    expiresAt: Date.now() + 60000,
  });
  const turn = privateConversation(
    { registry, hybrid: true },
    { ...start, room: 8, period: "2027-01", index: 2111 },
    "Sửa chỉ số @ref_0_1 thành 2111",
    [],
    [{ alias: "@ref_0_1", kind: "tenant", label: "Nguyễn Văn A", room: 8 }],
    "2027-01-01",
  );
  expect(turn.safe.current).toMatchObject({
    period: "2027-01",
    lastIndexEntered: 2111,
  });
  expect(JSON.stringify(turn.safe)).not.toContain("Nguyễn Văn A");
  expect(turn.safe.current.room).toMatch(/^\[ROOM_/);
  const room = turn.safe.message.match(/\[PERSON_[a-f0-9]{32}\]/)?.[0];
  expect(
    await turn.decode("prepare_invoice", {
      room,
      period: "2027-01",
      index: "2111",
    }),
  ).toMatchObject({
    args: { room: 8, period: "2027-01", index: "2111" },
  });
  expect(turn.safe.references).toEqual([{ reference: room, kind: "tenant" }]);
  expect(
    await turn.decode("prepare_meter_reading", {
      room,
      period: "01/2027",
      index: 2111,
    }),
  ).toMatchObject({ args: { room: 8, period: "2027-01", index: "2111" } });
  await expect(turn.decode("prepare_invoice", { room: 8 })).rejects.toThrow();
  await expect(
    turn.decode("prepare_meter_reading", { room, index: 2111.5 }),
  ).rejects.toThrow();
  await expect(
    turn.decode("prepare_meter_reading", { room, period: "99/2027" }),
  ).rejects.toThrow();
});

it("projects ranked balances without room numbers or internal identifiers", async () => {
  for (const hybrid of [false, true]) {
    const registry = new ReferenceRegistry({
      owner: "synthetic-owner",
      threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
      revision: 0,
      expiresAt: Date.now() + 60000,
    });
    const turn = privateConversation(
      { registry, hybrid },
      start,
      "Phòng nào còn nợ?",
      [],
      [],
      "2027-01-01",
    );
    const result = turn.project(
      "query_records",
      {
        data: {},
        statistics: {
          metric: "monthly_due",
          unit: "VND",
          basis: "invoice_period",
          count: 1,
          period: "2027-01",
          rows: [{ room: "9", value: 1876543 }],
        },
      },
      { period: "2027-01" },
    );
    expect(result).toMatchObject({
      rows: [
        {
          room: expect.stringMatching(/^\[ROOM_/),
          value: hybrid ? 1876543 : expect.stringMatching(/^\[MONEY_/),
        },
      ],
    });
    const wire = JSON.stringify(result);
    const scope = wire.match(/\[ROOM_[a-f0-9]{32}\]/)?.[0] ?? "";
    expect(await turn.display(scope)).toBe("9");
    expect(
      await turn.decode("aggregate", {
        room: scope,
        metric: "monthly_due",
        operation: "sum",
      }),
    ).toEqual({
      args: { room: 9, metric: "monthly_due", operation: "sum" },
      target: undefined,
    });
    await expect(
      turn.decode("aggregate", { metric: "monthly_due", sql: "invalid" }),
    ).rejects.toThrow();
  }
});

it("projects the latest invoice room independently of a pending draft", async () => {
  for (const hybrid of [false, true]) {
    const registry = new ReferenceRegistry({
      owner: "synthetic-owner",
      threadId: "9c714e6a-c302-4d48-9153-09beab6fcbf3",
      revision: 0,
      expiresAt: Date.now() + 60000,
    });
    const turn = privateConversation(
      { registry, hybrid },
      { ...start, room: 9, lastInvoiceLookup: { room: 5, period: "2026-12" } },
      "Xem phòng vừa tra",
      [],
      [],
      "2027-01-01",
    );
    const latestRoom = turn.safe.lastInvoiceLookup?.room;
    expect(latestRoom).toMatch(/^\[ROOM_/);
    expect(latestRoom).not.toBe(turn.safe.current.room);
    expect(turn.safe.lastInvoiceLookup?.period).toEqual(
      hybrid ? "2026-12" : expect.stringMatching(/^\[PERIOD_/),
    );
    expect(
      await turn.decode("list_invoices", { room: latestRoom }),
    ).toMatchObject({
      args: { room: 5 },
    });
  }
});
