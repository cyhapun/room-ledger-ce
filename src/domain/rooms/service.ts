import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  meterReadings,
  rooms,
  tenants,
} from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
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
  const current = await db
    .select({ contract: contracts, tenantName: tenants.fullName })
    .from(contracts)
    .leftJoin(
      contractTenants,
      and(
        eq(contractTenants.contractId, contracts.id),
        eq(contractTenants.isPrimary, true),
      ),
    )
    .leftJoin(tenants, eq(tenants.id, contractTenants.tenantId))
    .where(isOpen(now))
    // Imported contracts can overlap. The newest reliable one wins.
    .orderBy(asc(contracts.needsReview), asc(contracts.startDate));
  const readings = await db
    .select()
    .from(meterReadings)
    .where(isNull(meterReadings.voidedAt));

  return found
    .filter((room) => (room.archivedAt !== null) === options.archived)
    .map((room) => {
      const own = current.filter(({ contract }) => contract.roomId === room.id);
      const started = own.filter(({ contract }) => contract.startDate <= now);
      const reliable = started.filter(({ contract }) => !contract.needsReview);
      const occupant = reliable.at(-1) ?? started.at(-1);
      const lastReading = readings
        .filter((reading) => reading.roomId === room.id)
        .sort(
          (a, b) =>
            a.period.localeCompare(b.period) || a.currentIndex - b.currentIndex,
        )
        .at(-1);
      return {
        id: room.id,
        number: room.number,
        listPrice: room.listPrice,
        status: occupant
          ? ("rented" as const)
          : own.length > 0
            ? ("reserved" as const)
            : ("empty" as const),
        tenantName: (occupant ?? own[0])?.tenantName ?? null,
        rent: occupant?.contract.rent ?? null,
        meterIndex:
          lastReading?.currentIndex ??
          occupant?.contract.startMeterIndex ??
          null,
      };
    })
    .sort((a, b) => byNumber.compare(a.number, b.number));
}

/** A contract that has not ended by the given day. */
function isOpen(day: string) {
  return or(isNull(contracts.endedOn), gt(contracts.endedOn, day));
}

export async function findRoom(db: Database, id: string) {
  if (!z.uuid().safeParse(id).success) {
    return undefined;
  }
  const [room] = await db.select().from(rooms).where(eq(rooms.id, id));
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
): Promise<void> {
  const values = roomSchema.parse(input);
  await db.transaction(async (tx) => {
    const before = await lockRoom(tx, id);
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
): Promise<void> {
  await db.transaction(async (tx) => {
    const room = await lockRoom(tx, id);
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
    .select()
    .from(rooms)
    .where(eq(rooms.id, id))
    .for("update");
  if (!room) {
    throw new BusinessRuleError("Không tìm thấy phòng");
  }
  return room;
}
