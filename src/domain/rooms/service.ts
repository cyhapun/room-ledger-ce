import { and, asc, eq, getTableColumns, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, meterReadings, rooms } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { isOpen, loadContracts } from "@/domain/contracts/queries";
import { checkVersion, rowVersion } from "@/domain/edit-version";
import { BusinessRuleError } from "@/domain/errors";
import { today } from "@/lib/dates";

export const roomSchema = z.object({
  number: z.string().trim().min(1).max(50),
  listPrice: z.int().min(0).max(1_000_000_000),
});

const byNumber = new Intl.Collator("vi", { numeric: true });

/** Rooms in number order, each with the contract that occupies it. */
export async function listRooms(db: Database, options: { archived: boolean }) {
  const now = today();
  const found = await db.select().from(rooms);
  const current = (await loadContracts(db, isOpen(now)))
    // Imported contracts can overlap. The newest reliable one wins.
    .sort((a, b) => Number(b.needsReview) - Number(a.needsReview));
  const readings = await db
    .select({
      roomId: meterReadings.roomId,
      contractId: meterReadings.contractId,
      currentIndex: meterReadings.currentIndex,
    })
    .from(meterReadings)
    .leftJoin(contracts, eq(contracts.id, meterReadings.contractId))
    .where(isNull(meterReadings.voidedAt))
    // A settlement follows the monthly reading even when the meter reset.
    .orderBy(
      asc(meterReadings.period),
      asc(contracts.startDate),
      asc(meterReadings.kind),
      asc(meterReadings.createdAt),
    );

  return found
    .filter((room) => (room.archivedAt !== null) === options.archived)
    .map((room) => {
      const own = current.filter((contract) => contract.roomId === room.id);
      const occupant = own.filter(({ startDate }) => startDate <= now).at(-1);
      const lastReading = readings.findLast(
        (reading) =>
          reading.roomId === room.id &&
          (!occupant || reading.contractId === occupant.id),
      );
      return {
        id: room.id,
        number: room.number,
        listPrice: room.listPrice,
        status: occupant
          ? ("rented" as const)
          : own.length > 0
            ? ("reserved" as const)
            : ("empty" as const),
        tenantName: (occupant ?? own[0])?.tenants[0]?.fullName ?? null,
        /** People living with the one named above. */
        others: Math.max(((occupant ?? own[0])?.tenants.length ?? 0) - 1, 0),
        rent: occupant?.rent ?? null,
        meterIndex:
          lastReading?.currentIndex ?? occupant?.startMeterIndex ?? null,
      };
    })
    .sort((a, b) => byNumber.compare(a.number, b.number));
}

export async function findRoom(db: Database, id: string) {
  if (!z.uuid().safeParse(id).success) {
    return undefined;
  }
  const [room] = await db
    .select({ ...getTableColumns(rooms), version: rowVersion })
    .from(rooms)
    .where(eq(rooms.id, id));
  return room;
}

function numberTaken(number: string) {
  return new BusinessRuleError(`Đã có phòng ${number}`);
}

export async function createRoom(
  db: Database,
  actor: Actor,
  input: z.input<typeof roomSchema>,
): Promise<{ id: string }> {
  const values = roomSchema.parse(input);
  return db.transaction(async (tx) => {
    const [room] = await tx
      .insert(rooms)
      .values(values)
      .onConflictDoNothing({ target: rooms.number })
      .returning({ id: rooms.id });
    if (!room) {
      throw numberTaken(values.number);
    }
    await recordAudit(tx, actor, "room.created", room.id, values);
    return room;
  });
}

/** The price is a suggestion for new contracts. Current rents do not change. */
export async function updateRoom(
  db: Database,
  actor: Actor,
  id: string,
  input: z.input<typeof roomSchema>,
  expectedVersion?: string,
): Promise<void> {
  const values = roomSchema.parse(input);
  await db.transaction(async (tx) => {
    const before = await lockRoom(tx, id);
    checkVersion(before.version, expectedVersion);
    const [other] = await tx
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.number, values.number));
    if (other && other.id !== id) {
      throw numberTaken(values.number);
    }
    await tx.update(rooms).set(values).where(eq(rooms.id, id));
    await recordAudit(tx, actor, "room.updated", id, {
      before: { number: before.number, listPrice: before.listPrice },
      after: values,
    });
  });
}

/** Takes a room out of use, or puts it back. Its history always remains. */
export async function setRoomArchived(
  db: Database,
  actor: Actor,
  id: string,
  archived: boolean,
  expectedVersion?: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const room = await lockRoom(tx, id);
    checkVersion(room.version, expectedVersion);
    if ((room.archivedAt !== null) === archived) {
      return;
    }
    if (archived) {
      const [open] = await tx
        .select({ id: contracts.id })
        .from(contracts)
        .where(and(eq(contracts.roomId, id), isOpen(today())))
        .limit(1);
      if (open) {
        throw new BusinessRuleError(
          "Phòng đang có hợp đồng. Cần thanh lý hợp đồng trước",
        );
      }
    }
    await tx
      .update(rooms)
      .set({ archivedAt: archived ? new Date() : null })
      .where(eq(rooms.id, id));
    await recordAudit(
      tx,
      actor,
      archived ? "room.archived" : "room.restored",
      id,
      { number: room.number },
    );
  });
}

async function lockRoom(tx: Database, id: string) {
  const [room] = await tx
    .select({ ...getTableColumns(rooms), version: rowVersion })
    .from(rooms)
    .where(eq(rooms.id, id))
    .for("update");
  if (!room) {
    throw new BusinessRuleError("Không tìm thấy phòng");
  }
  return room;
}
