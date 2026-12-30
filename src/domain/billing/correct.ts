import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { meterReadings, payments } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import { draftCorrection } from "./draft";
import {
  activePayments,
  saveInvoice,
  typicalUsageBefore,
  voidInvoice,
} from "./invoices";
import { formatPeriod } from "./period";
import {
  contractReadings,
  getInvoice,
  lockContract,
  lockInvoice,
} from "./queries";
import { assertUsageConfirmed, correctionSchema } from "./reading";

const REASON = "Sửa hóa đơn";

const correctInvoiceSchema = correctionSchema.extend({ invoiceId: z.uuid() });

/**
 * Replaces a monthly invoice by one with another index or rent. The old one is
 * voided, and its payments are reversed and entered again on the new one with
 * their own dates, so that the income of each day stays the same.
 */
export async function correctInvoice(
  db: Database,
  actor: Actor,
  input: z.input<typeof correctInvoiceSchema>,
  expectedPaid?: number,
): Promise<{ id: string }> {
  const { invoiceId, ...values } = correctInvoiceSchema.parse(input);

  return db.transaction(async (tx) => {
    const { contractId } = await getInvoice(tx, invoiceId);
    const contract = await lockContract(tx, contractId);
    await lockInvoice(tx, invoiceId);
    const invoice = await getInvoice(tx, invoiceId);
    if (invoice.voidedAt) {
      throw new BusinessRuleError("Hóa đơn đã bị hủy hoặc đã được sửa");
    }
    if (invoice.kind === "settlement" || contract.endedOn) {
      throw new BusinessRuleError(
        "Hợp đồng đã thanh lý. Cần hủy thanh lý trước",
      );
    }

    if (expectedPaid !== undefined && invoice.paid !== expectedPaid) {
      throw new BusinessRuleError(
        "Số tiền đã thu đã thay đổi. Hãy tải lại trang và kiểm tra hóa đơn.",
      );
    }

    const [oldReading] = invoice.readingId
      ? await tx
          .select()
          .from(meterReadings)
          .where(eq(meterReadings.id, invoice.readingId))
      : [];
    const history = await contractReadings(tx, contractId);
    const { lines, reading, total, unusual } = draftCorrection(
      {
        lines: invoice.lines,
        reading: oldReading ?? null,
        usualUsage: typicalUsageBefore(history, invoice.period),
      },
      values,
    );
    if (reading && reading.currentIndex !== oldReading?.currentIndex) {
      const next = history.find(({ period }) => period > invoice.period);
      if (next) {
        throw new BusinessRuleError(
          `Hóa đơn tháng ${formatPeriod(next.period)} đã tính tiếp từ chỉ số cũ. Cần hủy hóa đơn đó trước`,
        );
      }
    }

    assertUsageConfirmed(unusual, values.confirmedUsage);
    const kept = activePayments(invoice.payments);
    if (kept.length > 0) {
      await tx.insert(payments).values(
        kept.map(({ id, amount, method, paidAt }) => ({
          invoiceId,
          amount: -amount,
          method,
          paidAt,
          note: REASON,
          reversesPaymentId: id,
        })),
      );
    }
    await voidInvoice(tx, actor, { invoiceId, reason: REASON });
    const corrected = await saveInvoice(tx, actor, {
      contract,
      period: invoice.period,
      kind: "monthly",
      lines,
      reading,
      note: invoice.note ?? undefined,
      previousInvoiceId: invoiceId,
    });
    if (kept.length > 0) {
      await tx.insert(payments).values(
        kept.map(({ amount, method, paidAt, note }) => ({
          invoiceId: corrected.id,
          amount,
          method,
          paidAt,
          note,
        })),
      );
    }
    await recordAudit(tx, actor, "invoice.corrected", invoiceId, {
      contractId,
      replacedBy: corrected.id,
      before: invoice.total,
      after: total,
      movedPayments: kept.length,
    });
    return corrected;
  });
}
