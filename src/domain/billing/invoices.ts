import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  invoiceLines,
  invoices,
  meterReadings,
  payments,
  rooms,
  tenants,
} from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import {
  type InvoiceLine,
  invoiceTotal,
  type MeterReading,
  usageOf,
} from "./calculate";
import { draftMonthlyInvoice, type MonthToBill } from "./draft";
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
import { assertUsageConfirmed, readingSchema, usualUsage } from "./reading";

export const monthlyInvoiceSchema = z.object({
  contractId: z.uuid(),
  /** The month of the rent. Electricity is billed in arrears. */
  period: z.string().regex(PERIOD_PATTERN),
  /** Left out for the first month only: nothing has been used yet. */
  reading: readingSchema.optional(),
  note: z.string().trim().max(1000).optional(),
  confirmedUsage: z.int().nonnegative().optional(),
});

type Contract = typeof contracts.$inferSelect;

/** Bills rent and water in advance and electricity in arrears. */
export async function issueMonthlyInvoice(
  db: Database,
  actor: Actor,
  input: z.input<typeof monthlyInvoiceSchema>,
  expectedMonth?: MonthToBill,
): Promise<{ id: string }> {
  const { contractId, ...request } = monthlyInvoiceSchema.parse(input);

  return db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId);
    return saveInvoice(tx, actor, {
      contract,
      period: request.period,
      note: request.note || undefined,
      kind: "monthly",
      ...(await prepareMonthlyInvoice(tx, contract, request, expectedMonth)),
    });
  });
}

async function prepareMonthlyInvoice(
  db: Database,
  contract: Contract,
  input: Omit<z.output<typeof monthlyInvoiceSchema>, "contractId">,
  expectedMonth?: MonthToBill,
): Promise<{
  lines: InvoiceLine[];
  reading?: MeterReading;
  recordedReadingId?: string;
}> {
  const { period, reading } = input;
  if (contract.endedOn) {
    throw new BusinessRuleError("Hợp đồng đã kết thúc");
  }
  await assertCanIssue(db, contract, period);

  const month = await describeMonth(db, contract, period);
  if (expectedMonth && !isDeepStrictEqual(expectedMonth, month)) {
    throw new BusinessRuleError(
      "Giá hoặc chỉ số điện đã thay đổi. Hãy tải lại trang và kiểm tra hóa đơn.",
    );
  }
  const recorded = await monthlyRecordedReading(db, contract.id, period);
  if (
    recorded &&
    reading &&
    (reading.currentIndex !== recorded.currentIndex || reading.replacedMeter)
  )
    throw new BusinessRuleError("Chỉ số điện đã ghi khác với chỉ số vừa nhập");
  const {
    lines,
    reading: measured,
    unusual,
  } = draftMonthlyInvoice(
    month,
    recorded ? { currentIndex: recorded.currentIndex } : reading,
  );
  assertUsageConfirmed(unusual, input.confirmedUsage);
  return { lines, reading: measured, recordedReadingId: recorded?.id };
}

export async function monthlyRecordedReading(
  db: Database,
  contractId: string,
  period: string,
) {
  const readings = await contractReadings(db, contractId);
  return readings.find(
    (reading) =>
      reading.kind === "monthly" &&
      reading.period === period &&
      !reading.needsReview,
  );
}

export async function recordMonthlyReading(
  db: Database,
  actor: Actor,
  input: z.input<typeof monthlyInvoiceSchema>,
  expectedMonth?: MonthToBill,
) {
  const { contractId, ...request } = monthlyInvoiceSchema.parse(input);
  return db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId);
    const draft = await prepareMonthlyInvoice(
      tx,
      contract,
      request,
      expectedMonth,
    );
    if (draft.recordedReadingId)
      throw new BusinessRuleError("Đã ghi chỉ số điện cho kỳ này");
    if (!draft.reading)
      throw new BusinessRuleError("Kỳ đầu dùng chỉ số ghi trong hợp đồng");
    const [record] = await tx
      .insert(meterReadings)
      .values({
        roomId: contract.roomId,
        contractId,
        period: request.period,
        kind: "monthly",
        ...draft.reading,
      })
      .returning({ id: meterReadings.id });
    await recordAudit(tx, actor, "reading.recorded", record.id, {
      contractId,
      period: request.period,
      currentIndex: draft.reading.currentIndex,
    });
    return record;
  });
}

export function typicalUsageBefore(
  readings: Awaited<ReturnType<typeof contractReadings>>,
  period: string,
) {
  return usualUsage(
    readings
      .filter(
        (r) => r.kind === "monthly" && r.period < period && !r.needsReview,
      )
      .map(usageOf),
  );
}

/** The index before the given month, and the reading after it if any. */
async function neighbors(db: Database, contract: Contract, period: string) {
  const readings = await contractReadings(db, contract.id);
  const previous = readings.filter((other) => other.period < period).at(-1);
  const next = readings.find((other) => other.period > period);
  let boundary: { period: string; previousIndex: number } | undefined;
  if (next) {
    // A later bill can start at the new meter's initial index. Only the
    // original bill remembers the boundary on the old meter, even at 0 kWh.
    const [original] = await db
      .select({ currentIndex: meterReadings.currentIndex })
      .from(meterReadings)
      .where(
        and(
          eq(meterReadings.contractId, contract.id),
          eq(meterReadings.kind, "monthly"),
          eq(meterReadings.period, period),
          isNotNull(meterReadings.voidedAt),
        ),
      )
      .orderBy(desc(meterReadings.voidedAt), desc(meterReadings.createdAt))
      .limit(1);
    const firstGap = addMonths(
      previous?.period ?? periodOf(contract.startDate),
      1,
    );
    // Earlier imported periods may be incomplete. Enforce restoration order
    // from the first managed cycle even for a lease that predates cutover.
    const managedFrom = firstManagedPeriod();
    const missing =
      contract.legacyId && firstGap < managedFrom ? managedFrom : firstGap;
    if (missing < period) {
      throw new BusinessRuleError(
        `Cần lập lại hóa đơn tháng ${formatPeriod(missing)} trước để nối đúng chỉ số điện.`,
      );
    }
    boundary = {
      period: next.period,
      previousIndex: original?.currentIndex ?? next.previousIndex,
    };
  }
  return {
    readings,
    previousIndex: previous?.currentIndex ?? contract.startMeterIndex,
    next: boundary,
  };
}

/** What the invoice of one month is calculated from. */
export async function describeMonth(
  db: Database,
  contract: Contract,
  period: string,
): Promise<MonthToBill> {
  const { waterFee } = await findTariff(db, contract.roomId, period);
  if (period === periodOf(contract.startDate)) {
    return { rent: contract.rent, period, waterFee, utilities: null };
  }
  const usedIn = addMonths(period, -1);
  const { previousIndex, readings, next } = await neighbors(
    db,
    contract,
    period,
  );
  const { electricityPrice } = await findTariff(db, contract.roomId, usedIn);
  return {
    rent: contract.rent,
    period,
    waterFee,
    utilities: {
      usedIn,
      previousIndex,
      ...(next ? { next } : {}),
      electricityPrice,

      usualUsage: typicalUsageBefore(readings, period),
    },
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
    recordedReadingId?: string;
    note?: string;
    checkout?: typeof invoices.$inferSelect.checkout;
    previousInvoiceId?: string;
  },
): Promise<{ id: string }> {
  const { contract, period, kind, lines, reading, note } = input;
  let readingId = input.recordedReadingId;
  if (reading && readingId) {
    await tx
      .update(meterReadings)
      .set(reading)
      .where(eq(meterReadings.id, readingId));
  } else if (reading) {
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
    .values({
      contractId: contract.id,
      period,
      kind,
      readingId,
      note,
      checkout: input.checkout,
      previousInvoiceId: input.previousInvoiceId,
    })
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

/** A refund can offset an entire payment without reversing it. */
export function activePayments<
  T extends { id: string; reversesPaymentId: string | null },
>(entries: T[]) {
  const reversed = new Set(
    entries.map(({ reversesPaymentId }) => reversesPaymentId),
  );
  return entries.filter(
    ({ id, reversesPaymentId }) => !reversesPaymentId && !reversed.has(id),
  );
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
    if (activePayments(invoice.payments).length > 0) {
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
      await reopenContract(tx, contractId, contract.roomId);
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

async function reopenContract(
  tx: Database,
  contractId: string,
  roomId: string,
) {
  // Serialize with archive operations. Failed checks roll back the debt offsets too.
  const [room] = await tx
    .select({ archivedAt: rooms.archivedAt })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for("update");
  if (room.archivedAt)
    throw new BusinessRuleError(
      "Phòng đã ngừng dùng. Hãy dùng lại phòng trước khi hủy thanh lý.",
    );
  const people = await tx
    .select({ archivedAt: tenants.archivedAt })
    .from(contractTenants)
    .innerJoin(tenants, eq(tenants.id, contractTenants.tenantId))
    .where(eq(contractTenants.contractId, contractId))
    .orderBy(tenants.id)
    .for("update", { of: tenants });
  if (people.some((person) => person.archivedAt))
    throw new BusinessRuleError(
      "Có khách đã bị ẩn. Hãy hiện lại khách trước khi hủy thanh lý.",
    );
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

export function firstManagedPeriod() {
  const period = process.env.LEDGER_FIRST_MANAGED_PERIOD;
  if (!period) return "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    throw new Error("Invalid LEDGER_FIRST_MANAGED_PERIOD");
  }
  return period;
}
