import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { contracts } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import {
  billableMonths,
  describeMonth,
  issueMonthlyInvoice,
  previewMonthlyInvoice,
  voidInvoice,
} from "./invoices";
import {
  contractsToBill,
  debtByContract,
  findInvoice,
  listInvoices,
} from "./overview";
import { recordPayment } from "./payments";
import { contractInvoices, getInvoice } from "./queries";
import { actor, addContract, payment } from "./testing";

let db: Database;
beforeEach(async () => {
  db = await createTestDatabase();
});

const issue = (contractId: string, period: string, currentIndex?: number) =>
  issueMonthlyInvoice(db, actor, {
    contractId,
    period,
    reading: currentIndex === undefined ? undefined : { currentIndex },
  });

describe("previewMonthlyInvoice", () => {
  it("shows what issuing would save, and saves nothing", async () => {
    const { id: contractId } = await addContract(db);
    await issue(contractId, "2027-05");
    const input = {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1100 },
    };
    const preview = await previewMonthlyInvoice(db, input);
    expect(await contractInvoices(db, contractId)).toHaveLength(1);
    const { id } = await issueMonthlyInvoice(db, actor, input);
    const issued = await getInvoice(db, id);
    expect(issued.total).toBe(preview.total);
    expect(issued.lines).toMatchObject(preview.lines);
  });

  it("refuses what issuing would refuse", async () => {
    const { id: contractId } = await addContract(db);
    await expect(
      previewMonthlyInvoice(db, { contractId, period: "2027-07" }),
    ).rejects.toThrow("05/2027 trước");
  });
});

describe("billableMonths", () => {
  const contract = { startDate: "2027-05-20", legacyId: null };
  const imported = { startDate: "2027-05-20", legacyId: "x" };

  it.each([
    [contract, [], ["2027-05"]],
    [contract, ["2027-05", "2027-07"], ["2027-06", "2027-08"]],
    [imported, [], ["2027-05", "2027-06", "2027-07"]],
    [imported, ["2027-06"], ["2027-07"]],
  ])("%j billed %j", (from, billed, expected) => {
    expect(billableMonths(from, billed, "2027-07")).toEqual(expected);
  });

  it("only offers months that can be issued", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const june = await issue(id, "2027-06", 1010);
    await issue(id, "2027-07", 1020);
    await voidInvoice(db, actor, { invoiceId: june.id, reason: "Sai" });
    const [row] = await db.select().from(contracts);
    const [gap, next] = billableMonths(row, ["2027-05", "2027-07"], "2027-07");
    expect(await describeMonth(db, row, gap)).toEqual({
      usedIn: "2027-05",
      previousIndex: 1000,
    });
    expect(await describeMonth(db, row, next)).toEqual({
      usedIn: "2027-07",
      previousIndex: 1020,
    });
    await issue(id, next, 1030);
    await issue(id, gap, 1010);
  });
});

describe("contractsToBill", () => {
  it("lists rooms without an invoice by due date", async () => {
    const late = await addContract(db, { startDate: "2027-05-20" });
    const early = await addContract(db, { startDate: "2027-05-05" });
    const ended = { startDate: "2027-05-01", endedOn: "2027-05-30" };
    await addContract(db, ended);
    await addContract(db, { startDate: "2027-06-10" });
    await issue(early.id, "2027-05");
    const due = async (period: string) =>
      (await contractsToBill(db, period)).map(({ contract, dueOn }) => [
        contract.id,
        dueOn,
      ]);
    expect(await due("2027-05")).toEqual([[late.id, "2027-05-20"]]);
    expect(await due("2027-06")).toMatchObject([
      [late.id, "2027-05-20"],
      [early.id, "2027-06-05"],
      [expect.any(String), "2027-06-10"],
    ]);
  });

  it("does not ask for gaps between imported invoices", async () => {
    const { id } = await addContract(db, { legacyId: "old" });
    await issue(id, "2027-07", 1010);
    expect(await contractsToBill(db, "2027-07")).toEqual([]);
    expect(await contractsToBill(db, "2027-09")).toMatchObject([
      { period: "2027-08" },
    ]);
  });
});

describe("listInvoices", () => {
  it("filters by what is owed, month and void", async () => {
    const { id } = await addContract(db);
    const may = await issue(id, "2027-05");
    const june = await issue(id, "2027-06", 1010);
    const july = await issue(id, "2027-07", 1020);
    await recordPayment(db, actor, payment(may.id, 2_000_000));
    await voidInvoice(db, actor, { invoiceId: july.id, reason: "Sai" });
    const list = async (filter: Parameters<typeof listInvoices>[1]) =>
      (await listInvoices(db, filter, "2027-05")).map((invoice) => invoice.id);
    expect(await list("open")).toEqual([june.id]);
    expect(await list("month")).toEqual([may.id]);
    expect(await list("all")).toEqual([june.id, may.id]);
    expect(await list("void")).toEqual([july.id]);
  });

  it("mentions the other unpaid invoices of the contract", async () => {
    const { id } = await addContract(db);
    await issue(id, "2027-05");
    const june = await issue(id, "2027-06", 1010);
    expect(await findInvoice(db, june.id)).toMatchObject({
      otherDebt: 2_000_000,
      due: 2_085_000,
    });
    expect(await findInvoice(db, "abc")).toBeUndefined();
    expect(await debtByContract(db)).toEqual(new Map([[id, 4_085_000]]));
  });
});
