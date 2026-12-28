import { isDeepStrictEqual } from "node:util";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, payments } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import { settlementLines, settlementSummary } from "./calculate";
import { saveInvoice } from "./invoices";
import { addMonths, lastRentPeriod, monthsBetween, periodOf } from "./period";
import {
  contractInvoices,
  findTariff,
  lastIndex,
  lockContract,
} from "./queries";
import { amount, buildReading, readingSchema } from "./reading";

export const settlementSchema = z.object({
  contractId: z.uuid(),
  /** The tenant's last day. */
  endedOn: z.iso.date(),
  reading: readingSchema,
  /** Months of water to charge. Left out: the months not billed yet. */
  waterMonths: z.int().min(0).max(120).optional(),
  /** What the tenant owes besides utilities and unpaid invoices. */
  charges: z
    .array(z.object({ description: z.string().trim().min(1).max(200), amount }))
    .max(50)
    .default([]),
  /** Returned on top of the deposit, such as unused rent. */
  extraRefund: amount.default(0),
  note: z.string().trim().max(1000).optional(),
});

/** What the settlement would hold, for the owner to check before confirming. */
export async function previewSettlement(
  db: Database,
  input: z.input<typeof settlementSchema>,
) {
  const parsed = settlementSchema.parse(input);
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, parsed.contractId));
  if (!contract) {
    throw new BusinessRuleError("Không tìm thấy hợp đồng");
  }
  return prepareSettlement(db, contract, parsed);
}

async function prepareSettlement(
  db: Database,
  contract: typeof contracts.$inferSelect,
  input: z.output<typeof settlementSchema>,
) {
  if (contract.endedOn) {
    throw new BusinessRuleError("Hợp đồng đã được thanh lý trước đó");
  }
  if (input.endedOn < contract.startDate) {
    throw new BusinessRuleError("Ngày kết thúc trước ngày bắt đầu hợp đồng");
  }

  const existing = await contractInvoices(db, contract.id);
  const lastPeriod = lastRentPeriod(contract.startDate, input.endedOn);
  const monthly = existing.filter((invoice) => invoice.kind === "monthly");
  const start = periodOf(contract.startDate);
  const lastBilled = monthly.at(-1)?.period ?? addMonths(start, -1);
  // The legacy app did not record every month. Keep its historical gaps
  // out of the warning, but report gaps left by voids in the new app.
  const firstKnown = contract.legacyId
    ? (monthly.findLast((invoice) => invoice.legacyId)?.period ??
      monthly[0]?.period ??
      start)
    : start;
  const billed = new Set(monthly.map((invoice) => invoice.period));
  const unbilledRentPeriods = Array.from(
    { length: Math.max(monthsBetween(firstKnown, lastPeriod) + 1, 0) },
    (_, index) => addMonths(firstKnown, index),
  ).filter((period) => !billed.has(period));
  // An invoice holds the water of the month before, and the first one none.
  const firstMonthWithoutWater = [
    lastBilled,
    periodOf(contract.startDate),
  ].sort()[1];
  const waterMonths =
    input.waterMonths ??
    Math.max(monthsBetween(firstMonthWithoutWater, lastPeriod) + 1, 0);

  const tariff = await findTariff(db, contract.roomId, lastPeriod);
  const reading = buildReading(
    input.reading,
    await lastIndex(db, contract),
    tariff.electricityPrice,
  );
  const debts = existing.filter(
    (invoice) => invoice.due > 0 && !invoice.needsReview,
  );
  const lines = settlementLines({
    reading,
    water: { months: waterMonths, fee: tariff.waterFee },
    charges: input.charges,
    debts: debts.map(({ period, due }) => ({ period, amount: due })),
    extraRefund: input.extraRefund,
    deposit: contract.deposit,
  });

  return {
    reading,
    lines,
    debts,
    ...settlementSummary(lines),
    /** The reminder that the tenant leaves before the agreed date. */
    endsEarly:
      contract.plannedEndDate !== null &&
      input.endedOn < contract.plannedEndDate,
    plannedEndDate: contract.plannedEndDate,
    /** Months lived in without a rent invoice. They are not charged here. */
    unbilledRentPeriods,
    /** Imported invoices left out until the owner has checked them. */
    invoicesToReview: existing.filter((invoice) => invoice.needsReview).length,
  };
}

export type SettlementPreview = Omit<
  Awaited<ReturnType<typeof previewSettlement>>,
  "debts"
>;

/** Ends a contract. No existing invoice is changed. */
export async function settleContract(
  db: Database,
  actor: Actor,
  input: z.input<typeof settlementSchema>,
  expectedPreview?: SettlementPreview,
): Promise<{ id: string }> {
  const parsed = settlementSchema.parse(input);
  const { contractId, endedOn, note } = parsed;

  return db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId);
    // A payment recorded at the same time must not be charged again as debt.
    await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(eq(invoices.contractId, contractId), isNull(invoices.voidedAt)),
      )
      .orderBy(asc(invoices.id))
      .for("update");
    const { debts, ...settlement } = await prepareSettlement(
      tx,
      contract,
      parsed,
    );
    if (expectedPreview && !isDeepStrictEqual(expectedPreview, settlement)) {
      throw new BusinessRuleError(
        "Thông tin thanh lý đã thay đổi. Hãy xem trước lại trước khi xác nhận.",
      );
    }

    const invoice = await saveInvoice(tx, actor, {
      contract,
      period: periodOf(endedOn),
      kind: "settlement",
      lines: settlement.lines,
      reading: settlement.reading,
      note,
    });
    if (debts.length > 0) {
      await tx.insert(payments).values(
        debts.map((debt) => ({
          invoiceId: debt.id,
          amount: debt.due,
          method: "settlement" as const,
          settlementInvoiceId: invoice.id,
          paidAt: new Date(),
        })),
      );
    }
    await tx
      .update(contracts)
      .set({ endedOn })
      .where(eq(contracts.id, contractId));
    await recordAudit(tx, actor, "contract.settled", contractId, {
      invoiceId: invoice.id,
      endedOn,
      deposit: settlement.deposit,
      extraRefund: settlement.extraRefund,
      owed: settlement.owed,
      refund: settlement.refund,
    });
    return invoice;
  });
}
