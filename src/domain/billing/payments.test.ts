import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice, voidInvoice } from "./invoices";
import { recordPayment, recordRefund, reversePayment } from "./payments";
import { getInvoice } from "./queries";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

/** An invoice for 2,000,000. */
async function addInvoice() {
  const { id: contractId } = await addContract(db);
  const { id } = await issueMonthlyInvoice(db, actor, {
    contractId,
    period: "2027-05",
  });
  return id;
}

describe("payments", () => {
  it("does not report success for a retry with different payment details", async () => {
    const input = payment(await addInvoice(), 500000);
    await recordPayment(db, actor, input);
    for (const change of [
      { method: "transfer" as const },
      { paidAt: new Date("2027-06-21") },
      { note: "Khác" },
    ]) {
      await expect(
        recordPayment(db, actor, { ...input, ...change }),
      ).rejects.toThrow("Mã giao dịch");
    }
    expect((await getInvoice(db, input.invoiceId)).payments).toHaveLength(1);
  });

  it("refuses a stale balance even if the new balance covers the request", async () => {
    const invoiceId = await addInvoice();
    const { id } = await recordPayment(db, actor, payment(invoiceId, 500_000));
    const request = payment(invoiceId, 1_550_000);
    await reversePayment(db, actor, { paymentId: id, reason: "Nhầm" });
    await expect(recordPayment(db, actor, request, 1_550_000)).rejects.toThrow(
      "đã thay đổi",
    );
    expect((await getInvoice(db, invoiceId)).due).toBe(2_050_000);
    const saved = await recordPayment(db, actor, request, 2_050_000);
    expect(await recordPayment(db, actor, request, 2_050_000)).toEqual(saved);
  });

  it("adds up partial payments", async () => {
    const id = await addInvoice();
    await recordPayment(db, actor, payment(id, 500_000));
    expect(await getInvoice(db, id)).toMatchObject({
      paid: 500_000,
      due: 1_550_000,
      status: "partial",
    });
    await recordPayment(db, actor, payment(id, 1_550_000));
    expect(await getInvoice(db, id)).toMatchObject({ due: 0, status: "paid" });
  });

  it("records a repeated request once", async () => {
    const input = payment(await addInvoice(), 500_000);
    const first = await recordPayment(db, actor, input);
    expect(await recordPayment(db, actor, input)).toEqual(first);
    expect((await getInvoice(db, input.invoiceId)).payments).toHaveLength(1);
    await expect(
      recordPayment(db, actor, { ...input, amount: 1 }),
    ).rejects.toThrow("Mã giao dịch");
  });

  it("refuses more than is due", async () => {
    const id = await addInvoice();
    await expect(
      recordPayment(db, actor, payment(id, 2_050_001)),
    ).rejects.toThrow("vượt quá");
  });

  it.each([0, -1, 1.5])("refuses the amount %s", async (amount) => {
    const id = await addInvoice();
    await expect(
      recordPayment(db, actor, payment(id, amount)),
    ).rejects.toThrow();
  });

  it("refuses a refund when nothing is owed to the tenant", async () => {
    const id = await addInvoice();
    await expect(recordRefund(db, actor, payment(id, 1))).rejects.toThrow(
      "vượt quá",
    );
  });

  it("refuses payment of a void invoice", async () => {
    const id = await addInvoice();
    await voidInvoice(db, actor, { invoiceId: id, reason: "Nhầm" });
    await expect(recordPayment(db, actor, payment(id, 1))).rejects.toThrow(
      "đã bị hủy",
    );
  });

  it("reverses a payment once and keeps both records", async () => {
    const id = await addInvoice();
    const { id: paymentId } = await recordPayment(
      db,
      actor,
      payment(id, 500_000),
    );
    const reverse = (target: string) =>
      reversePayment(db, actor, { paymentId: target, reason: "Nhầm" });
    const reversal = await reverse(paymentId);

    const invoice = await getInvoice(db, id);
    expect(invoice).toMatchObject({ due: 2_050_000, status: "unpaid" });
    expect(invoice.payments).toHaveLength(2);
    await expect(reverse(paymentId)).rejects.toThrow("trước đó");
    await expect(reverse(reversal.id)).rejects.toThrow("hoàn tác");
  });
});

it("does not report a reversed payment as a new success on retry", async () => {
  const invoiceId = await addInvoice();
  const request = payment(invoiceId, 400_000);
  const { id } = await recordPayment(db, actor, request);
  await reversePayment(db, actor, { paymentId: id, reason: "Nhầm" });
  await expect(recordPayment(db, actor, request)).rejects.toThrow(
    "đã được hoàn tác",
  );
  expect((await getInvoice(db, invoiceId)).due).toBe(2_050_000);
});
