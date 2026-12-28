import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, meterReadings } from "@/db/schema";
import { listContracts, loadContracts } from "@/domain/contracts/queries";
import { billableMonths } from "./invoices";
import { dueDate } from "./period";
import { loadInvoices, outstandingDebt } from "./queries";

/** One invoice with its contract and the other invoices still unpaid. */
export async function findInvoice(db: Database, id: string) {
  if (!z.uuid().safeParse(id).success) {
    return undefined;
  }
  const [invoice] = await loadInvoices(db, eq(invoices.id, id));
  if (!invoice) {
    return undefined;
  }
  const [contract] = await loadContracts(
    db,
    eq(contracts.id, invoice.contractId),
  );
  const [reading] = invoice.readingId
    ? await db
        .select()
        .from(meterReadings)
        .where(eq(meterReadings.id, invoice.readingId))
    : [];
  const debt = await outstandingDebt(db, invoice.contractId, invoice.id);
  return { ...invoice, contract, reading, otherDebt: debt.total };
}

export type InvoiceFilter = "open" | "month" | "all" | "void";

/** Newest first. `open` means money is still owed, by either side. */
export async function listInvoices(
  db: Database,
  filter: InvoiceFilter,
  period: string,
) {
  const found = await loadInvoices(
    db,
    filter === "month"
      ? and(eq(invoices.period, period), isNull(invoices.voidedAt))
      : undefined,
  );
  const rows = found.filter((invoice) =>
    filter === "void"
      ? invoice.voidedAt !== null
      : invoice.voidedAt === null && (filter !== "open" || invoice.due !== 0),
  );
  const byId = new Map(
    (await loadContracts(db)).map((contract) => [contract.id, contract]),
  );
  return rows.reverse().flatMap((invoice) => {
    const contract = byId.get(invoice.contractId);
    return contract ? [{ ...invoice, contract }] : [];
  });
}

/** Active contracts with a month to bill up to the given one, by due date. */
export async function contractsToBill(db: Database, period: string) {
  const active = await listContracts(db, { ended: false });
  const billed = await loadInvoices(
    db,
    and(eq(invoices.kind, "monthly"), isNull(invoices.voidedAt)),
  );
  return active
    .flatMap((contract) => {
      const months = billableMonths(
        contract,
        billed
          .filter((invoice) => invoice.contractId === contract.id)
          .map((invoice) => invoice.period),
        period,
      );
      // Gaps in imported invoices are part of the old records, not work to do.
      const next = months.at(contract.legacyId ? -1 : 0);
      return next && next <= period
        ? [{ contract, period: next, dueOn: dueDate(contract.startDate, next) }]
        : [];
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** The contracts of a room with their debts, and its invoices. Newest first. */
export async function roomHistory(db: Database, roomId: string) {
  const own = (await loadContracts(db, eq(contracts.roomId, roomId))).reverse();
  const issued = await loadInvoices(
    db,
    and(
      inArray(
        invoices.contractId,
        own.map(({ id }) => id),
      ),
      isNull(invoices.voidedAt),
    ),
  );
  return {
    contracts: own.map((contract) => ({
      ...contract,
      debt: issued
        .filter(({ contractId, due }) => contractId === contract.id && due > 0)
        .reduce((sum, { due }) => sum + due, 0),
    })),
    invoices: issued.reverse(),
  };
}

/** What each contract still owes. Contracts without debt are left out. */
export async function debtByContract(
  db: Database,
): Promise<Map<string, number>> {
  const debts = new Map<string, number>();
  for (const { contractId, due } of await loadInvoices(
    db,
    isNull(invoices.voidedAt),
  )) {
    if (due > 0) {
      debts.set(contractId, (debts.get(contractId) ?? 0) + due);
    }
  }
  return debts;
}
