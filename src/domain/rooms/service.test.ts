import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, contracts, contractTenants, tenants } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { actor, addContract } from "@/domain/billing/testing";
import {
  createRoom,
  findRoom,
  listRooms,
  setRoomArchived,
  updateRoom,
} from "./service";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

const add = (number: string) =>
  createRoom(db, actor, { number, listPrice: 2_000_000 });
const find = async (id: string, archived = false) =>
  (await listRooms(db, { archived })).find((room) => room.id === id);

describe("rooms", () => {
  it("lists a new room as empty, in number order", async () => {
    const ten = await add("A10");
    const two = await add("A2");
    expect(await find(two.id)).toMatchObject({
      status: "empty",
      tenantName: null,
      rent: null,
    });
    const ids = (await listRooms(db, { archived: false })).map(({ id }) => id);
    expect(ids.indexOf(two.id)).toBeLessThan(ids.indexOf(ten.id));
  });

  it("refuses a number in use", async () => {
    await add("B1");
    const other = await add("B2");
    const values = { number: "B1", listPrice: 1 };
    await expect(add("B1")).rejects.toThrow("Đã có phòng B1");
    await expect(updateRoom(db, actor, other.id, values)).rejects.toThrow(
      "Đã có phòng B1",
    );
  });

  it("keeps the rent of the tenant when the price changes", async () => {
    const contract = await addContract(db, { startDate: "2026-01-01" });
    const [tenant] = await db
      .insert(tenants)
      .values({ fullName: "Người Thuê" })
      .returning();
    await db.insert(contractTenants).values({
      contractId: contract.id,
      tenantId: tenant.id,
      isPrimary: true,
    });
    await updateRoom(db, actor, contract.roomId, {
      number: "C1",
      listPrice: 9_000_000,
    });
    expect(await find(contract.roomId)).toMatchObject({
      listPrice: 9_000_000,
      rent: 2_000_000,
      status: "rented",
      tenantName: "Người Thuê",
      meterIndex: 1000,
    });
  });

  it("tells reserved and vacated rooms apart", async () => {
    const reserved = await addContract(db, { startDate: "2999-01-01" });
    const vacated = await addContract(db, {
      startDate: "2026-01-01",
      endedOn: "2026-02-01",
    });
    expect((await find(reserved.roomId))?.status).toBe("reserved");
    expect((await find(vacated.roomId))?.status).toBe("empty");
  });

  it("archives an empty room and puts it back", async () => {
    const { id } = await add("D1");
    await setRoomArchived(db, actor, id, true);
    expect(await find(id)).toBeUndefined();
    expect(await find(id, true)).toBeDefined();
    await setRoomArchived(db, actor, id, false);
    expect(await find(id)).toBeDefined();
    const entries = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, id));
    expect(entries.map((entry) => entry.action).sort()).toEqual([
      "room.archived",
      "room.created",
      "room.restored",
    ]);
  });

  it("refuses to archive a rented room", async () => {
    const { roomId } = await addContract(db, { startDate: "2026-01-01" });
    await expect(setRoomArchived(db, actor, roomId, true)).rejects.toThrow(
      "đang có hợp đồng",
    );
    await db
      .update(contracts)
      .set({ endedOn: "2026-02-01" })
      .where(eq(contracts.roomId, roomId));
    await setRoomArchived(db, actor, roomId, true);
  });

  it("finds nothing for a malformed id", async () => {
    expect(await findRoom(db, "abc")).toBeUndefined();
  });
});
