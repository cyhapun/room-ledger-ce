import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { invoices, payments } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import { formatMoney } from "@/lib/format";
import { getInvoice, lockInvoice } from "./queries";

export const paymentSchema = z.object({
  invoiceId: z.uuid(),
  amount: z.int().min(1).max(1_000_000_000),
  method: z.enum(["cash", "transfer", "other"]),
  paidAt: z.date(),
  note: z.string().trim().max(500).optional(),
  /** Created with the form, so that sending it twice records it once. */
  idempotencyKey: z.uuid(),
});

/** Records money received from the tenant. */
export async function recordPayment(
  db: Database,
  actor: Actor,
  input: z.input<typeof paymentSchema>,
  expectedDue?: number,
): Promise<{ id: string }> {
  return saveMovement(db, actor, paymentSchema.parse(input), 1, expectedDue);
}

/** Records money given back to the tenant after a settlement. */
export async function recordRefund(
  db: Database,
  actor: Actor,
  input: z.input<typeof paymentSchema>,
  expectedDue?: number,
): Promise<{ id: string }> {
  return saveMovement(db, actor, paymentSchema.parse(input), -1, expectedDue);
}

async function saveMovement(
  db: Database,
  actor: Actor,
  input: z.output<typeof paymentSchema>,
  direction: 1 | -1,
  expectedDue?: number,
): Promise<{ id: string }> {
  const { invoiceId, idempotencyKey } = input;
  const amount = input.amount * direction;

  return db.transaction(async (tx) => {
    await lockInvoice(tx, invoiceId);
    const [repeated] = await tx
      .select()
      .from(payments)
      .where(eq(payments.idempotencyKey, idempotencyKey));
    if (repeated) {
      if (
        repeated.invoiceId !== invoiceId ||
        repeated.amount !== amount ||
        repeated.method !== input.method ||
        repeated.paidAt.getTime() !== input.paidAt.getTime() ||
        (repeated.note ?? "") !== (input.note ?? "")
      ) {
        throw new BusinessRuleError(
          "Mã giao dịch đã được dùng cho giao dịch khác",
        );
      }
      const [reversal] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.reversesPaymentId, repeated.id));
      if (reversal)
        throw new BusinessRuleError(
          "Giao dịch đã được hoàn tác. Hãy tải lại trang để kiểm tra.",
        );
      return { id: repeated.id };
    }

    const invoice = await getInvoice(tx, invoiceId);
    if (invoice.voidedAt) {
      throw new BusinessRuleError("Hóa đơn đã bị hủy");
    }
    if (expectedDue !== undefined && invoice.due !== expectedDue) {
      throw new BusinessRuleError(
        "Số tiền còn lại đã thay đổi. Hãy tải lại trang và kiểm tra giao dịch trước khi ghi tiền.",
      );
    }
    const open = Math.max(invoice.due * direction, 0);
    if (input.amount > open) {
      throw new BusinessRuleError(
        direction === 1
          ? `Số tiền thu vượt quá số còn nợ (${formatMoney(open)})`
          : `Số tiền hoàn vượt quá số phải trả khách (${formatMoney(open)})`,
      );
    }

    const [payment] = await tx
      .insert(payments)
      .values({ ...input, amount })
      .returning({ id: payments.id });
    await recordAudit(
      tx,
      actor,
      direction === 1 ? "payment.recorded" : "refund.recorded",
      payment.id,
      { invoiceId, amount, method: input.method },
    );
    return payment;
  });
}

export const reversalSchema = z.object({
  paymentId: z.uuid(),
  reason: z.string().trim().min(1).max(500),
});

/** Cancels a payment or refund entered by mistake. Both records remain. */
export async function reversePayment(
  db: Database,
  actor: Actor,
  input: z.input<typeof reversalSchema>,
): Promise<{ id: string }> {
  const { paymentId, reason } = reversalSchema.parse(input);

  return db.transaction(async (tx) => {
    const [original] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!original) {
      throw new BusinessRuleError("Không tìm thấy giao dịch");
    }
    const invoice = await lockInvoice(tx, original.invoiceId);
    if (original.reversesPaymentId) {
      throw new BusinessRuleError("Không thể hoàn tác một giao dịch hoàn tác");
    }
    if (original.settlementInvoiceId) {
      throw new BusinessRuleError(
        "Khoản này do thanh lý tạo ra. Cần hủy thanh lý để hoàn tác",
      );
    }
    const [reversed] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.reversesPaymentId, paymentId));
    if (reversed) {
      throw new BusinessRuleError("Giao dịch đã được hoàn tác trước đó");
    }

    if (
      invoice.kind === "monthly" &&
      !invoice.needsReview &&
      (original.amount > 0 ||
        (await getInvoice(tx, invoice.id)).movedToSettlement !== 0) &&
      (await hasSettlement(tx, invoice.contractId))
    ) {
      throw new BusinessRuleError(
        "Hợp đồng đã thanh lý. Cần hủy thanh lý trước khi hoàn tác giao dịch này.",
      );
    }
    const [reversal] = await tx
      .insert(payments)
      .values({
        invoiceId: original.invoiceId,
        amount: -original.amount,
        method: original.method,
        paidAt: new Date(),
        note: reason,
        reversesPaymentId: paymentId,
      })
      .returning({ id: payments.id });
    await recordAudit(tx, actor, "payment.reversed", paymentId, {
      invoiceId: original.invoiceId,
      amount: original.amount,
      reason,
    });
    return reversal;
  });
}

/** An old contract may have ended without a settlement in this ledger. */
export async function hasSettlement(db: Database, contractId: string) {
  const [bill] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.contractId, contractId),
        eq(invoices.kind, "settlement"),
        isNull(invoices.voidedAt),
      ),
    )
    .limit(1);
  return Boolean(bill);
}
