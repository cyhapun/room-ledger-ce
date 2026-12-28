import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  contracts,
  invoiceLines,
  invoices,
  meterReadings,
  payments,
} from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import {
  electricityLine,
  type InvoiceLine,
  invoiceTotal,
  type MeterReading,
  rentLine,
  waterLine,
} from "./calculate";
import {
  addMonths,
  formatPeriod,
  monthsBetween,
  PERIOD_PATTERN,
  periodOf,
} from "./period";
import {
  contractInvoices,
  contractReadings,
  findTariff,
  getInvoice,
  lockContract,
  lockInvoice,
} from "./queries";
import { buildReading, readingSchema } from "./reading";

export const monthlyInvoiceSchema = z.object({
  contractId: z.uuid(),
  /** The month of the rent. Utilities are those of the month before. */
  period: z.string().regex(PERIOD_PATTERN),
  /** Left out for the first month only: nothing has been used yet. */
  reading: readingSchema.optional(),
});

type Contract = typeof contracts.$inferSelect;

/** What the invoice would hold, for the owner to check before issuing it. */
export async function previewMonthlyInvoice(
  db: Database,
  input: z.input<typeof monthlyInvoiceSchema>,
) {
  const { contractId, ...request } = monthlyInvoiceSchema.parse(input);
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId));
  if (!contract) {
    throw new BusinessRuleError("Không tìm thấy hợp đồng");
  }
  const prepared = await prepareMonthlyInvoice(db, contract, request);
  return { ...prepared, total: invoiceTotal(prepared.lines) };
}

/** Bills a month of rent and the utilities used in the month before. */
export async function issueMonthlyInvoice(
  db: Database,
  actor: Actor,
  input: z.input<typeof monthlyInvoiceSchema>,
): Promise<{ id: string }> {
  const { contractId, ...request } = monthlyInvoiceSchema.parse(input);

  return db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId);
    return saveInvoice(tx, actor, {
      contract,
      period: request.period,
      kind: "monthly",
      ...(await prepareMonthlyInvoice(tx, contract, request)),
    });
  });
}

async function prepareMonthlyInvoice(
  db: Database,
  contract: Contract,
  input: Omit<z.output<typeof monthlyInvoiceSchema>, "contractId">,
): Promise<{ lines: InvoiceLine[]; reading?: MeterReading }> {
  const { period, reading } = input;
  if (contract.endedOn) {
    throw new BusinessRuleError("Hợp đồng đã kết thúc");
  }
  await assertCanIssue(db, contract, period);

  const lines = [rentLine(contract.rent, period)];
  if (period === periodOf(contract.startDate)) {
    if (reading) {
      throw new BusinessRuleError(
        "Hóa đơn tháng đầu chỉ có tiền phòng. Điện nước được tính vào tháng sau",
      );
    }
    return { lines };
  }

  if (!reading) {
    throw new BusinessRuleError("Cần nhập chỉ số điện");
  }
  const usedIn = addMonths(period, -1);
  const tariff = await findTariff(db, contract.roomId, usedIn);
  const { previousIndex, next } = await neighbors(db, contract, period);
  if (next && next.previousIndex !== reading.currentIndex) {
    throw new BusinessRuleError(
      `Chỉ số mới phải là ${next.previousIndex} để khớp với tháng ${formatPeriod(next.period)}`,
    );
  }
  const measured = buildReading(
    reading,
    previousIndex,
    tariff.electricityPrice,
  );
  lines.push(
    electricityLine(measured, usedIn),
    waterLine({ months: 1, fee: tariff.waterFee }, usedIn),
  );
  return { lines, reading: measured };
}

/** The index before the given month, and the reading after it if any. */
async function neighbors(db: Database, contract: Contract, period: string) {
  const readings = await contractReadings(db, contract.id);
  const previous = readings.filter((other) => other.period < period).at(-1);
  return {
    previousIndex: previous?.currentIndex ?? contract.startMeterIndex,
    next: readings.find((other) => other.period > period),
  };
}

/** What the form for one month needs. */
export async function describeMonth(
  db: Database,
  contract: Contract,
  period: string,
) {
  const { previousIndex } = await neighbors(db, contract, period);
  return {
    /** Null for the first month, which has no utilities. */
    usedIn:
      period === periodOf(contract.startDate) ? null : addMonths(period, -1),
    previousIndex,
  };
}

/**
 * The months that can be billed now: months left out, then the next one. An
 * imported contract without invoices may start with any month up to `current`.
 */
export function billableMonths(
  contract: Pick<Contract, "startDate" | "legacyId">,
  billed: readonly string[],
  current: string,
): string[] {
  const start = periodOf(contract.startDate);
  const sorted = [...billed].sort();
  const latest = sorted.at(-1);
  if (!latest) {
    return contract.legacyId && start < current
      ? monthsFrom(start, current)
      : [start];
  }
  // Months before the first imported invoice were never in the new app.
  const first = contract.legacyId ? sorted[0] : start;
  return [
    ...monthsFrom(first, latest).filter((period) => !billed.includes(period)),
    addMonths(latest, 1),
  ];
}

function monthsFrom(first: string, last: string): string[] {
  return Array.from({ length: monthsBetween(first, last) + 1 }, (_, index) =>
    addMonths(first, index),
  );
}

async function assertCanIssue(
  db: Database,
  contract: Contract,
  period: string,
) {
  const startPeriod = periodOf(contract.startDate);
  if (period < startPeriod) {
    throw new BusinessRuleError("Tháng này trước khi hợp đồng bắt đầu");
  }
  const periods = (await contractInvoices(db, contract.id))
    .filter((invoice) => invoice.kind === "monthly")
    .map((invoice) => invoice.period);
  if (periods.includes(period)) {
    throw new BusinessRuleError(`Đã có hóa đơn tháng ${formatPeriod(period)}`);
  }
  const latest = periods.at(-1);
  // The months before an imported contract without invoices are unknown.
  if (!latest && contract.legacyId) {
    return;
  }
  const next = latest ? addMonths(latest, 1) : startPeriod;
  if (period > next) {
    throw new BusinessRuleError(
      `Cần lập hóa đơn tháng ${formatPeriod(next)} trước`,
    );
  }
}

/** Saves an invoice, its reading and its lines, and logs it. */
export async function saveInvoice(
  tx: Database,
  actor: Actor,
  input: {
    contract: Contract;
    period: string;
    kind: "monthly" | "settlement";
    lines: InvoiceLine[];
    reading?: MeterReading;
    note?: string;
  },
): Promise<{ id: string }> {
  const { contract, period, kind, lines, reading, note } = input;
  let readingId: string | undefined;
  if (reading) {
    const [saved] = await tx
      .insert(meterReadings)
      .values({
        roomId: contract.roomId,
        contractId: contract.id,
        period,
        kind,
        ...reading,
      })
      .returning({ id: meterReadings.id });
    readingId = saved.id;
  }
  const [invoice] = await tx
    .insert(invoices)
    .values({ contractId: contract.id, period, kind, readingId, note })
    .returning({ id: invoices.id });
  await tx.insert(invoiceLines).values(
    lines.map((line, position) => ({
      invoiceId: invoice.id,
      position,
      ...line,
    })),
  );
  await recordAudit(tx, actor, "invoice.issued", invoice.id, {
    contractId: contract.id,
    period,
    kind,
    total: invoiceTotal(lines),
  });
  return invoice;
}

export const voidInvoiceSchema = z.object({
  invoiceId: z.uuid(),
  reason: z.string().trim().min(1).max(500),
});

/**
 * Cancels an invoice and its reading so that it can be issued again. Voiding a
 * settlement also reopens the contract and the debts it took over.
 */
export async function voidInvoice(
  db: Database,
  actor: Actor,
  input: z.input<typeof voidInvoiceSchema>,
): Promise<void> {
  const { invoiceId, reason } = voidInvoiceSchema.parse(input);

  await db.transaction(async (tx) => {
    const { contractId } = await getInvoice(tx, invoiceId);
    const contract = await lockContract(tx, contractId);
    await lockInvoice(tx, invoiceId);
    const invoice = await getInvoice(tx, invoiceId);
    if (invoice.voidedAt) {
      throw new BusinessRuleError("Hóa đơn đã được hủy trước đó");
    }
    // Imported duplicates can be resolved on contracts that ended long ago.
    if (
      invoice.kind === "monthly" &&
      contract.endedOn &&
      !invoice.needsReview
    ) {
      throw new BusinessRuleError(
        "Hợp đồng đã thanh lý. Cần hủy thanh lý trước",
      );
    }
    if (invoice.paid !== 0 || invoice.movedToSettlement !== 0) {
      throw new BusinessRuleError(
        "Hóa đơn đã có giao dịch tiền. Cần hoàn tác các giao dịch trước",
      );
    }

    const voidedAt = new Date();
    await tx
      .update(invoices)
      .set({ voidedAt, voidReason: reason })
      .where(eq(invoices.id, invoiceId));
    if (invoice.readingId) {
      // Imported duplicates can share one reading.
      const others = await tx.$count(
        invoices,
        and(
          eq(invoices.readingId, invoice.readingId),
          isNull(invoices.voidedAt),
        ),
      );
      if (others === 0) {
        await tx
          .update(meterReadings)
          .set({ voidedAt })
          .where(eq(meterReadings.id, invoice.readingId));
      }
    }
    if (invoice.kind === "settlement") {
      await reopenDebts(tx, invoiceId, reason);
      await reopenContract(tx, contractId);
    }
    await recordAudit(tx, actor, "invoice.voided", invoiceId, {
      contractId,
      period: invoice.period,
      kind: invoice.kind,
      reason,
    });
  });
}

async function reopenDebts(tx: Database, settlementId: string, note: string) {
  const offsets = await tx
    .select()
    .from(payments)
    .where(eq(payments.settlementInvoiceId, settlementId));
  if (offsets.length === 0) {
    return;
  }
  await tx.insert(payments).values(
    offsets.map((offset) => ({
      invoiceId: offset.invoiceId,
      amount: -offset.amount,
      method: offset.method,
      settlementInvoiceId: settlementId,
      reversesPaymentId: offset.id,
      paidAt: new Date(),
      note,
    })),
  );
}

async function reopenContract(tx: Database, contractId: string) {
  try {
    await tx.transaction((nested) =>
      nested
        .update(contracts)
        .set({ endedOn: null })
        .where(eq(contracts.id, contractId)),
    );
  } catch (error) {
    if (isOverlap(error)) {
      throw new BusinessRuleError(
        "Không thể mở lại hợp đồng vì phòng đã có hợp đồng khác",
      );
    }
    throw error;
  }
}

/** PostgreSQL reports a broken exclusion constraint as 23P01. */
function isOverlap(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === "23P01"
  );
}
