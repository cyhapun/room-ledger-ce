import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { auditLog, contracts, invoices, meterReadings } from "@/db/schema";
import {
  type ContractSummary,
  listContracts,
  loadContracts,
} from "@/domain/contracts/queries";
import { billableMonths } from "./invoices";
import { type PaymentStatus, paymentStatus } from "./payment-status";
import { hasSettlement } from "./payments";
import { dueDate, periodOf } from "./period";
import { loadInvoices, outstandingDebt } from "./queries";

const checkoutSchema = z.object({
  endedOn: z.string(),
  deposit: z.number(),
  agreement: z.object({ retain: z.number() }).nullish(),
  collected: z
    .object({
      period: z.string(),
      paid: z.number(),
      total: z.number().optional(),
      rent: z.number(),
      water: z.number(),
    })
    .nullish(),
});

async function checkoutDetails(
  db: Database,
  contractId: string,
  invoiceId: string,
) {
  const events = await db
    .select({ details: auditLog.details })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.entityId, contractId),
        eq(auditLog.action, "contract.settled"),
      ),
    );
  for (const { details } of events) {
    if (
      z.object({ invoiceId: z.literal(invoiceId) }).safeParse(details).success
    ) {
      return checkoutSchema.safeParse(details).data;
    }
  }
}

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
  const [correction] =
    invoice.kind === "monthly"
      ? await db
          .select({ previous: auditLog.entityId })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.action, "invoice.corrected"),
              sql`${auditLog.details}->>'replacedBy' = ${id}`,
            ),
          )
          .limit(1)
      : [];

  const settled =
    Boolean(contract.endedOn) &&
    invoice.kind === "monthly" &&
    !invoice.needsReview &&
    (await hasSettlement(db, contract.id));
  return {
    ...invoice,
    contract,
    reading,
    checkout:
      invoice.kind === "settlement"
        ? await checkoutDetails(db, contract.id, id)
        : undefined,
    previousInvoiceId: correction?.previous,
    otherDebt: debt.total,
    otherRefunds: debt.refunds,
    settled,
  };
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

/** The first month without an invoice, billed or not yet due. */
function nextToBill(
  contract: ContractSummary,
  billed: readonly string[],
  period: string,
) {
  // Gaps in imported invoices are part of the old records, not work to do.
  const next = billableMonths(contract, billed, period).at(
    contract.legacyId ? -1 : 0,
  );
  return next
    ? { period: next, dueOn: dueDate(contract.startDate, next) }
    : null;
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
      const next = nextToBill(
        contract,
        billed
          .filter((invoice) => invoice.contractId === contract.id)
          .map((invoice) => invoice.period),
        period,
      );
      return next && next.period <= period ? [{ contract, ...next }] : [];
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** The payment status of each given contract on that day, by contract id. */
export async function paymentStatuses(
  db: Database,
  among: readonly ContractSummary[],
  day: string,
): Promise<Map<string, PaymentStatus>> {
  const issued = await loadInvoices(db, isNull(invoices.voidedAt));
  return new Map(
    among.map((contract) => {
      const own = issued.filter(({ contractId }) => contractId === contract.id);
      const ended = contract.endedOn !== null;
      const next = ended
        ? null
        : nextToBill(
            contract,
            own
              .filter(({ kind }) => kind === "monthly")
              .map((invoice) => invoice.period),
            periodOf(day),
          );
      return [
        contract.id,
        paymentStatus(
          { ended, invoices: own, nextDueOn: next?.dueOn ?? null },
          day,
        ),
      ];
    }),
  );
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
