import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  contracts,
  invoiceLines,
  invoices,
  meterReadings,
  payments,
  tariffs,
} from "@/db/schema";
import { BusinessRuleError } from "@/domain/errors";
import { invoiceBalance, invoiceTotal, usageOf } from "./calculate";
import { rateFor } from "./settlement-utilities";

/** Locks the contract, so that its invoices change one request at a time. */
export async function lockContract(tx: Database, contractId: string) {
  const [contract] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .for("update");
  if (!contract) {
    throw new BusinessRuleError("Không tìm thấy hợp đồng");
  }
  return contract;
}

export async function lockInvoice(tx: Database, invoiceId: string) {
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .for("update");
  if (!invoice) {
    throw new BusinessRuleError("Không tìm thấy hóa đơn");
  }
  return invoice;
}

/** The prices on the first day of the month. A room price comes first. */
export async function findTariff(db: Database, roomId: string, period: string) {
  return rateFor(await roomRates(db, roomId), period);
}

export function roomRates(db: Database, roomId: string) {
  return db
    .select({
      effectiveFrom: tariffs.effectiveFrom,
      electricityPrice: tariffs.electricityPrice,
      waterFee: tariffs.waterFee,
    })
    .from(tariffs)
    .where(or(eq(tariffs.roomId, roomId), isNull(tariffs.roomId)))
    .orderBy(sql`${tariffs.roomId} IS NULL`, desc(tariffs.effectiveFrom));
}

export async function contractReadings(db: Database, contractId: string) {
  return db
    .select()
    .from(meterReadings)
    .where(
      and(
        eq(meterReadings.contractId, contractId),
        isNull(meterReadings.voidedAt),
      ),
    )
    .orderBy(asc(meterReadings.period), asc(meterReadings.currentIndex));
}

/** The index the next reading starts from. */
export async function lastIndex(
  db: Database,
  contract: Pick<typeof contracts.$inferSelect, "id" | "startMeterIndex">,
): Promise<number> {
  const last = (await contractReadings(db, contract.id)).at(-1);
  return last?.currentIndex ?? contract.startMeterIndex;
}

export async function loadInvoices(db: Database, condition?: SQL) {
  const found = await db
    .select()
    .from(invoices)
    .where(condition)
    .orderBy(asc(invoices.period), asc(invoices.issuedAt));
  const ids = found.map((invoice) => invoice.id);
  const lines = await db
    .select()
    .from(invoiceLines)
    .where(inArray(invoiceLines.invoiceId, ids))
    .orderBy(asc(invoiceLines.position));
  const paid = await db
    .select()
    .from(payments)
    .where(inArray(payments.invoiceId, ids))
    .orderBy(asc(payments.createdAt));

  return found.map((invoice) => {
    const ownLines = lines.filter((line) => line.invoiceId === invoice.id);
    const ownPayments = paid.filter(
      (payment) => payment.invoiceId === invoice.id,
    );
    const total = invoiceTotal(ownLines);
    const amounts = ownPayments.map((payment) => payment.amount);
    const { paid: closed, ...balance } = invoiceBalance(total, amounts);
    const moved = invoiceTotal(
      ownPayments.filter((payment) => payment.method === "settlement"),
    );
    return {
      ...invoice,
      lines: ownLines,
      payments: ownPayments,
      total,
      ...balance,
      /** Money received. A debt moved to the settlement is not money. */
      paid: closed - moved,
      movedToSettlement: moved,
    };
  });
}

export async function getInvoice(db: Database, invoiceId: string) {
  const [invoice] = await loadInvoices(db, eq(invoices.id, invoiceId));
  if (!invoice) {
    throw new BusinessRuleError("Không tìm thấy hóa đơn");
  }
  return invoice;
}

/** Every invoice of the contract that is not void, oldest first. */
export async function contractInvoices(db: Database, contractId: string) {
  return loadInvoices(
    db,
    and(eq(invoices.contractId, contractId), isNull(invoices.voidedAt)),
  );
}

/** Unpaid invoices, shown next to a new one instead of being added to it. */
export async function outstandingDebt(
  db: Database,
  contractId: string,
  exceptInvoiceId?: string,
) {
  const others = (await contractInvoices(db, contractId)).filter(
    (invoice) => invoice.id !== exceptInvoiceId,
  );
  const unpaid = others.filter((invoice) => invoice.due > 0);
  return {
    total: unpaid.reduce((sum, invoice) => sum + invoice.due, 0),
    invoices: unpaid,
    refunds: openRefunds(others),
  };
}

export function openRefunds(
  bills: Awaited<ReturnType<typeof contractInvoices>>,
) {
  return bills
    .filter(
      (bill) => bill.kind === "monthly" && bill.due < 0 && !bill.needsReview,
    )
    .map((bill) => ({
      invoiceId: bill.id,
      period: bill.period,
      amount: -bill.due,
    }));
}

/** One validated monthly reading per contract for exactly the requested month. */
export async function monthlyElectricityByContract(
  db: Database,
  contractIds: string[],
  period: string,
) {
  if (!contractIds.length)
    return new Map<string, { index: number; usage: number }>();
  const rows = await db
    .select({
      contractId: meterReadings.contractId,
      previousIndex: meterReadings.previousIndex,
      currentIndex: meterReadings.currentIndex,
      replacedMeterUsage: meterReadings.replacedMeterUsage,
    })
    .from(meterReadings)
    .where(
      and(
        inArray(meterReadings.contractId, contractIds),
        eq(meterReadings.period, period),
        eq(meterReadings.kind, "monthly"),
        eq(meterReadings.needsReview, false),
        isNull(meterReadings.voidedAt),
      ),
    );
  const result = new Map<string, { index: number; usage: number }>();
  for (const reading of rows) {
    if (reading.contractId !== null)
      result.set(reading.contractId, {
        index: reading.currentIndex,
        usage: usageOf(reading),
      });
  }
  return result;
}
