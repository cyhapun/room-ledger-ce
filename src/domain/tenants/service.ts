import { and, eq, getTableColumns, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, contractTenants, tenants } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { isOpen, loadContracts } from "@/domain/contracts/queries";
import { checkVersion, rowVersion } from "@/domain/edit-version";
import { BusinessRuleError } from "@/domain/errors";
import { today } from "@/lib/dates";
import type { Vault } from "@/lib/vault";

/** An identity card (9 or 12 digits) or a passport number. */
export const nationalIdSchema = z
  .string()
  .transform((text) => text.replace(/[\s.-]/g, "").toUpperCase())
  .pipe(
    z
      .string()
      .regex(
        /^(\d{9}|\d{12}|[A-Z]{1,2}\d{6,8})$/,
        "Cần 12 số (CCCD), 9 số (CMND) hoặc số hộ chiếu",
      ),
  );

export const phoneSchema = z
  .string()
  .transform((text) => text.replace(/[\s.()-]/g, ""))
  .pipe(z.string().regex(/^(0|\+)\d{8,14}$/, "Số điện thoại không đúng"));

export const tenantSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
  gender: z.string().trim().min(1).max(20).nullable(),
  birthYear: z.int().min(1900).max(2100).nullable(),
  /** Left out to keep the current number. */
  nationalId: nationalIdSchema.optional(),
  phone: phoneSchema.optional(),
});

const byName = new Intl.Collator("vi");

/** Everyone, by name, with masked numbers and the contracts they are in now. */
export async function listTenants(
  db: Database,
  vault: Vault,
  options: { archived: boolean },
) {
  const found = await db.select().from(tenants);
  const open = await loadContracts(db, isOpen(today()));
  return found
    .filter((tenant) => (tenant.archivedAt !== null) === options.archived)
    .map((tenant) => ({
      ...summary(tenant, vault),
      rooms: open
        .filter(({ tenants }) => tenants.some(({ id }) => id === tenant.id))
        .map(({ roomNumber }) => roomNumber),
    }))
    .sort((a, b) => byName.compare(a.fullName, b.fullName));
}

export async function findTenant(db: Database, vault: Vault, id: string) {
  if (!z.uuid().safeParse(id).success) {
    return undefined;
  }
  const [tenant] = await db
    .select({ ...getTableColumns(tenants), version: rowVersion })
    .from(tenants)
    .where(eq(tenants.id, id));
  return tenant && { ...summary(tenant, vault), version: tenant.version };
}

function summary(tenant: typeof tenants.$inferSelect, vault: Vault) {
  return {
    id: tenant.id,
    fullName: tenant.fullName,
    gender: tenant.gender,
    birthYear: tenant.birthYear,
    nationalId: mask(tenant.nationalIdEncrypted, vault),
    phone: mask(tenant.phoneEncrypted, vault),
    needsReview: tenant.needsReview,
    archived: tenant.archivedAt !== null,
  };
}

/** "079123456789" becomes "•••789". */
function mask(encrypted: string | null, vault: Vault): string | null {
  return encrypted && `•••${vault.decrypt(encrypted).slice(-3)}`;
}

/** The full numbers. Every request is logged. */
export async function revealTenant(
  db: Database,
  vault: Vault,
  actor: Actor,
  id: string,
): Promise<{ nationalId: string | null; phone: string | null }> {
  return db.transaction(async (tx) => {
    const tenant = await lockTenant(tx, id);
    await recordAudit(tx, actor, "tenant.revealed", id, {});
    const read = (value: string | null) => value && vault.decrypt(value);
    return {
      nationalId: read(tenant.nationalIdEncrypted),
      phone: read(tenant.phoneEncrypted),
    };
  });
}

export async function createTenant(
  db: Database,
  vault: Vault,
  actor: Actor,
  input: z.input<typeof tenantSchema>,
): Promise<{ id: string }> {
  const values = tenantSchema.parse(input);
  return db.transaction(async (tx) => {
    const columns = toColumns(values, vault);
    await assertNewNationalId(tx, columns.nationalIdDigest);
    const [tenant] = await tx
      .insert(tenants)
      .values(columns)
      .returning({ id: tenants.id });
    await recordAudit(tx, actor, "tenant.created", tenant.id, {
      fullName: values.fullName,
    });
    return tenant;
  });
}

/**
 * Adds people who are not listed yet together with something that needs them,
 * such as their contract. Nobody is added when that fails.
 */
export async function withNewTenants<T>(
  db: Database,
  vault: Vault,
  actor: Actor,
  people: readonly z.input<typeof tenantSchema>[],
  save: (tx: Database, tenantIds: string[]) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const ids: string[] = [];
    for (const person of people) {
      ids.push((await createTenant(tx, vault, actor, person)).id);
    }
    return save(tx, ids);
  });
}

export async function updateTenant(
  db: Database,
  vault: Vault,
  actor: Actor,
  id: string,
  input: z.input<typeof tenantSchema>,
  expectedVersion?: string,
): Promise<void> {
  const values = tenantSchema.parse(input);
  await db.transaction(async (tx) => {
    const before = await lockTenant(tx, id);
    checkVersion(before.version, expectedVersion);
    const columns = toColumns(values, vault);
    await assertNewNationalId(tx, columns.nationalIdDigest, id);
    await tx.update(tenants).set(columns).where(eq(tenants.id, id));
    await recordAudit(tx, actor, "tenant.updated", id, {
      before: {
        fullName: before.fullName,
        gender: before.gender,
        birthYear: before.birthYear,
      },
      after: {
        fullName: values.fullName,
        gender: values.gender,
        birthYear: values.birthYear,
      },
      nationalIdChanged: values.nationalId !== undefined,
      phoneChanged: values.phone !== undefined,
    });
  });
}

/** Hides a tenant, or shows them again. Contracts always keep the name. */
export async function setTenantArchived(
  db: Database,
  actor: Actor,
  id: string,
  archived: boolean,
  expectedVersion?: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const tenant = await lockTenant(tx, id);
    checkVersion(tenant.version, expectedVersion);
    if ((tenant.archivedAt !== null) === archived) {
      return;
    }
    if (archived) {
      const [open] = await tx
        .select({ id: contracts.id })
        .from(contracts)
        .innerJoin(
          contractTenants,
          eq(contractTenants.contractId, contracts.id),
        )
        .where(and(eq(contractTenants.tenantId, id), isOpen(today())))
        .limit(1);
      if (open) {
        throw new BusinessRuleError("Khách đang có hợp đồng");
      }
    }
    await tx
      .update(tenants)
      .set({ archivedAt: archived ? new Date() : null })
      .where(eq(tenants.id, id));
    await recordAudit(
      tx,
      actor,
      archived ? "tenant.archived" : "tenant.restored",
      id,
      { fullName: tenant.fullName },
    );
  });
}

function toColumns(values: z.output<typeof tenantSchema>, vault: Vault) {
  const { nationalId, phone, ...columns } = values;
  return {
    ...columns,
    ...(nationalId && {
      nationalIdEncrypted: vault.encrypt(nationalId),
      nationalIdDigest: vault.digest(nationalId),
    }),
    ...(phone && { phoneEncrypted: vault.encrypt(phone) }),
  };
}

/** The unique index refuses it too. This names the other tenant. */
async function assertNewNationalId(
  tx: Database,
  digest: string | undefined,
  ownId?: string,
) {
  if (!digest) {
    return;
  }
  const [other] = await tx
    .select({ fullName: tenants.fullName })
    .from(tenants)
    .where(
      and(
        eq(tenants.nationalIdDigest, digest),
        ownId ? ne(tenants.id, ownId) : undefined,
      ),
    )
    .limit(1);
  if (other) {
    throw new BusinessRuleError(
      `Số giấy tờ này đã có ở khách ${other.fullName}`,
    );
  }
}

async function lockTenant(tx: Database, id: string) {
  const [tenant] = await tx
    .select({ ...getTableColumns(tenants), version: rowVersion })
    .from(tenants)
    .where(eq(tenants.id, id))
    .for("update");
  if (!tenant) {
    throw new BusinessRuleError("Không tìm thấy khách thuê");
  }
  return tenant;
}
