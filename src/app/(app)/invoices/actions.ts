"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDatabase } from "@/db/client";
import { correctInvoice } from "@/domain/billing/correct";
import { voidInvoice } from "@/domain/billing/invoices";
import {
  recordPayment,
  recordRefund,
  reversePayment,
} from "@/domain/billing/payments";
import { requirePermission } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import {
  type FormState,
  requiredText,
  submitForm,
  wholeNumber,
} from "@/lib/forms";
import { finish, leaveNotice } from "@/lib/notice";
import { readCorrection } from "@/lib/reading-form";

const method = z.enum(["transfer", "cash", "other"]);

/** Only the day is known, so the time is noon. */
function noon(day: string) {
  return new Date(`${day}T12:00:00+07:00`);
}

const paymentForm = z.object({
  amount: wholeNumber().refine((value) => value > 0, "Cần nhập số tiền"),
  method,
  paidOn: z.iso
    .date("Cần chọn ngày")
    .refine((date) => date <= today(), "Ngày này chưa tới"),
  note: z
    .string()
    .trim()
    .max(500, "Tối đa 500 ký tự")
    .transform((text) => text || undefined),
  idempotencyKey: z.uuid(),
});

const reasonForm = z.object({ reason: requiredText(500) });

/** The balance shown on the form determines the direction of payment. */
export async function savePayment(
  invoiceId: string,
  expectedDue: number,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { paidOn, ...values } = paymentForm.parse(
      Object.fromEntries(formData),
    );
    const refund = expectedDue < 0;
    const record = refund ? recordRefund : recordPayment;
    await record(
      getDatabase(),
      { id: user.id, source: "ui" },
      { ...values, invoiceId, paidAt: noon(paidOn) },
      expectedDue,
    );
    return finish(
      `/invoices/${invoiceId}`,
      `${refund ? "Đã ghi trả khách" : "Đã thu"} ${formatMoney(values.amount)}`,
    );
  });
}

/** Everything still owed, received today. The list stays where it is. */
export async function collectAll(
  payment: { invoiceId: string; amount: number; idempotencyKey: string },
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await recordPayment(
      getDatabase(),
      { id: user.id, source: "ui" },
      {
        ...payment,
        method: method.parse(formData.get("method")),
        paidAt: noon(today()),
      },
      payment.amount,
    );
    await leaveNotice(`Đã thu ${formatMoney(payment.amount)}`);
    refresh();
    return {};
  });
}

export async function undoPayment(
  invoiceId: string,
  paymentId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { reason } = reasonForm.parse(Object.fromEntries(formData));
    await reversePayment(
      getDatabase(),
      { id: user.id, source: "ui" },
      { paymentId, reason },
    );
    return finish(`/invoices/${invoiceId}`, "Đã hoàn tác");
  });
}

export async function saveCorrection(
  invoiceId: string,
  expectedPaid: number,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { id } = await correctInvoice(
      getDatabase(),
      { id: user.id, source: "ui" },
      {
        ...readCorrection(formData),
        invoiceId,
        confirmedUsage: formData.has("confirmedUsage")
          ? Number(formData.get("confirmedUsage"))
          : undefined,
      },
      expectedPaid,
    );
    return finish(`/invoices/${id}`, "Đã sửa hóa đơn");
  });
}

export async function cancelInvoice(
  invoiceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { reason } = reasonForm.parse(Object.fromEntries(formData));
    await voidInvoice(
      getDatabase(),
      { id: user.id, source: "ui" },
      { invoiceId, reason },
    );
    return finish(`/invoices/${invoiceId}`, "Đã hủy hóa đơn");
  });
}
