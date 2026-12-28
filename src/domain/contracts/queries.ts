import { asc, eq, gt, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { contracts, contractTenants, rooms, tenants } from "@/db/schema";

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
      .map(({ id, fullName }) => ({ id, fullName })),
  }));
}

export type ContractSummary = Awaited<ReturnType<typeof loadContracts>>[number];
