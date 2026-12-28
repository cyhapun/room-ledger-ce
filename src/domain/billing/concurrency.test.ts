import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { createServerTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "./invoices";
import { recordPayment } from "./payments";
import { contractInvoices, getInvoice } from "./queries";
import { settleContract } from "./settlement";
import { actor, addContract, payment } from "./testing";

const serverUrl = process.env.TEST_DATABASE_URL;

// Runs in CI. Locally, set TEST_DATABASE_URL to any PostgreSQL server.
describe.skipIf(!serverUrl)("simultaneous writes", () => {
  let db: Database;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ db, drop } = await createServerTestDatabase(serverUrl ?? ""));
  });
  afterAll(() => drop?.());

  const succeeded = (results: PromiseSettledResult<unknown>[]) =>
    results.filter((result) => result.status === "fulfilled").length;

  async function addInvoice() {
    const { id: contractId } = await addContract(db);
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-05",
    });
    return { contractId, invoiceId: id };
  }

  it("keeps every payment (legacy defect 5)", async () => {
    const { invoiceId } = await addInvoice();
    await Promise.all(
      Array.from({ length: 8 }, () =>
        recordPayment(db, actor, payment(invoiceId, 100_000)),
      ),
    );
    expect((await getInvoice(db, invoiceId)).paid).toBe(800_000);
  });

  it("never takes more than is due", async () => {
    const { invoiceId } = await addInvoice();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        recordPayment(db, actor, payment(invoiceId, 900_000)),
      ),
    );
    expect(succeeded(results)).toBe(2);
    expect((await getInvoice(db, invoiceId)).due).toBe(200_000);
  });

  it("records one payment for a request sent five times", async () => {
    const { invoiceId } = await addInvoice();
    const input = payment(invoiceId, 100_000);
    await Promise.all(
      Array.from({ length: 5 }, () => recordPayment(db, actor, input)),
    );
    expect((await getInvoice(db, invoiceId)).payments).toHaveLength(1);
  });

  it("issues one invoice for a month", async () => {
    const { id: contractId } = await addContract(db);
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        issueMonthlyInvoice(db, actor, { contractId, period: "2027-05" }),
      ),
    );
    expect(succeeded(results)).toBe(1);
    expect(await contractInvoices(db, contractId)).toHaveLength(1);
  });

  it("counts a payment made during settlement once", async () => {
    const { contractId, invoiceId } = await addInvoice();
    const [paid] = await Promise.allSettled([
      recordPayment(db, actor, payment(invoiceId, 500_000)),
      settleContract(db, actor, {
        contractId,
        endedOn: "2027-06-19",
        reading: { currentIndex: 1000 },
      }),
    ]);
    const [may, settlement] = await contractInvoices(db, contractId);
    const debt = settlement.lines.find((line) => line.kind === "debt")?.amount;
    expect(may.due).toBe(0);
    expect(debt).toBe(paid.status === "fulfilled" ? 1_500_000 : 2_000_000);
  });
});
