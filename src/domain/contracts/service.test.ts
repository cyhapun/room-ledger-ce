import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { assert, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import {
  auditLog,
  contracts,
  meterReadings,
  tariffs,
  tenants,
} from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { getInvoice } from "@/domain/billing/queries";
import { actor } from "@/domain/billing/testing";
import { createRoom, setRoomArchived } from "@/domain/rooms/service";
import { listRenewals } from "./queries";
import {
  addOccupant,
  createContract,
  findContract,
  removeOccupant,
  renewContract,
  updateContract,
} from "./service";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
  await db.insert(tariffs).values({
    effectiveFrom: "2027-01-01",
    waterFee: 0,
    electricityPrice: 3500,
  });
});

async function addTenant(fullName: string, archivedAt?: Date) {
  const [tenant] = await db
    .insert(tenants)
    .values({ fullName, archivedAt })
    .returning();
  return tenant.id;
}

async function validInput() {
  const room = await createRoom(db, actor, {
    number: randomUUID(),
    listPrice: 2_000_000,
  });
  return {
    roomId: room.id,
    tenantIds: [await addTenant("Người Thuê")],
    rent: 2_000_000,
    deposit: 1_000_000,
    startDate: "2027-05-20",
    plannedEndDate: null,
    startMeterIndex: 100,
  };
}

describe("createContract", () => {
  it("only accepts an initial index that billing can read", async () => {
    const input = await validInput();
    await expect(
      createContract(db, actor, { ...input, startMeterIndex: 100_000_000 }),
    ).rejects.toThrow();
    const { id } = await createContract(db, actor, {
      ...input,
      startMeterIndex: 99_999_999,
    });
    await expect(
      updateContract(db, actor, id, { ...input, startMeterIndex: 100_000_000 }),
    ).rejects.toThrow();
  });

  it("names the first tenant on invoices", async () => {
    const input = await validInput();
    // Would come first by name.
    input.tenantIds.push(await addTenant("An"));
    const { id } = await createContract(db, actor, input);
    expect(await findContract(db, id)).toMatchObject({
      rent: 2_000_000,
      billed: false,
      tenants: [{ fullName: "Người Thuê" }, { fullName: "An" }],
    });
  });

  it("refuses a room that is still rented on the start date", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    const next = { ...input, startDate: "2027-08-01" };
    await expect(createContract(db, actor, next)).rejects.toThrow("thanh lý");
    const endOn = (endedOn: string) =>
      db.update(contracts).set({ endedOn }).where(eq(contracts.id, id));
    await endOn("2027-08-02");
    await expect(createContract(db, actor, next)).rejects.toThrow("02/08/2027");
    await endOn("2027-08-01");
    await createContract(db, actor, next);
  });

  it("refuses hidden tenants, unused rooms and reversed dates", async () => {
    const input = await validInput();
    const hidden = await addTenant("Đã ẩn", new Date());
    await expect(
      createContract(db, actor, { ...input, tenantIds: [hidden] }),
    ).rejects.toThrow("khách thuê");
    await expect(
      createContract(db, actor, { ...input, plannedEndDate: "2027-05-20" }),
    ).rejects.toThrow("Ngày kết thúc");
    await setRoomArchived(db, actor, input.roomId, true);
    await expect(createContract(db, actor, input)).rejects.toThrow("Phòng");
  });
});

describe("updateContract", () => {
  it("applies a new rent to later invoices only", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    const invoice = await issueMonthlyInvoice(db, actor, {
      contractId: id,
      period: "2027-05",
    });
    const { roomId, startDate, startMeterIndex, ...terms } = input;
    await updateContract(db, actor, id, { ...terms, rent: 2_500_000 });
    expect(await findContract(db, id)).toMatchObject({
      rent: 2_500_000,
      startMeterIndex,
      billed: true,
    });
    expect((await getInvoice(db, invoice.id)).total).toBe(2_000_000);
  });

  it("fixes the start once there is an invoice", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    await updateContract(db, actor, id, { ...input, startMeterIndex: 90 });
    await issueMonthlyInvoice(db, actor, {
      contractId: id,
      period: "2027-05",
    });
    await expect(
      updateContract(db, actor, id, { ...input, startMeterIndex: 80 }),
    ).rejects.toThrow("đã có hóa đơn");
  });

  it("refuses to move into a rented room or to change an ended contract", async () => {
    const other = await validInput();
    await createContract(db, actor, other);
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    await expect(
      updateContract(db, actor, id, { ...input, roomId: other.roomId }),
    ).rejects.toThrow("đang có hợp đồng");
    await db
      .update(contracts)
      .set({ endedOn: "2027-06-01" })
      .where(eq(contracts.id, id));
    await expect(updateContract(db, actor, id, input)).rejects.toThrow(
      "đã kết thúc",
    );
  });

  it("keeps a hidden tenant who is already in the contract", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    await db
      .update(tenants)
      .set({ archivedAt: new Date() })
      .where(eq(tenants.id, input.tenantIds[0]));
    await updateContract(db, actor, id, { ...input, rent: 1 });
  });
});

describe("renewContract", () => {
  const renewed = async (plannedEndDate: string | null) => {
    const input = { ...(await validInput()), plannedEndDate };
    return createContract(db, actor, input);
  };

  it("changes only the agreed end, and logs both", async () => {
    const { id } = await renewed("2027-11-20");
    const before = await findContract(db, id);
    await renewContract(db, actor, id, "2028-05-20");
    expect(await findContract(db, id)).toEqual({
      ...before,
      version: expect.any(String),
      plannedEndDate: "2028-05-20",
    });
    const logged = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, id));
    expect(
      logged.find(({ action }) => action === "contract.renewed")?.details,
    ).toEqual({ before: "2027-11-20", after: "2028-05-20" });
  });

  it("can leave the end open", async () => {
    const { id } = await renewed("2027-11-20");
    await renewContract(db, actor, id, null);
    expect((await findContract(db, id))?.plannedEndDate).toBeNull();
  });

  it("refuses an earlier end and a contract that has ended", async () => {
    const { id } = await renewed("2027-11-20");
    await expect(renewContract(db, actor, id, "2027-11-20")).rejects.toThrow(
      "phải sau ngày đã hẹn",
    );
    await db
      .update(contracts)
      .set({ endedOn: "2027-12-01" })
      .where(eq(contracts.id, id));
    await expect(renewContract(db, actor, id, "2028-05-20")).rejects.toThrow(
      "đã kết thúc",
    );
  });

  it("keeps every renewal, and corrects the last one", async () => {
    const input = { ...(await validInput()), plannedEndDate: "2027-11-20" };
    const { id } = await createContract(db, actor, input);
    const history = async () =>
      (await listRenewals(db, id)).map((renewal) => [
        renewal.previousEndDate,
        renewal.newEndDate,
      ]);
    // A change before any renewal is only a correction.
    await updateContract(db, actor, id, {
      ...input,
      plannedEndDate: "2027-11-21",
    });
    expect(await history()).toEqual([]);
    await renewContract(db, actor, id, "2028-05-20");
    await renewContract(db, actor, id, null);
    await updateContract(db, actor, id, {
      ...input,
      plannedEndDate: "2028-11-20",
    });
    expect(await history()).toEqual([
      ["2027-11-21", "2028-05-20"],
      ["2028-05-20", "2028-11-20"],
    ]);
  });

  it("refuses to leave an open end open again", async () => {
    const { id } = await renewed(null);
    await expect(renewContract(db, actor, id, null)).rejects.toThrow(
      "không hẹn ngày",
    );
  });
});

describe("people in the room", () => {
  const people = async (id: string) =>
    (await findContract(db, id))?.tenants.map(
      ({ fullName, isPrimary, relation }) => [fullName, isPrimary, relation],
    );

  it("adds and removes them next to who signed", async () => {
    const { id } = await createContract(db, actor, await validInput());
    const mother = await addTenant("An Mẹ");
    await addOccupant(db, actor, id, { tenantId: mother, relation: "Mẹ" });
    expect(await people(id)).toEqual([
      ["Người Thuê", true, null],
      ["An Mẹ", false, "Mẹ"],
    ]);
    await expect(
      addOccupant(db, actor, id, { tenantId: mother, relation: null }),
    ).rejects.toThrow("đã ở trong phòng");
    await removeOccupant(db, actor, id, mother);
    expect(await people(id)).toEqual([["Người Thuê", true, null]]);
    await expect(removeOccupant(db, actor, id, mother)).rejects.toThrow(
      "không còn ở",
    );
  });

  it("keeps the relation when the contract is changed", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    const mother = await addTenant("Mẹ");
    await addOccupant(db, actor, id, { tenantId: mother, relation: "Mẹ" });
    await updateContract(db, actor, id, {
      ...input,
      rent: 2_100_000,
      tenantIds: [...input.tenantIds, mother],
    });
    expect((await people(id))?.[1]).toEqual(["Mẹ", false, "Mẹ"]);
  });

  it("refuses to remove who signed, and to change an ended contract", async () => {
    const input = await validInput();
    const { id } = await createContract(db, actor, input);
    await expect(
      removeOccupant(db, actor, id, input.tenantIds[0]),
    ).rejects.toThrow("đứng tên hợp đồng");
    await db
      .update(contracts)
      .set({ endedOn: "2027-12-01" })
      .where(eq(contracts.id, id));
    await expect(
      addOccupant(db, actor, id, {
        tenantId: await addTenant("Trễ"),
        relation: null,
      }),
    ).rejects.toThrow("đã kết thúc");
  });
});

it("preserves new occupants and renewals when a stale form is saved", async () => {
  const input = await validInput();
  const { id } = await createContract(db, actor, input);
  const original = await findContract(db, id);
  assert.isDefined(original);
  const tenantId = await addTenant("Bạn");
  await addOccupant(db, actor, id, { tenantId, relation: null });
  await expect(
    updateContract(db, actor, id, input, original.version),
  ).rejects.toThrow("đã thay đổi");
  const current = await findContract(db, id);
  assert.isDefined(current);
  expect(current.tenants).toHaveLength(2);
  await renewContract(db, actor, id, "2028-01-01", null);
  await expect(
    updateContract(
      db,
      actor,
      id,
      { ...input, tenantIds: [...input.tenantIds, tenantId] },
      current.version,
    ),
  ).rejects.toThrow("đã thay đổi");
  await expect(renewContract(db, actor, id, null, null)).rejects.toThrow(
    "đã thay đổi",
  );
  expect((await findContract(db, id))?.plannedEndDate).toEqual("2028-01-01");
});

it("requires a reason for a handover gap and keeps the previous closing index", async () => {
  const input = await validInput();
  const old = await createContract(db, actor, input);
  await db
    .update(contracts)
    .set({ endedOn: "2027-06-20" })
    .where(eq(contracts.id, old.id));
  await db.insert(meterReadings).values({
    roomId: input.roomId,
    contractId: old.id,
    period: "2027-06",
    kind: "settlement",
    previousIndex: 100,
    currentIndex: 150,
    unitPrice: 3000,
  });
  const next = {
    ...input,
    startDate: "2027-06-21",
    startMeterIndex: 151,
    tenantIds: [await addTenant("Khách mới")],
  };
  await expect(createContract(db, actor, next)).rejects.toThrow("150");
  const added = await createContract(db, actor, {
    ...next,
    handoverReason: "Điện phòng trống",
  });
  const [event] = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityId, added.id));
  expect(event.details).toMatchObject({
    handover: { previousIndex: 150, reason: "Điện phòng trống" },
  });
  await expect(
    updateContract(db, actor, added.id, { ...next, startMeterIndex: 12 }),
  ).rejects.toThrow("150");
});

it("tracks a promised deposit separately and rejects collecting above it", async () => {
  const input = {
    ...(await validInput()),
    agreedDeposit: 1000000,
    deposit: 300000,
  };
  const { id } = await createContract(db, actor, input);
  const first = await findContract(db, id);
  expect(first).toMatchObject({ agreedDeposit: 1000000, deposit: 300000 });
  await expect(
    updateContract(db, actor, id, { ...input, deposit: 1100000 }),
  ).rejects.toThrow("cọc");
  await updateContract(
    db,
    actor,
    id,
    { ...input, deposit: 700000 },
    first?.version,
  );
  await expect(
    updateContract(
      db,
      actor,
      id,
      { ...input, deposit: 900000 },
      first?.version,
    ),
  ).rejects.toThrow("thay đổi");
  expect(await findContract(db, id)).toMatchObject({
    deposit: 700000,
    agreedDeposit: 1000000,
  });
});
