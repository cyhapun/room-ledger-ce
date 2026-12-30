import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { createTestDatabase } from "@/db/testing";
import { issueMonthlyInvoice } from "@/domain/billing/invoices";
import { getInvoice } from "@/domain/billing/queries";
import { actor, addContract } from "@/domain/billing/testing";
import { addTariff, listTariffs, removeTariff } from "./service";

let db: Database;
beforeAll(async () => {
  db = await createTestDatabase();
});

const prices = { electricityPrice: 4000, waterFee: 60_000 };

describe("tariffs", () => {
  it("refuses a second price for a month, for all rooms or for one", async () => {
    const { roomId } = await addContract(db);
    for (const target of [null, roomId]) {
      const input = { ...prices, roomId: target, period: "2028-01" };
      await addTariff(db, actor, input);
      await expect(addTariff(db, actor, input)).rejects.toThrow("01/2028");
    }
    expect((await listTariffs(db))[0].effectiveFrom).toBe("2028-01-01");
  });

  it("removes a mistake, but not a price that was used", async () => {
    const { id: contractId, roomId } = await addContract(db);
    const wrong = await addTariff(db, actor, {
      ...prices,
      roomId,
      period: "2027-04",
    });
    await removeTariff(db, actor, wrong.id);
    const used = await addTariff(db, actor, {
      ...prices,
      roomId,
      period: "2027-05",
    });
    await issueMonthlyInvoice(db, actor, { contractId, period: "2027-05" });
    await expect(removeTariff(db, actor, used.id)).rejects.toThrow(
      "Hãy thêm giá mới",
    );
    const { id } = await issueMonthlyInvoice(db, actor, {
      contractId,
      period: "2027-06",
      reading: { currentIndex: 1010 },
    });
    expect((await getInvoice(db, id)).lines[1].unitPrice).toBe(4000);
    await expect(removeTariff(db, actor, used.id)).rejects.toThrow(
      "Hãy thêm giá mới",
    );
  });
});
