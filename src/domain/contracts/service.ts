import { and, desc, eq, gt, inArray, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  contractRenewals,
  contracts,
  contractTenants,
  invoices,
  meterReadings,
  rooms,
  tenants,
} from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { lockContract } from "@/domain/billing/queries";
import { meterIndex } from "@/domain/billing/reading";
import { checkVersion } from "@/domain/edit-version";
import { BusinessRuleError } from "@/domain/errors";
import { formatDate } from "@/lib/format";
import { listRenewals, loadContracts } from "./queries";

const MAX_PEOPLE = 20;
const amount = z.int().min(0).max(1_000_000_000);

/** What can change at any time. A new rent applies to later invoices. */
const terms = z.object({
  handoverReason: z
    .enum(["Điện phòng trống", "Thay công tơ", "Đã đối chiếu lại chỉ số"])
    .optional(),
  rent: amount,
  deposit: amount,
  agreedDeposit: amount.optional(),
  plannedEndDate: z.iso.date().nullable(),
  /** The first one is named on invoices. */
  tenantIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_PEOPLE, `Tối đa ${MAX_PEOPLE} người một phòng`),
});

/** What invoices are calculated from. Fixed once there is an invoice. */
const start = z.object({
  roomId: z.uuid(),
  startDate: z.iso.date(),
  startMeterIndex: meterIndex,
});

export const newContractSchema = terms.extend(start.shape);
export const contractChangeSchema = terms.extend(start.partial().shape);

// A change of occupants does not update the contract row itself.
function editVersion(
  contract: typeof contracts.$inferSelect,
  people: { id: string; isPrimary: boolean }[],
) {
  return JSON.stringify([
    contract.roomId,
    contract.startDate,
    contract.startMeterIndex,
    contract.rent,
    contract.deposit,
    contract.agreedDeposit,
    contract.plannedEndDate,
    people.map((p) => p.id + (p.isPrimary ? "*" : "")).sort(),
  ]);
}

export async function findContract(db: Database, id: string) {
  if (!z.uuid().safeParse(id).success) {
    return undefined;
  }
  const [contract] = await loadContracts(db, eq(contracts.id, id));
  return (
    contract && {
      ...contract,
      version: editVersion(contract, contract.tenants),
      billed: await isBilled(db, id),
    }
  );
}

/** Void invoices count: their readings and numbers remain on record. */
async function isBilled(db: Database, contractId: string): Promise<boolean> {
  const [invoice] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.contractId, contractId))
    .limit(1);
  const [reading] = await db
    .select({ id: meterReadings.id })
    .from(meterReadings)
    .where(eq(meterReadings.contractId, contractId))
    .limit(1);
  return invoice !== undefined || reading !== undefined;
}

export async function createContract(
  db: Database,
  actor: Actor,
  input: z.input<typeof newContractSchema>,
): Promise<{ id: string }> {
  const { tenantIds, handoverReason, ...values } =
    newContractSchema.parse(input);
  checkDeposit(values);
  assertDates(values);
  return db.transaction(async (tx) => {
    await assertRoomIsFree(tx, values);
    const handover = await checkHandover(tx, values, handoverReason);
    await assertTenantsExist(tx, tenantIds);
    const [contract] = await tx
      .insert(contracts)
      .values({ ...values, handover })
      .returning({ id: contracts.id });
    await saveTenants(tx, contract.id, tenantIds);
    await recordAudit(tx, actor, "contract.created", contract.id, {
      ...values,
      handover,
      tenantIds,
    });
    return contract;
  });
}

export async function updateContract(
  db: Database,
  actor: Actor,
  id: string,
  input: z.input<typeof contractChangeSchema>,
  expectedVersion?: string,
): Promise<void> {
  const { tenantIds, ...changes } = contractChangeSchema.parse(input);
  await db.transaction(async (tx) => {
    const before = await lockContract(tx, id);
    if (before.endedOn) {
      throw new BusinessRuleError("Hợp đồng đã kết thúc nên không sửa được");
    }
    const after = {
      roomId: changes.roomId ?? before.roomId,
      startDate: changes.startDate ?? before.startDate,
      startMeterIndex: changes.startMeterIndex ?? before.startMeterIndex,
      rent: changes.rent,
      deposit: changes.deposit,
      agreedDeposit: changes.agreedDeposit ?? before.agreedDeposit,
      plannedEndDate: changes.plannedEndDate,
    };
    checkDeposit(after);
    assertDates(after);
    const moved =
      after.roomId !== before.roomId || after.startDate !== before.startDate;
    if (
      (moved || after.startMeterIndex !== before.startMeterIndex) &&
      (await isBilled(tx, id))
    ) {
      throw new BusinessRuleError(
        "Hợp đồng đã có hóa đơn nên không đổi được phòng, ngày bắt đầu và chỉ số điện đầu",
      );
    }
    if (moved) {
      await assertRoomIsFree(tx, after, id);
    }
    const handover =
      moved || after.startMeterIndex !== before.startMeterIndex
        ? await checkHandover(tx, after, changes.handoverReason)
        : undefined;
    const current = await tx
      .select({
        id: contractTenants.tenantId,
        isPrimary: contractTenants.isPrimary,
      })
      .from(contractTenants)
      .where(eq(contractTenants.contractId, id));
    checkVersion(editVersion(before, current), expectedVersion);
    const currentIds = current.map(({ id }) => id);
    await assertTenantsExist(
      tx,
      tenantIds.filter((tenantId) => !currentIds.includes(tenantId)),
    );
    await tx
      .update(contracts)
      .set({ ...after, handover })
      .where(eq(contracts.id, id));
    if (after.plannedEndDate !== before.plannedEndDate) {
      await correctLastRenewal(tx, id, after.plannedEndDate);
    }
    await saveTenants(tx, id, tenantIds);
    await recordAudit(tx, actor, "contract.updated", id, {
      before: {
        roomId: before.roomId,
        startDate: before.startDate,
        startMeterIndex: before.startMeterIndex,
        rent: before.rent,
        deposit: before.deposit,
        agreedDeposit: before.agreedDeposit,
        plannedEndDate: before.plannedEndDate,
        tenantIds: currentIds,
      },
      after: { ...after, tenantIds },
      handover,
    });
  });
}

/** Agrees on a later end, or on none, and keeps it in the history. */
export async function renewContract(
  db: Database,
  actor: Actor,
  id: string,
  plannedEndDate: string | null,
  expectedEnd?: string | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { endedOn, startDate, ...before } = await lockContract(tx, id);
    if (endedOn) {
      throw new BusinessRuleError(
        "Hợp đồng đã kết thúc nên không gia hạn được",
      );
    }
    checkVersion(before.plannedEndDate, expectedEnd);
    if (
      plannedEndDate &&
      before.plannedEndDate &&
      plannedEndDate <= before.plannedEndDate
    ) {
      throw new BusinessRuleError(
        `Ngày mới phải sau ngày đã hẹn (${formatDate(before.plannedEndDate)})`,
      );
    }
    if (!plannedEndDate && !before.plannedEndDate) {
      throw new BusinessRuleError("Hợp đồng này vốn không hẹn ngày kết thúc");
    }
    assertDates({ startDate, plannedEndDate });
    await tx
      .update(contracts)
      .set({ plannedEndDate })
      .where(eq(contracts.id, id));
    await tx.insert(contractRenewals).values({
      contractId: id,
      previousEndDate: before.plannedEndDate,
      newEndDate: plannedEndDate,
    });
    await recordAudit(tx, actor, "contract.renewed", id, {
      before: before.plannedEndDate,
      after: plannedEndDate,
    });
  });
}

/** Someone who lives in the room of the contract, next to who signed it. */
export async function addOccupant(
  db: Database,
  actor: Actor,
  contractId: string,
  person: { tenantId: string; relation: string | null },
): Promise<void> {
  await db.transaction(async (tx) => {
    const people = await lockPeople(tx, contractId);
    if (people.some(({ tenantId }) => tenantId === person.tenantId)) {
      throw new BusinessRuleError("Người này đã ở trong phòng");
    }
    if (people.length >= MAX_PEOPLE) {
      throw new BusinessRuleError(`Tối đa ${MAX_PEOPLE} người một phòng`);
    }
    await assertTenantsExist(tx, [person.tenantId]);
    await tx
      .insert(contractTenants)
      .values({ contractId, ...person, isPrimary: people.length === 0 });
    await recordAudit(tx, actor, "contract.occupant_added", contractId, person);
  });
}

/** Someone who moved out while the contract goes on. */
export async function removeOccupant(
  db: Database,
  actor: Actor,
  contractId: string,
  tenantId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const people = await lockPeople(tx, contractId);
    const person = people.find((other) => other.tenantId === tenantId);
    if (!person) {
      throw new BusinessRuleError("Người này không còn ở trong phòng");
    }
    if (person.isPrimary) {
      throw new BusinessRuleError(
        "Đây là người đứng tên hợp đồng. Cần đổi người đứng tên trước",
      );
    }
    await tx
      .delete(contractTenants)
      .where(
        and(
          eq(contractTenants.contractId, contractId),
          eq(contractTenants.tenantId, tenantId),
        ),
      );
    await recordAudit(tx, actor, "contract.occupant_removed", contractId, {
      tenantId,
      relation: person.relation,
    });
  });
}

async function lockPeople(tx: Database, contractId: string) {
  const { endedOn } = await lockContract(tx, contractId);
  if (endedOn) {
    throw new BusinessRuleError("Hợp đồng đã kết thúc nên không sửa được");
  }
  return tx
    .select()
    .from(contractTenants)
    .where(eq(contractTenants.contractId, contractId));
}

/** Changing the end by hand corrects what was last agreed on. */
async function correctLastRenewal(
  tx: Database,
  contractId: string,
  newEndDate: string | null,
) {
  const last = (await listRenewals(tx, contractId)).at(-1);
  if (last) {
    await tx
      .update(contractRenewals)
      .set({ newEndDate })
      .where(eq(contractRenewals.id, last.id));
  }
}

function assertDates(values: {
  startDate: string;
  plannedEndDate: string | null;
}) {
  if (values.plannedEndDate && values.plannedEndDate <= values.startDate) {
    throw new BusinessRuleError("Ngày kết thúc phải sau ngày bắt đầu");
  }
}

/** Locks the room, so that two requests cannot rent it at the same time. */
async function assertRoomIsFree(
  tx: Database,
  { roomId, startDate }: { roomId: string; startDate: string },
  ownId?: string,
) {
  const [room] = await tx
    .select()
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for("update");
  if (!room || room.archivedAt) {
    throw new BusinessRuleError("Phòng không còn được dùng");
  }
  const [other] = await tx
    .select({ endedOn: contracts.endedOn })
    .from(contracts)
    .where(
      and(
        eq(contracts.roomId, roomId),
        // A tenant may move in on the day the previous one leaves.
        or(isNull(contracts.endedOn), gt(contracts.endedOn, startDate)),
        ownId ? ne(contracts.id, ownId) : undefined,
      ),
    )
    .limit(1);
  if (other) {
    throw new BusinessRuleError(
      other.endedOn
        ? `Phòng ${room.number} có khách tới ngày ${formatDate(other.endedOn)}`
        : `Phòng ${room.number} đang có hợp đồng. Cần thanh lý hợp đồng đó trước`,
    );
  }
}

async function assertTenantsExist(tx: Database, tenantIds: string[]) {
  const found = await tx
    .select({ id: tenants.id })
    .from(tenants)
    .where(and(inArray(tenants.id, tenantIds), isNull(tenants.archivedAt)))
    .orderBy(tenants.id)
    .for("update");
  if (found.length !== new Set(tenantIds).size) {
    throw new BusinessRuleError("Có khách thuê không còn trong danh sách");
  }
}

async function saveTenants(
  tx: Database,
  contractId: string,
  tenantIds: string[],
) {
  const before = await tx
    .delete(contractTenants)
    .where(eq(contractTenants.contractId, contractId))
    .returning();
  await tx.insert(contractTenants).values(
    [...new Set(tenantIds)].map((tenantId, position) => ({
      contractId,
      tenantId,
      isPrimary: position === 0,
      relation:
        before.find((person) => person.tenantId === tenantId)?.relation ?? null,
    })),
  );
}

/** A handover discrepancy must never silently become the next tenant's consumption. */
async function checkHandover(
  db: Database,
  input: { roomId: string; startMeterIndex: number },
  reason?: string,
) {
  const [previous] = await db
    .select({ currentIndex: meterReadings.currentIndex })
    .from(meterReadings)
    .leftJoin(contracts, eq(contracts.id, meterReadings.contractId))
    .where(
      and(
        eq(meterReadings.roomId, input.roomId),
        isNull(meterReadings.voidedAt),
      ),
    )
    .orderBy(
      desc(meterReadings.period),
      desc(contracts.startDate),
      desc(meterReadings.kind),
      desc(meterReadings.createdAt),
    )
    .limit(1);
  if (!previous || previous.currentIndex === input.startMeterIndex) return null;
  if (
    reason === "Điện phòng trống" &&
    input.startMeterIndex < previous.currentIndex
  )
    throw new BusinessRuleError(
      "Chỉ số nhận phòng thấp hơn chỉ số trả phòng. Hãy kiểm tra lại hoặc chọn thay công tơ.",
    );
  if (!reason)
    throw new BusinessRuleError(
      `Chỉ số trước là ${previous.currentIndex}. Hãy kiểm tra số bàn giao và chọn lý do chênh lệch.`,
    );
  return { previousIndex: previous.currentIndex, reason };
}

function checkDeposit({
  deposit,
  agreedDeposit,
}: {
  deposit: number;
  agreedDeposit?: number | null;
}) {
  if (agreedDeposit != null && deposit > agreedDeposit)
    throw new BusinessRuleError("Số tiền cọc đã nhận vượt quá cọc thỏa thuận.");
}
