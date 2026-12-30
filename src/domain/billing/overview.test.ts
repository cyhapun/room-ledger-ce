import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { contracts } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { listContracts } from "@/domain/contracts/queries";
import { draftMonthlyInvoice } from "./draft";
import {
  billableMonths,
  describeMonth,
  issueMonthlyInvoice,
  voidInvoice,
} from "./invoices";
import {
  contractsToBill,
  findInvoice,
  listInvoices,
  paymentStatuses,
  roomHistory,
} from "./overview";
import { recordPayment } from "./payments";
import { getInvoice } from "./queries";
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

describe("describeMonth", () => {
  it("gives the form the same numbers as the saved invoice", async () => {
    const contract = await addContract(db);
    await issue(contract.id, "2027-05");
    const month = await describeMonth(db, contract, "2027-06");
    const draft = draftMonthlyInvoice(month, { currentIndex: 1100 });
    const issued = await getInvoice(
      db,
      (await issue(contract.id, "2027-06", 1100)).id,
    );
    expect(issued.total).toBe(draft.total);
    expect(issued.lines).toMatchObject(draft.lines);
  });

  it("knows the usual use after two readings", async () => {
    const contract = await addContract(db);
    await issue(contract.id, "2027-05");
    const usual = async (period: string) =>
      (await describeMonth(db, contract, period)).utilities?.usualUsage;
    await issue(contract.id, "2027-06", 1040);
    expect(await usual("2027-07")).toBeNull();
    await issue(contract.id, "2027-07", 1090);
    expect(await usual("2027-08")).toBe(45);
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
    expect(await describeMonth(db, row, gap)).toMatchObject({
      utilities: { usedIn: "2027-05", previousIndex: 1000 },
    });
    expect(await describeMonth(db, row, next)).toMatchObject({
      utilities: { usedIn: "2027-07", previousIndex: 1020 },
    });
    const preview = await describeMonth(db, row, gap);
    expect(() => draftMonthlyInvoice(preview, { currentIndex: 1009 })).toThrow(
      "phải là 1010",
    );
    expect(
      draftMonthlyInvoice(preview, { currentIndex: 1010 }).reading
        ?.currentIndex,
    ).toBe(1010);
    await issue(id, next, 1030);
    await issue(id, gap, 1010);
  });
});

describe("roomHistory", () => {
  it("keeps the debts of former tenants apart, newest first", async () => {
    const now = await addContract(db, { startDate: "2027-07-20" });
    const before = await addContract(db, { startDate: "2027-05-20" });
    await issue(before.id, "2027-05");
    await db
      .update(contracts)
      .set({ roomId: now.roomId, endedOn: "2027-06-20" })
      .where(eq(contracts.id, before.id));
    const { id } = await issue(now.id, "2027-07");
    await recordPayment(db, actor, payment(id, 500_000));
    await addContract(db);

    const history = await roomHistory(db, now.roomId);
    expect(history.contracts).toMatchObject([
      { id: now.id, debt: 1_550_000 },
      { id: before.id, debt: 2_050_000 },
    ]);
    expect(history.invoices.map(({ period }) => period)).toEqual([
      "2027-07",
      "2027-05",
    ]);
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
    await recordPayment(db, actor, payment(may.id, 2_050_000));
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
      otherDebt: 2_050_000,
      due: 2_085_000,
    });
    expect(await findInvoice(db, "abc")).toBeUndefined();
  });
});

describe("paymentStatuses", () => {
  it("follows a contract from the due day to the payment", async () => {
    const contract = await addContract(db);
    const on = async (day: string) => {
      const active = await listContracts(db, { ended: false });
      return (await paymentStatuses(db, active, day)).get(contract.id);
    };
    expect(await on("2027-05-10")).toBe("not_due");
    expect(await on("2027-05-18")).toBe("due_soon");
    expect(await on("2027-05-20")).toBe("due_today");
    expect(await on("2027-05-21")).toBe("overdue");
    const { id } = await issue(contract.id, "2027-05");
    expect(await on("2027-05-21")).toBe("unpaid");
    expect(await on("2027-06-01")).toBe("previous_unpaid");
    await recordPayment(db, actor, payment(id, 2_050_000));
    expect(await on("2027-05-21")).toBe("paid");
    expect(await on("2027-06-01")).toBe("not_due");
  });
});
