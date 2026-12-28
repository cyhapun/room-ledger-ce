import {
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
} from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  contractRenewals,
  contracts,
  contractTenants,
  rooms,
  tenants,
} from "@/db/schema";

/** A contract that has not ended by the given day. */
export function isOpen(day: string) {
  return or(isNull(contracts.endedOn), gt(contracts.endedOn, day));
}

/** Contracts with their room and people. The person on invoices comes first. */
export async function loadContracts(db: Database, condition?: SQL) {
  const found = await db
    .select({ contract: contracts, roomNumber: rooms.number })
    .from(contracts)
    .innerJoin(rooms, eq(rooms.id, contracts.roomId))
    .where(condition)
    .orderBy(asc(contracts.startDate));
  const people = await db
    .select({
      contractId: contractTenants.contractId,
      isPrimary: contractTenants.isPrimary,
      relation: contractTenants.relation,
      id: tenants.id,
      fullName: tenants.fullName,
    })
    .from(contractTenants)
    .innerJoin(tenants, eq(tenants.id, contractTenants.tenantId))
    .where(
      inArray(
        contractTenants.contractId,
        found.map(({ contract }) => contract.id),
      ),
    )
    .orderBy(asc(tenants.fullName));
  return found.map(({ contract, roomNumber }) => ({
    ...contract,
    roomNumber,
    tenants: people
      .filter((person) => person.contractId === contract.id)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
      .map(({ contractId: _, ...person }) => person),
  }));
}

export type ContractSummary = Awaited<ReturnType<typeof loadContracts>>[number];

/** Every contract the tenant was in, newest first. */
export async function tenantContracts(db: Database, tenantId: string) {
  const own = db
    .select({ id: contractTenants.contractId })
    .from(contractTenants)
    .where(eq(contractTenants.tenantId, tenantId));
  return (await loadContracts(db, inArray(contracts.id, own))).reverse();
}

/** The renewals of a contract, oldest first. */
export async function listRenewals(db: Database, contractId: string) {
  return db
    .select()
    .from(contractRenewals)
    .where(eq(contractRenewals.contractId, contractId))
    .orderBy(asc(contractRenewals.createdAt));
}

const byRoom = new Intl.Collator("vi", { numeric: true });

/** Active contracts by room, or ended ones with the latest first. */
export async function listContracts(db: Database, options: { ended: boolean }) {
  if (options.ended) {
    const ended = await loadContracts(db, isNotNull(contracts.endedOn));
    return ended.sort((a, b) =>
      String(b.endedOn).localeCompare(String(a.endedOn)),
    );
  }
  const active = await loadContracts(db, isNull(contracts.endedOn));
  return active.sort((a, b) => byRoom.compare(a.roomNumber, b.roomNumber));
}
