import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  invoices,
  rooms,
  tenants,
} from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice, voidInvoice } from "./invoices";
import { recordPayment, recordRefund, reversePayment } from "./payments";
import { getInvoice, outstandingDebt } from "./queries";
import { previewSettlement, settleContract } from "./settlement";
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
  await recordPayment(db, actor, payment(may.id, 2_000_000));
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
      due: 1600000,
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
      // 350,000 electricity + 50,000 water - 1,000,000 deposit
      total: -600_000,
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
      owed: 500_000,
      refund: 700_000,
    });

    const { id } = await settleContract(db, actor, input);
    const refund = await recordRefund(db, actor, payment(id, 700_000));
    expect(await getInvoice(db, id)).toMatchObject({ due: 0, status: "paid" });
    await expect(recordRefund(db, actor, payment(id, 1))).rejects.toThrow();
    await reversePayment(db, actor, { paymentId: refund.id, reason: "Nhầm" });
    expect((await getInvoice(db, id)).due).toBe(-700_000);
  });

  it("lets the tenant pay what the deposit does not cover", async () => {
    const { contractId } = await addPaidContract({ deposit: 100_000 });
    const { id } = await settleContract(db, actor, leave(contractId));
    expect((await getInvoice(db, id)).due).toBe(300_000);
    await recordPayment(db, actor, payment(id, 300_000));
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
      ["water", 50_000],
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
    expect((await outstandingDebt(db, contractId)).total).toBe(1_085_000);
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

    expect(await waterMonths("2027-05-31")).toBe(1);
    expect(await waterMonths("2027-06-20")).toBe(1);
    expect(await waterMonths("2027-06-21")).toBe(2);
    expect(await waterMonths("2027-06-21", 0)).toBeUndefined();

    await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1050 },
    });
    expect(await waterMonths("2027-06-20")).toBeUndefined();
    expect(await waterMonths("2027-06-21")).toBe(1);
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
    expect((await getInvoice(db, may.id)).due).toBe(2_000_000);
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
  expect((await getInvoice(db, may.id)).due).toBe(2_000_000);
});

it.each([600_000, 2_000_000])(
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
    expect((await getInvoice(db, may.id)).due).toBe(2_000_000);
  },
);
