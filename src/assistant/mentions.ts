import "server-only";
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  invoices,
  rooms,
  tenants,
} from "@/db/schema";
import { today } from "@/lib/dates";
import type { Mention } from "./privacy";

export async function listMentions(db: Database): Promise<Mention[]> {
  const active = and(
    isNull(rooms.archivedAt),
    isNull(contracts.endedOn),
    lte(contracts.startDate, today()),
  );
  const [allRooms, leases, people, bills] = await Promise.all([
    db
      .select({ id: rooms.id, number: rooms.number })
      .from(rooms)
      .where(isNull(rooms.archivedAt)),
    db
      .select({ id: contracts.id, number: rooms.number })
      .from(contracts)
      .innerJoin(rooms, eq(rooms.id, contracts.roomId))
      .where(active),
    db
      .select({
        id: tenants.id,
        name: tenants.fullName,
        contractId: contracts.id,
        number: rooms.number,
      })
      .from(contractTenants)
      .innerJoin(tenants, eq(tenants.id, contractTenants.tenantId))
      .innerJoin(contracts, eq(contracts.id, contractTenants.contractId))
      .innerJoin(rooms, eq(rooms.id, contracts.roomId))
      .where(and(active, isNull(tenants.archivedAt))),
    db
      .select({
        id: invoices.id,
        number: rooms.number,
        period: invoices.period,
      })
      .from(invoices)
      .innerJoin(contracts, eq(contracts.id, invoices.contractId))
      .innerJoin(rooms, eq(rooms.id, contracts.roomId))
      .where(
        and(
          isNull(rooms.archivedAt),
          isNull(invoices.voidedAt),
          eq(invoices.kind, "monthly"),
        ),
      )
      .orderBy(desc(invoices.period), desc(invoices.issuedAt), invoices.id)
      .limit(90),
  ]);
  const options: Mention[] = [
    ...allRooms
      .sort((a, b) => Number(a.number) - Number(b.number))
      .map(({ id, number }) => ({
        kind: "room" as const,
        id,
        room: Number(number),
        label: `Phòng ${number}`,
      })),
    ...people.map(({ id, name, number, contractId }) => ({
      kind: "tenant" as const,
      id,
      room: Number(number),
      label: name,
      contractId,
      detail: `Phòng ${number}`,
    })),
    ...leases.map(({ id, number }) => ({
      kind: "contract" as const,
      id,
      room: Number(number),
      contractId: id,
      label: `Hợp đồng P.${number}`,
    })),
    ...bills.map(({ id, number, period }) => ({
      kind: "invoice" as const,
      id,
      room: Number(number),
      period,
      label: `Hóa đơn P.${number} · ${period.slice(5)}/${period.slice(0, 4)}`,
    })),
  ];
  return options.filter(
    (item) =>
      Number.isInteger(item.room) &&
      item.room >= 1 &&
      item.room <= 99 &&
      (item.kind !== "tenant" ||
        people.filter((person) => person.id === item.id).length === 1),
  );
}
