import { isDeepStrictEqual } from "node:util";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, payments } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import { agreedLines, agreementSchema } from "./agreement";
import {
  depositShortfall,
  invoiceTotal,
  settlementLines,
  settlementSummary,
  usageOf,
} from "./calculate";
import { saveInvoice, typicalUsageBefore } from "./invoices";
import { daysBetween } from "./payment-status";
import {
  addMonths,
  dueDate,
  lastRentPeriod,
  PERIOD_PATTERN,
  periodOf,
} from "./period";
import {
  contractInvoices,
  contractReadings,
  lockContract,
  openRefunds,
  roomRates,
} from "./queries";
import { amount, isUnusual, readingSchema } from "./reading";
import {
  electricityChoice,
  settlementUtilities,
  type UtilityBasis,
} from "./settlement-utilities";

export const settlementSchema = z.object({
  contractId: z.uuid(),
  agreement: agreementSchema.optional(),
  /** The tenant's last day. */
  endedOn: z.iso.date(),
  reading: readingSchema,
  electricity: electricityChoice.optional(),
  waterPeriods: z.array(z.string().regex(PERIOD_PATTERN)).optional(),
  /** Months of water to charge. Left out: the months not billed yet. */
  waterMonths: z.int().min(0).max(120).optional(),
  /** What the tenant owes besides utilities and unpaid invoices. */
  charges: z
    .array(z.object({ description: z.string().trim().min(1).max(200), amount }))
    .max(50)
    .default([]),
  /** Returned on top of the deposit, such as unused rent. */
  extraRefund: amount.default(0),
  allowances: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(200),
        amount: amount.positive(),
      }),
    )
    .max(10)
    .default([]),
  note: z.string().trim().max(1000).optional(),
});

/** What the settlement would hold, for the owner to check before confirming. */
export async function previewSettlement(
  db: Database,
  input: z.input<typeof settlementSchema>,
  expectedBasis?: UtilityBasis,
) {
  const parsed = settlementSchema.parse(input);
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, parsed.contractId));
  if (!contract) {
    throw new BusinessRuleError("Không tìm thấy hợp đồng");
  }
  return prepareSettlement(db, contract, parsed, expectedBasis);
}

/** Include the deposit displayed above the utility fields. Always reload on save. */
export async function utilityBasis(
  db: Database,
  contract: typeof contracts.$inferSelect,
  existing?: Awaited<ReturnType<typeof contractInvoices>>,
): Promise<UtilityBasis> {
  const bills = existing ?? (await contractInvoices(db, contract.id));
  const monthly = bills.filter((b) => b.kind === "monthly");
  const start = periodOf(contract.startDate);
  const firstKnown = contract.legacyId
    ? (monthly.findLast((b) => b.legacyId)?.period ??
      monthly[0]?.period ??
      start)
    : start;
  const last = (await contractReadings(db, contract.id)).at(-1);
  return {
    deposit: contract.deposit,
    uncollectedDeposit: depositShortfall(contract),
    startDate: contract.startDate,
    firstKnown,
    debt: bills.reduce(
      (sum, bill) => sum + (bill.needsReview ? 0 : Math.max(0, bill.due)),
      0,
    ),
    collected: monthly
      .filter((bill) => !bill.needsReview && bill.paid > 0)
      .map((bill) => ({
        period: bill.period,
        total: bill.total,
        paid: Math.min(bill.paid, Math.max(0, bill.total)),
        rent: invoiceTotal(bill.lines.filter((l) => l.kind === "rent")),
        water: invoiceTotal(bill.lines.filter((l) => l.kind === "water")),
      })),
    billed: monthly.map((b) => b.period),
    lastReading: last?.period ?? null,
    previousIndex: last?.currentIndex ?? contract.startMeterIndex,
    rates: await roomRates(db, contract.roomId),
  };
}

async function prepareSettlement(
  db: Database,
  contract: typeof contracts.$inferSelect,
  input: z.output<typeof settlementSchema>,
  expectedBasis?: UtilityBasis,
) {
  if (contract.endedOn) {
    throw new BusinessRuleError("Hợp đồng đã được thanh lý trước đó");
  }
  if (input.endedOn < contract.startDate) {
    throw new BusinessRuleError("Ngày kết thúc trước ngày bắt đầu hợp đồng");
  }

  const existing = await contractInvoices(db, contract.id);
  const basis = await utilityBasis(db, contract, existing);
  if (expectedBasis && !isDeepStrictEqual(basis, expectedBasis))
    throw new BusinessRuleError(
      "Tiền cọc, chỉ số, kỳ thu hoặc giá đã thay đổi. Hãy tải lại trang để kiểm tra.",
    );
  const {
    reading,
    utilities,
    unbilledRentPeriods,
    missingElectricity,
    omittedWater,
    electricityPeriods,
  } = settlementUtilities(basis, input);
  const debts = existing.filter(
    (invoice) => invoice.due > 0 && !invoice.needsReview,
  );
  const cycle = lastRentPeriod(contract.startDate, input.endedOn);
  const collected = basis.collected?.find((bill) => bill.period === cycle);
  const { lines: adjustments, waivedElectricity } = agreedLines(
    input.agreement,
    utilities,
    contract.deposit,
    unbilledRentPeriods,
    collected,
    basis.debt ?? 0,
  );
  const usual = typicalUsageBefore(
    await contractReadings(db, contract.id),
    addMonths(periodOf(input.endedOn), 1),
  );
  const usage = usageOf(reading);
  const unusual =
    usual !== null && isUnusual(usage, usual * electricityPeriods.length)
      ? { usage, usual: usual * electricityPeriods.length }
      : undefined;
  const lines = settlementLines({
    utilities: [
      ...utilities,
      ...adjustments,
      ...input.allowances.map(({ description, amount }) => ({
        kind: "refund" as const,
        description,
        quantity: 1,
        unitPrice: -amount,
        amount: -amount,
      })),
    ],
    charges: input.charges,
    debts: debts.map(({ period, due }) => ({ period, amount: due })),
    extraRefund: input.extraRefund,
    deposit: contract.deposit,
  });

  const cycleStart = dueDate(contract.startDate, cycle);
  return {
    cycleStart,
    collected: collected ?? null,
    stayDays: daysBetween(cycleStart, input.endedOn) + 1,
    reading,
    lines,
    debts,
    otherRefunds: openRefunds(existing),
    missingElectricity,
    unusual: unusual ?? null,
    omittedWater,
    waivedElectricity,
    agreement: input.agreement ?? null,
    uncollectedDeposit: basis.uncollectedDeposit,
    note: input.note ?? null,
    endedOn: input.endedOn,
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
      checkout: {
        endedOn,
        deposit: settlement.deposit,
        retain: settlement.agreement?.retain ?? 0,
        collected: settlement.collected,
      },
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
      collected: settlement.collected,
      endedOn,
      deposit: settlement.deposit,
      uncollectedDeposit: settlement.uncollectedDeposit,
      extraRefund: settlement.extraRefund,
      owed: settlement.owed,
      refund: settlement.refund,
      agreement: settlement.agreement,
      unbilledRentPeriods: settlement.unbilledRentPeriods,
      missingElectricity: settlement.missingElectricity,
      omittedWater: settlement.omittedWater,
      waivedElectricity: settlement.waivedElectricity,
      unusual: settlement.unusual,
    });
    return invoice;
  });
}
