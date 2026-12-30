import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  invoices,
  rooms,
  tariffs,
  tenants,
} from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { correctInvoice } from "./correct";
import { issueMonthlyInvoice, voidInvoice } from "./invoices";
import { findInvoice } from "./overview";
import { recordPayment, recordRefund, reversePayment } from "./payments";
import { getInvoice, outstandingDebt } from "./queries";
import { previewSettlement, settleContract, utilityBasis } from "./settlement";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

/** Moved in on May 20; May is billed and paid. */
async function addPaidContract(
  values: Partial<typeof contracts.$inferInsert> = {},
) {
  const contract = await addContract(db, values);
  const may = await issueMonthlyInvoice(db, actor, {
    contractId: contract.id,
    period: "2027-05",
  });
  await recordPayment(db, actor, payment(may.id, 2_050_000));
  return { contractId: contract.id, roomId: contract.roomId, mayId: may.id };
}

const leave = (contractId: string, endedOn = "2027-06-19") => ({
  contractId,
  endedOn,
  reading: { currentIndex: 1100 },
});

describe("settleContract", () => {
  it("requires another preview if the debt changed before confirmation", async () => {
    const { id: contractId } = await addContract(db);
    const may = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-05",
    });
    const input = leave(contractId);
    const { debts: _, ...preview } = await previewSettlement(db, input);
    await recordPayment(db, actor, payment(may.id, 400000));
    await expect(settleContract(db, actor, input, preview)).rejects.toThrow(
      "xem trước",
    );
    expect(await getInvoice(db, may.id)).toMatchObject({
      due: 1650000,
      movedToSettlement: 0,
    });
    const { debts: _updated, ...fresh } = await previewSettlement(db, input);
    await settleContract(db, actor, input, fresh);
  });

  it("leaves the paid invoice alone (legacy defect 1)", async () => {
    const { contractId, mayId } = await addPaidContract();
    const before = await getInvoice(db, mayId);
    const { id } = await settleContract(db, actor, {
      ...leave(contractId, "2027-05-31"),
      note: "Trả phòng, đã nhận chìa khóa",
    });

    expect(await getInvoice(db, mayId)).toEqual(before);
    expect(await getInvoice(db, id)).toMatchObject({
      kind: "settlement",
      period: "2027-05",
      note: "Trả phòng, đã nhận chìa khóa",
      // 350,000 electricity - 1,000,000 deposit
      total: -650_000,
      status: "refund_due",
    });
  });

  it("refunds deposit + extra - owed, and records the refund", async () => {
    const { contractId } = await addPaidContract();
    const input = {
      ...leave(contractId),
      extraRefund: 200_000,
      charges: [{ description: "Sửa khóa", amount: 100_000 }],
    };
    expect(await previewSettlement(db, input)).toMatchObject({
      deposit: 1_000_000,
      extraRefund: 200_000,
      owed: 450_000,
      refund: 750_000,
    });

    const { id } = await settleContract(db, actor, input);
    const refund = await recordRefund(db, actor, payment(id, 750_000));
    expect(await getInvoice(db, id)).toMatchObject({ due: 0, status: "paid" });
    await expect(recordRefund(db, actor, payment(id, 1))).rejects.toThrow();
    await reversePayment(db, actor, { paymentId: refund.id, reason: "Nhầm" });
    expect((await getInvoice(db, id)).due).toBe(-750_000);
  });

  it("lets the tenant pay what the deposit does not cover", async () => {
    const { contractId } = await addPaidContract({ deposit: 100_000 });
    const { id } = await settleContract(db, actor, leave(contractId));
    expect((await getInvoice(db, id)).due).toBe(250_000);
    await recordPayment(db, actor, payment(id, 250_000));
    expect((await getInvoice(db, id)).status).toBe("paid");
  });

  it("moves old debts to the settlement and counts them once", async () => {
    const { contractId } = await addPaidContract();
    const june = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1100 },
    });
    await recordPayment(db, actor, payment(june.id, 400_000));
    const { id } = await settleContract(db, actor, {
      ...leave(contractId, "2027-06-30"),
      reading: { currentIndex: 1110 },
    });

    const settlement = await getInvoice(db, id);
    expect(settlement.lines.map(({ kind, amount }) => [kind, amount])).toEqual([
      ["electricity", 35_000],

      ["debt", 2_000_000],
      ["deposit", -1_000_000],
    ]);
    const closed = await getInvoice(db, june.id);
    expect(closed).toMatchObject({
      due: 0,
      total: 2_400_000,
      paid: 400_000,
      movedToSettlement: 2_000_000,
    });
    expect((await outstandingDebt(db, contractId)).total).toBe(1_035_000);
    await expect(
      reversePayment(db, actor, {
        paymentId: closed.payments[1].id,
        reason: "Thử",
      }),
    ).rejects.toThrow("hủy thanh lý");
  });

  it("charges water for months not billed yet", async () => {
    const { contractId } = await addPaidContract();
    const waterMonths = async (endedOn: string, waterMonths?: number) =>
      (
        await previewSettlement(db, {
          ...leave(contractId, endedOn),
          waterMonths,
        })
      ).lines.find((line) => line.kind === "water")?.quantity;

    expect(await waterMonths("2027-05-31")).toBeUndefined();
    expect(await waterMonths("2027-06-20")).toBeUndefined();
    expect(await waterMonths("2027-06-21")).toBe(1);
    expect(await waterMonths("2027-06-21", 0)).toBeUndefined();

    await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1050 },
    });
    expect(await waterMonths("2027-06-20")).toBeUndefined();
    expect(await waterMonths("2027-06-21")).toBeUndefined();
  });

  it("warns about a voided month even if a later month is billed", async () => {
    const { contractId } = await addPaidContract();
    const june = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1030 },
    });
    await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-07",
      reading: { currentIndex: 1060 },
    });
    await voidInvoice(db, actor, { invoiceId: june.id, reason: "Nhầm" });
    const preview = await previewSettlement(
      db,
      leave(contractId, "2027-07-31"),
    );
    expect(preview.unbilledRentPeriods).toEqual(["2027-06"]);
    expect(preview.lines.filter((line) => line.kind === "debt")).toHaveLength(
      1,
    );
  });

  it("reports an early end and months without a rent invoice", async () => {
    const { contractId } = await addPaidContract({
      plannedEndDate: "2027-07-31",
    });
    expect(await previewSettlement(db, leave(contractId))).toMatchObject({
      endsEarly: true,
      unbilledRentPeriods: [],
    });
    expect(
      await previewSettlement(db, leave(contractId, "2027-07-31")),
    ).toMatchObject({
      endsEarly: false,
      unbilledRentPeriods: ["2027-06", "2027-07"],
    });
  });

  it("leaves out imported invoices that need review", async () => {
    const { contractId } = await addPaidContract();
    await db
      .update(invoices)
      .set({ needsReview: true })
      .where(eq(invoices.contractId, contractId));
    const preview = await previewSettlement(db, leave(contractId));
    expect(preview).toMatchObject({ debts: [], invoicesToReview: 1 });
  });

  it("refuses an ended contract", async () => {
    const { contractId } = await addPaidContract();
    await settleContract(db, actor, leave(contractId));
    await expect(settleContract(db, actor, leave(contractId))).rejects.toThrow(
      "đã được thanh lý",
    );
    await expect(
      issueMonthlyInvoice(db, actor, {
        contractId,
        period: "2027-06",
        reading: { currentIndex: 1100 },
      }),
    ).rejects.toThrow("đã kết thúc");
  });

  it("refuses to end before the start or below the last index", async () => {
    const { contractId } = await addPaidContract();
    await expect(
      settleContract(db, actor, leave(contractId, "2027-05-19")),
    ).rejects.toThrow("trước ngày bắt đầu");
    await expect(
      settleContract(db, actor, {
        ...leave(contractId),
        reading: { currentIndex: 999 },
      }),
    ).rejects.toThrow("nhỏ hơn");
  });
});

describe("voiding a settlement", () => {
  it("reopens the contract and its debts, and allows a new one", async () => {
    const contract = await addContract(db);
    const may = await issueMonthlyInvoice(db, actor, {
      contractId: contract.id,
      period: "2027-05",
    });
    const { id } = await settleContract(db, actor, leave(contract.id));
    expect((await getInvoice(db, may.id)).due).toBe(0);
    await expect(
      voidInvoice(db, actor, { invoiceId: may.id, reason: "Nhầm" }),
    ).rejects.toThrow("hủy thanh lý");

    await voidInvoice(db, actor, { invoiceId: id, reason: "Khách ở tiếp" });
    expect((await getInvoice(db, may.id)).due).toBe(2_050_000);
    const [reopened] = await db
      .select()
      .from(contracts)
      .where(eq(contracts.id, contract.id));
    expect(reopened.endedOn).toBeNull();
    await settleContract(db, actor, leave(contract.id));
    expect((await getInvoice(db, may.id)).due).toBe(0);
  });

  it("is refused once the room has another contract", async () => {
    const { contractId, roomId } = await addPaidContract();
    const { id } = await settleContract(db, actor, leave(contractId));
    await db.insert(contracts).values({
      roomId,
      rent: 1,
      startDate: "2027-07-01",
      startMeterIndex: 1100,
    });
    await expect(
      voidInvoice(db, actor, { invoiceId: id, reason: "Nhầm" }),
    ).rejects.toThrow("hợp đồng khác");
    expect((await getInvoice(db, id)).voidedAt).toBeNull();
  });
});

it("keeps the settlement and debt offsets until the room and people are restored", async () => {
  const { id: contractId, roomId } = await addContract(db);
  const [person] = await db
    .insert(tenants)
    .values({ fullName: "Thử" })
    .returning();
  await db
    .insert(contractTenants)
    .values({ contractId, tenantId: person.id, isPrimary: true });
  const may = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-05",
  });
  const { id: invoiceId } = await settleContract(db, actor, leave(contractId));
  const undo = () => voidInvoice(db, actor, { invoiceId, reason: "Nhầm" });
  const before = await getInvoice(db, invoiceId);
  await db
    .update(rooms)
    .set({ archivedAt: new Date() })
    .where(eq(rooms.id, roomId));
  await expect(undo()).rejects.toThrow("dùng lại phòng");
  await db.update(rooms).set({ archivedAt: null }).where(eq(rooms.id, roomId));
  await db
    .update(tenants)
    .set({ archivedAt: new Date() })
    .where(eq(tenants.id, person.id));
  await expect(undo()).rejects.toThrow("hiện lại khách");
  expect(await getInvoice(db, invoiceId)).toEqual(before);
  expect((await getInvoice(db, may.id)).due).toBe(0);
  await db
    .update(tenants)
    .set({ archivedAt: null })
    .where(eq(tenants.id, person.id));
  await undo();
  expect((await getInvoice(db, may.id)).due).toBe(2_050_000);
});

it.each([600_000, 2_050_000])(
  "protects the original payment of %i after settlement until reopened",
  async (amount) => {
    const { id: contractId } = await addContract(db);
    const may = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-05",
    });
    const paid = await recordPayment(db, actor, payment(may.id, amount));
    const settlement = await settleContract(db, actor, leave(contractId));
    const undo = () =>
      reversePayment(db, actor, { paymentId: paid.id, reason: "Nhầm" });
    await expect(undo()).rejects.toThrow("hủy thanh lý");
    expect((await getInvoice(db, may.id)).due).toBe(0);
    await voidInvoice(db, actor, { invoiceId: settlement.id, reason: "Nhầm" });
    await undo();
    expect((await getInvoice(db, may.id)).due).toBe(2_050_000);
  },
);

it("keeps an overpayment on the corrected invoice, including after checkout and reversal", async () => {
  const { contractId } = await addPaidContract();
  const june = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-06",
    reading: { currentIndex: 1100 },
  });
  await recordPayment(db, actor, payment(june.id, 2_400_000));
  const corrected = await correctInvoice(db, actor, {
    invoiceId: june.id,
    currentIndex: 1040,
  });
  const input = {
    ...leave(contractId, "2027-06-25"),
    reading: { currentIndex: 1050 },
  };
  const { debts: _, ...preview } = await previewSettlement(db, input);
  const credit = {
    invoiceId: corrected.id,
    period: "2027-06",
    amount: 210_000,
  };
  // 10 kWh at 3,500. The separate 210,000 is not added to this refund.
  expect(preview).toMatchObject({ refund: 965_000, otherRefunds: [credit] });
  await recordRefund(db, actor, payment(corrected.id, 10_000));
  await expect(settleContract(db, actor, input, preview)).rejects.toThrow(
    "xem trước",
  );
  const { id } = await settleContract(db, actor, input);
  expect(await findInvoice(db, id)).toMatchObject({
    due: -965_000,
    otherRefunds: [{ ...credit, amount: 200_000 }],
  });
  const refund = await recordRefund(db, actor, payment(corrected.id, 200_000));
  expect((await findInvoice(db, id))?.otherRefunds).toEqual([]);
  await reversePayment(db, actor, { paymentId: refund.id, reason: "Nhầm" });
  expect((await getInvoice(db, corrected.id)).due).toBe(-200_000);
  expect((await getInvoice(db, id)).due).toBe(-965_000);
});

it("prices water by month of use across room tariff changes and rechecks the preview", async () => {
  const { contractId, roomId } = await addPaidContract();
  const add = (period: string, waterFee: number) =>
    db.insert(tariffs).values({
      roomId,
      effectiveFrom: `${period}-01`,
      electricityPrice: 3500,
      waterFee,
    });
  await add("2027-06", 60_000);
  const input = leave(contractId, "2027-07-25");
  const { debts: _, ...preview } = await previewSettlement(db, input);
  // June and July at 60,000, and 350,000 power.
  expect(preview.owed).toBe(470_000);
  await add("2027-07", 70_000);
  await expect(settleContract(db, actor, input, preview)).rejects.toThrow(
    "xem trước",
  );
  expect((await previewSettlement(db, { ...input, waterMonths: 0 })).owed).toBe(
    350_000,
  );
  const { id } = await settleContract(db, actor, input);
  const invoice = await getInvoice(db, id);
  expect(invoice.due).toBe(-520_000);
  expect(
    invoice.lines.filter((l) => l.kind === "water").map((l) => l.amount),
  ).toEqual([60_000, 70_000]);
});

it("charges the water of a voided month exactly once and reports its missing electricity", async () => {
  const { contractId } = await addPaidContract();
  const june = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-06",
    reading: { currentIndex: 1030 },
  });
  await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-07",
    reading: { currentIndex: 1060 },
  });
  await voidInvoice(db, actor, { invoiceId: june.id, reason: "Nhầm" });
  const input = leave(contractId, "2027-07-31");
  const preview = await previewSettlement(db, input);
  expect(preview).toMatchObject({
    unbilledRentPeriods: ["2027-06"],
    missingElectricity: ["2027-05"],
  });
  // Only June is missing. July water is already in July's debt.
  expect(
    preview.lines.filter((l) => l.kind === "water").map((l) => l.amount),
  ).toEqual([50_000]);
  const { id } = await settleContract(db, actor, input);
  expect((await getInvoice(db, id)).due).toBe(
    2_155_000 + 140_000 + 50_000 - 1_000_000,
  );
});

async function multiMonth() {
  const { contractId, roomId } = await addPaidContract();
  await db.insert(tariffs).values({
    roomId,
    effectiveFrom: "2027-06-01",
    waterFee: 60_000,
    electricityPrice: 4000,
  });
  return leave(contractId, "2027-06-30");
}
it("lets the owner choose individual readings or one explicit price for a multi-month span", async () => {
  const input = await multiMonth();
  await expect(previewSettlement(db, input)).rejects.toThrow("cách tính điện");
  const common = await previewSettlement(db, {
    ...input,
    electricity: { mode: "common", price: 3700 },
  });
  expect(common).toMatchObject({ owed: 430_000, refund: 570_000 });
  const request = {
    ...input,
    electricity: { mode: "monthly" as const, indexes: { "2027-05": 1040 } },
  };
  const { debts: _, ...preview } = await previewSettlement(db, request);
  expect(preview).toMatchObject({ owed: 440_000, refund: 560_000 });
  expect(preview.lines.map((l) => l.amount)).toEqual([
    140_000, 240_000, 60_000, -1_000_000,
  ]);
  const { id } = await settleContract(db, actor, request, preview);
  expect((await getInvoice(db, id)).due).toBe(-560_000);
  await voidInvoice(db, actor, { invoiceId: id, reason: "Nhầm" });
  expect((await previewSettlement(db, request)).refund).toBe(560_000);
});

it("validates each month and every water selection before saving", async () => {
  const input = await multiMonth();
  const preview = (indexes: Record<string, number>, waterPeriods?: string[]) =>
    previewSettlement(db, {
      ...input,
      electricity: { mode: "monthly", indexes },
      waterPeriods,
    });
  await expect(preview({})).rejects.toThrow("05/2027");
  await expect(preview({ "2027-05": 999 })).rejects.toThrow("nhỏ hơn");
  await expect(preview({ "2027-05": 1101 })).rejects.toThrow("nhỏ hơn");
  const readings = { "2027-05": 1040 };
  await expect(preview(readings, ["2027-06", "2027-06"])).rejects.toThrow(
    "nước",
  );
  await expect(preview(readings, ["2027-04"])).rejects.toThrow("nước");
  expect((await preview(readings, ["2027-06"])).owed).toBe(440_000);
  expect((await preview(readings, [])).owed).toBe(380_000);
});

it("allocates the old and new meters to the replacement month exactly once", async () => {
  const input = await multiMonth();
  const reading = {
    currentIndex: 25,
    replacedMeter: { finalIndex: 1060, newStartIndex: 5 },
  };
  const electricity = {
    mode: "monthly" as const,
    indexes: { "2027-05": 1040 },
    replacementPeriod: "2027-06",
  };
  const preview = await previewSettlement(db, {
    ...input,
    reading,
    electricity,
  });
  expect(preview.lines.slice(0, 2).map((l) => l.quantity)).toEqual([40, 40]);
  expect(preview.owed).toBe(360_000);
  expect(preview.reading).toMatchObject({
    currentIndex: 25,
    previousIndex: 5,
    replacedMeterUsage: 60,
  });
  await expect(
    previewSettlement(db, {
      ...input,
      reading,
      electricity: { ...electricity, replacementPeriod: "2027-04" },
    }),
  ).rejects.toThrow("thay công tơ");
});

it("requires a reload if a new reading changed the starting index shown on the form", async () => {
  const { contractId } = await addPaidContract();
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId));
  const basis = await utilityBasis(db, contract);
  await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-06",
    reading: { currentIndex: 1050 },
  });
  await expect(
    previewSettlement(db, leave(contractId, "2027-06-30"), basis),
  ).rejects.toThrow("tải lại");
});

it("requires a reload when another tab changed the displayed deposit", async () => {
  const { contractId } = await addPaidContract({ deposit: 1_000_000 });
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId));
  const basis = await utilityBasis(db, contract);
  await db
    .update(contracts)
    .set({ deposit: 500_000 })
    .where(eq(contracts.id, contractId));
  await expect(previewSettlement(db, leave(contractId), basis)).rejects.toThrow(
    "tải lại",
  );
});

describe("checkout decisions", () => {
  it("requires a new preview after editing the agreement even when the amount stays zero", async () => {
    const { contractId } = await addPaidContract();
    const input = { ...leave(contractId), note: "Miễn nước", waterPeriods: [] };
    const { debts: _, ...preview } = await previewSettlement(db, input);
    await expect(
      settleContract(db, actor, { ...input, note: "Thay đổi" }, preview),
    ).rejects.toThrow("xem trước");
    expect(preview.omittedWater).toEqual([]);
  });
  it("itemizes agreed rent refund and retained deposit without recording money twice", async () => {
    const { contractId } = await addPaidContract();
    const input = {
      ...leave(contractId),
      agreement: {
        rent: "refund" as const,
        rentAmount: 200000,
        retain: 100000,
        waiveElectricity: false,
      },
      note: "Thỏa thuận",
    };
    const { debts: _, ...preview } = await previewSettlement(db, input);
    expect(preview.refund).toEqual(750000);
    const result = await settleContract(db, actor, input, preview);
    expect((await getInvoice(db, result.id)).due).toEqual(-750000);
  });
  it("retains actual meter usage for a waiver and charges only the agreed unbilled rent", async () => {
    const { contractId } = await addPaidContract();
    const input = {
      ...leave(contractId, "2027-06-25"),
      agreement: {
        rent: "charge" as const,
        rentAmount: 120000,
        retain: 0,
        waiveElectricity: true,
      },
      note: "Miễn điện",
    };
    const preview = await previewSettlement(db, input);
    expect(preview.owed).toBe(170000);
    expect(preview.reading.currentIndex).toBe(1100);
    expect(preview.waivedElectricity).toBe(350000);
    await expect(
      previewSettlement(db, { ...input, endedOn: "2027-06-19" }),
    ).rejects.toThrow("tiền phòng");
    await expect(
      previewSettlement(db, {
        ...input,
        agreement: { ...input.agreement, retain: 1000001 },
      }),
    ).rejects.toThrow("cọc");
  });
  it("warns when a closing reading spikes", async () => {
    const { contractId } = await addPaidContract();
    for (const [period, currentIndex] of [
      ["2027-06", 1040],
      ["2027-07", 1080],
    ] as const)
      await issueMonthlyInvoice(db, actor, {
        contractId,
        period,
        reading: { currentIndex },
      });
    const preview = await previewSettlement(db, {
      ...leave(contractId, "2027-07-31"),
      reading: { currentIndex: 1280 },
    });
    expect(preview.unusual).toEqual({ usage: 200, usual: 40 });
  });
});

it("accepts an unchanged serialized preview without optional notes or alerts", async () => {
  const { contractId } = await addPaidContract();
  const input = {
    ...leave(contractId),
    agreement: {
      rent: "unchanged" as const,
      rentAmount: 0,
      retain: 0,
      waiveElectricity: false,
    },
  };
  const { debts: _, ...preview } = await previewSettlement(db, input);
  await expect(
    settleContract(db, actor, input, JSON.parse(JSON.stringify(preview))),
  ).resolves.toHaveProperty("id");
});

it("uses only the deposit actually received and reports the shortfall separately", async () => {
  const { contractId } = await addPaidContract({
    agreedDeposit: 1000000,
    deposit: 300000,
  });
  const preview = await previewSettlement(db, leave(contractId));
  expect(preview).toMatchObject({
    deposit: 300000,
    uncollectedDeposit: 700000,
    owed: 350000,
    refund: -50000,
  });
});

it.each([
  [0, 0, 1000000],
  [1000000, 0, 0],
  [0, 185000, 1185000],
  [1000000, 185000, 185000],
  [200000, 185000, 985000],
])(
  "keeps deposit retention %i independent of support %i on a fifth to tenth checkout",
  async (retain, extraRefund, refund) => {
    const { contractId } = await addPaidContract({ startDate: "2027-05-05" });
    const input = {
      contractId,
      endedOn: "2027-05-10",
      reading: { currentIndex: 1000 },
      waterPeriods: [],
      extraRefund,
      agreement: {
        rent: "unchanged" as const,
        rentAmount: 0,
        retain,
        waiveElectricity: false,
      },
    };
    const { debts: _, ...preview } = await previewSettlement(db, input);
    expect(preview).toMatchObject({ refund, stayDays: 6 });
    const { id } = await settleContract(db, actor, input, preview);
    expect((await getInvoice(db, id)).due).toEqual(-refund || 0);
  },
);

it("caps split refunds at actual receipts and offsets only the remaining debt", async () => {
  const contract = await addContract(db);
  const contractId = contract.id;
  const invoice = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-05",
  });
  await recordPayment(db, actor, payment(invoice.id, 1000000));
  const input = {
    ...leave(contractId, "2027-05-25"),
    reading: { currentIndex: 1000 },
    agreement: {
      rent: "refund" as const,
      rentAmount: 950000,
      waterRefund: 50000,
      debtWaiver: 50000,
      retain: 0,
      waiveElectricity: false,
    },
  };
  for (const change of [
    { rentAmount: 950001 },
    { waterRefund: 50001, rentAmount: 1 },
    { debtWaiver: 1050001 },
  ])
    await expect(
      previewSettlement(db, {
        ...input,
        agreement: { ...input.agreement, ...change },
      }),
    ).rejects.toThrow(/vượt quá/);
  const preview = await previewSettlement(db, input);
  expect(preview.refund).toBe(1000000);
  const result = await settleContract(db, actor, {
    ...input,
    agreement: { ...input.agreement, debtWaiver: 1050000 },
  });
  expect((await getInvoice(db, result.id)).due).toBe(-2000000);
  expect((await getInvoice(db, invoice.id)).due).toBe(0);
  await voidInvoice(db, actor, { invoiceId: result.id, reason: "Nhầm" });
  expect((await getInvoice(db, invoice.id)).due).toBe(1050000);
});

it("records itemized charges and allowances with the paid period at checkout", async () => {
  const { contractId } = await addPaidContract();
  const { id } = await settleContract(db, actor, {
    ...leave(contractId),
    charges: [{ description: "Khóa", amount: 50000 }],
    allowances: [
      { description: "Vận chuyển", amount: 30000 },
      { description: "Sửa cửa", amount: 10000 },
    ],
  });
  const invoice = await findInvoice(db, id);
  expect(invoice?.due).toBe(-640000);
  expect(invoice?.checkout?.collected).toMatchObject({
    paid: 2050000,
    rent: 2000000,
    water: 50000,
  });
  expect(
    invoice?.lines
      .filter((line) => line.kind === "refund")
      .map((line) => line.amount),
  ).toEqual([-30000, -10000]);
});
