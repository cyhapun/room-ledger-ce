import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  contracts,
  contractTenants,
  meterReadings,
  payments,
  rooms,
  tenants,
} from "@/db/schema";
import { loadInvoices } from "@/domain/billing/queries";
import type { Vault } from "@/lib/vault";
import { decryptFernet, isFernetToken } from "./fernet";
import { EXPLAINED_FIELDS, type Issue } from "./issues";
import { legacyInvoiceView } from "./legacy-view";
import {
  type LegacyData,
  type LegacyDocument,
  toDate,
  toInteger,
  toText,
  toTimestamp,
} from "./values";

export type Difference = {
  collection: string;
  legacyId: string;
  field: string;
  /** Hidden for tenants. */
  legacy: string;
  current: string;
  /** The conversion already reported why this record differs. */
  explained: boolean;
};

type Fields = Record<string, unknown>;
const HIDDEN = "(ẩn)";

/** Reads the saved rows back and compares them with the legacy app. */
export async function compare(
  db: Database,
  data: LegacyData,
  issues: Issue[],
  options: { vault: Vault; legacyKey: string | undefined; waterFee: number },
): Promise<Difference[]> {
  const differences: Difference[] = [];
  const explained = new Set(
    issues.flatMap(({ code, collection, legacyId }) =>
      (EXPLAINED_FIELDS[code] ?? []).map(
        (field) => `${collection} ${legacyId} ${field}`,
      ),
    ),
  );

  const check = (
    collection: keyof LegacyData,
    saved: Map<string, Fields>,
    expected: (document: LegacyDocument) => Fields,
    hidden = false,
  ) => {
    for (const document of data[collection]) {
      const legacyId = toText(document._id);
      const add = (field: string, legacy: unknown, current: unknown) =>
        differences.push({
          collection,
          legacyId,
          field,
          legacy: hidden ? HIDDEN : String(legacy),
          current: hidden ? HIDDEN : String(current),
          explained: explained.has(`${collection} ${legacyId} ${field}`),
        });
      const row = saved.get(legacyId);
      if (!row) {
        add("record", "có", "thiếu");
        continue;
      }
      for (const [field, legacy] of Object.entries(expected(document))) {
        if (legacy !== row[field]) {
          add(field, legacy, row[field]);
        }
      }
    }
  };

  const roomRows = await db.select().from(rooms);
  const roomIds = new Map(roomRows.map((room) => [room.id, room.legacyId]));
  check("rooms", byLegacyId(roomRows), (document) => ({
    number: toText(document.room_number),
    listPrice: toInteger(document.price) ?? 0,
  }));

  const plain = (value: unknown) => {
    const text = toText(value);
    return isFernetToken(text) && options.legacyKey
      ? decryptFernet(text, options.legacyKey).trim()
      : text;
  };
  const decrypt = (value: string | null) =>
    value ? options.vault.decrypt(value) : "";
  const tenantRows = await db.select().from(tenants);
  check(
    "tenants",
    byLegacyId(
      tenantRows.map((tenant) => ({
        ...tenant,
        nationalId: decrypt(tenant.nationalIdEncrypted),
        phone: decrypt(tenant.phoneEncrypted),
      })),
    ),
    (document) => ({
      fullName: toText(document.full_name),
      nationalId: plain(document.cccd),
      phone: plain(document.phone),
      gender: toText(document.gender) || null,
      birthYear: toInteger(document.birth_year),
    }),
    true,
  );

  // The legacy app finds rooms and tenants by id only, and shows a blank when
  // that fails. A blank is not compared: the import may know more.
  const legacyRooms = byId(data.rooms);
  const legacyTenants = byId(data.tenants);
  const contractRows = await db
    .select({ contract: contracts, tenant: tenants.legacyId })
    .from(contracts)
    .leftJoin(contractTenants, eq(contractTenants.contractId, contracts.id))
    .leftJoin(tenants, eq(tenants.id, contractTenants.tenantId));
  const contractFields = contractRows.map(({ contract, tenant }) => ({
    ...contract,
    room: roomIds.get(contract.roomId),
    tenant,
  }));
  const people = (contract: LegacyDocument | undefined): Fields => {
    const room = legacyRooms.get(toText(contract?.room_id));
    const tenant = legacyTenants.get(toText(contract?.tenant_id));
    return {
      ...(room && { room: toText(room._id) }),
      ...(tenant && { tenant: toText(tenant._id) }),
    };
  };
  check("contracts", byLegacyId(contractFields), (document) => ({
    ...people(document),
    startDate: toDate(document.start_date),
    endedOn: toDate(document.termination_date),
    deposit: toInteger(document.deposit) ?? 0,
  }));

  const readingRows = await db.select().from(meterReadings);
  check(
    "electric_readings",
    byLegacyId(
      readingRows.map((reading) => ({
        ...reading,
        room: roomIds.get(reading.roomId),
        usage: reading.currentIndex - reading.previousIndex,
      })),
    ),
    (document) => {
      const room = legacyRooms.get(toText(document.room_id));
      const usage = toInteger(document.usage);
      return {
        ...(room && { room: toText(room._id) }),
        period: toText(document.month),
        previousIndex: toInteger(document.old_index ?? 0),
        currentIndex: toInteger(document.new_index),
        ...(usage !== null && { usage }),
        unitPrice: toInteger(document.price_per_kwh) ?? 0,
      };
    },
  );

  const contractsById = new Map(
    contractFields.map((contract) => [contract.id, contract]),
  );
  const invoiceRows = (await loadInvoices(db)).map((invoice) => {
    const sum = (kind: string) =>
      invoice.lines
        .filter((line) => line.kind === kind)
        .reduce((total, line) => total + line.amount, 0);
    const contract = contractsById.get(invoice.contractId);
    return {
      legacyId: invoice.legacyId,
      room: contract?.room,
      tenant: contract?.tenant,
      period: invoice.period,
      kind: invoice.kind,
      rent: sum("rent"),
      electricity: sum("electricity"),
      water: sum("water"),
      other: sum("other"),
      total: invoice.total,
      paid: invoice.paid,
      remaining: Math.max(0, invoice.due),
      status: invoice.due <= 0 ? "paid" : "unpaid",
    };
  });
  const legacyContracts = byId(data.contracts);
  const paymentsByBill = Map.groupBy(data.payments, (payment) =>
    toText(payment.bill_id),
  );
  check("bills", byLegacyId(invoiceRows), (document) => {
    const shown = legacyInvoiceView(
      document,
      paymentsByBill.get(toText(document._id)) ?? [],
      options.waterFee,
    );
    return {
      ...people(legacyContracts.get(toText(document.contract_id))),
      period: toText(document.month),
      kind: document.type === "liquidation" ? "settlement" : "monthly",
      ...shown,
      // The legacy app only tells paid invoices from the others.
      status: shown.status === "paid" ? "paid" : "unpaid",
    };
  });

  const invoiceLegacyIds = new Map(
    (await loadInvoices(db)).map((invoice) => [invoice.id, invoice.legacyId]),
  );
  const paymentRows = await db.select().from(payments);
  check(
    "payments",
    byLegacyId(
      paymentRows.map((payment) => ({
        ...payment,
        bill: invoiceLegacyIds.get(payment.invoiceId),
        paidAt: payment.paidAt.toISOString(),
      })),
    ),
    (document) => {
      const paidAt = toTimestamp(document.payment_date);
      return {
        bill: toText(document.bill_id),
        amount: toInteger(document.amount),
        ...(paidAt && { paidAt: paidAt.toISOString() }),
      };
    },
  );
  return differences;
}

function byLegacyId<Row extends { legacyId: string | null }>(
  rows: Row[],
): Map<string, Fields> {
  return new Map(rows.map((row) => [row.legacyId ?? "", row]));
}

function byId(documents: LegacyDocument[]) {
  return new Map(documents.map((document) => [toText(document._id), document]));
}
