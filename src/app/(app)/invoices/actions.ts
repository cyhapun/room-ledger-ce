"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDatabase } from "@/db/client";
import { voidInvoice } from "@/domain/billing/invoices";
import {
  recordPayment,
  recordRefund,
  reversePayment,
} from "@/domain/billing/payments";
import { requirePermission } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import {
  type FormState,
  requiredText,
  submitForm,
  wholeNumber,
} from "@/lib/forms";

const paymentForm = z.object({
  amount: wholeNumber().refine((value) => value > 0, "Cần nhập số tiền"),
  method: z.enum(["transfer", "cash", "other"]),
  paidOn: z.iso
    .date("Cần chọn ngày")
    .refine((date) => date <= today(), "Ngày này chưa tới"),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((text) => text || undefined),
  idempotencyKey: z.uuid(),
});

const reasonForm = z.object({ reason: requiredText(500) });

/** Money in from the tenant, or back to them when `refund` is true. */
export async function savePayment(
  invoiceId: string,
  refund: boolean,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const { paidOn, ...values } = paymentForm.parse(
      Object.fromEntries(formData),
    );
    const record = refund ? recordRefund : recordPayment;
    await record(
      getDatabase(),
      { id: user.id, source: "ui" },
      { ...values, invoiceId, paidAt: new Date(`${paidOn}T12:00:00+07:00`) },
    );
    redirect(`/invoices/${invoiceId}`);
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
    redirect(`/invoices/${invoiceId}`);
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
    redirect(`/invoices/${invoiceId}`);
  });
}
