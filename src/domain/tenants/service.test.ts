import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { assert, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { auditLog, contracts, contractTenants, tenants } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { actor, addContract } from "@/domain/billing/testing";
import { createVault } from "@/lib/vault";
import {
  createTenant,
  findTenant,
  listTenants,
  revealTenant,
  setTenantArchived,
  updateTenant,
  withNewTenants,
} from "./service";

const vault = createVault(randomBytes(32).toString("base64"));
const person = {
  fullName: "Người Thuê",
  gender: null,
  birthYear: null,
};

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

const add = (values = {}) =>
  createTenant(db, vault, actor, { ...person, ...values });

describe("tenants", () => {
  it("encrypts and masks numbers, and logs when they are shown", async () => {
    const { id } = await add({
      nationalId: "000 000 000 123",
      phone: "0900.000.456",
    });
    const [stored] = await db.select().from(tenants).where(eq(tenants.id, id));
    const persisted = JSON.stringify(stored);
    expect(persisted).not.toContain("000000000123");
    expect(persisted).not.toContain("0900000456");
    expect(persisted).not.toContain("000 000 000 123");
    expect(persisted).not.toContain("0900.000.456");
    expect(await findTenant(db, vault, id)).toMatchObject({
      nationalId: "•••123",
      phone: "•••456",
    });
    expect(await revealTenant(db, vault, actor, id)).toEqual({
      nationalId: "000000000123",
      phone: "0900000456",
    });
    const log = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, id));
    expect(log.map(({ action }) => action).sort()).toEqual([
      "tenant.created",
      "tenant.revealed",
    ]);
    expect(JSON.stringify(log)).not.toMatch(/0900000456|000000000123/);
  });

  it("names the tenant who already has a national ID", async () => {
    const nationalId = "000000000777";
    const first = await add({ fullName: "Khách Cũ", nationalId });
    const second = await add();
    await expect(add({ nationalId: "000 000 000 777" })).rejects.toThrow(
      "Khách Cũ",
    );
    const change = { ...person, nationalId };
    await expect(
      updateTenant(db, vault, actor, second.id, change),
    ).rejects.toThrow("Khách Cũ");
    await updateTenant(db, vault, actor, first.id, change);
  });

  it("keeps numbers that are left out of a change", async () => {
    const { id } = await add({ phone: "0900000111" });
    await updateTenant(db, vault, actor, id, {
      ...person,
      fullName: "Tên Mới",
      birthYear: 1990,
    });
    expect(await findTenant(db, vault, id)).toMatchObject({
      fullName: "Tên Mới",
      birthYear: 1990,
      phone: "•••111",
    });
  });

  it.each([
    { nationalId: "12345" },
    { phone: "123" },
    { fullName: " " },
    { birthYear: 90 },
  ])("refuses %j", async (values) => {
    await expect(add(values)).rejects.toThrow();
  });

  it("hides a tenant only after their contract ends", async () => {
    const { id } = await add();
    const contract = await addContract(db, { startDate: "2026-01-01" });
    await db
      .insert(contractTenants)
      .values({ contractId: contract.id, tenantId: id });
    const listed = await listTenants(db, vault, { archived: false });
    expect(listed.find((tenant) => tenant.id === id)?.rooms).toHaveLength(1);
    await expect(setTenantArchived(db, actor, id, true)).rejects.toThrow(
      "đang có hợp đồng",
    );
    await db
      .update(contracts)
      .set({ endedOn: "2026-02-01" })
      .where(eq(contracts.id, contract.id));
    await setTenantArchived(db, actor, id, true);
    const hidden = await listTenants(db, vault, { archived: true });
    expect(hidden.map((tenant) => tenant.id)).toEqual([id]);
  });
});

describe("withNewTenants", () => {
  it("adds people together with what needs them", async () => {
    const ids = await withNewTenants(
      db,
      vault,
      actor,
      [
        { ...person, fullName: "Mới Một" },
        { ...person, fullName: "Mới Hai" },
      ],
      async (_, tenantIds) => tenantIds,
    );
    expect(await findTenant(db, vault, ids[0])).toMatchObject({
      fullName: "Mới Một",
    });
    expect(ids).toHaveLength(2);
  });

  it("adds nobody when that fails", async () => {
    await expect(
      withNewTenants(
        db,
        vault,
        actor,
        [{ ...person, fullName: "Không Lưu" }],
        async () => {
          throw new Error("refused");
        },
      ),
    ).rejects.toThrow("refused");
    const listed = await listTenants(db, vault, { archived: false });
    expect(listed.map(({ fullName }) => fullName)).not.toContain("Không Lưu");
  });
});

it("detects a number change even when its masked digits match", async () => {
  const { id } = await add({ phone: "0900000123" });
  const old = await findTenant(db, vault, id);
  assert.isDefined(old);
  await updateTenant(
    db,
    vault,
    actor,
    id,
    { ...person, phone: "0901000123" },
    old.version,
  );
  await expect(
    updateTenant(db, vault, actor, id, person, old.version),
  ).rejects.toThrow("đã thay đổi");
  await expect(
    setTenantArchived(db, actor, id, true, old.version),
  ).rejects.toThrow("đã thay đổi");
  expect(await revealTenant(db, vault, actor, id)).toMatchObject({
    phone: "0901000123",
  });
});
