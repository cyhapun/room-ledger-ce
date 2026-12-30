import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

const bytea = customType<{ data: Uint8Array }>({
  dataType: () => "bytea",
});

export const billingKind = pgEnum("billing_kind", ["monthly", "settlement"]);
export const lineKind = pgEnum("line_kind", [
  "rent",
  "electricity",
  "water",
  "other",
  "debt",
  "refund",
  "deposit",
  "adjustment",
]);
export const paymentMethod = pgEnum("payment_method", [
  "cash",
  "transfer",
  "other",
  /** Not cash: an old debt moved to the settlement of its contract. */
  "settlement",
]);
export const auditSource = pgEnum("audit_source", [
  "ui",
  "assistant",
  "import",
  "cli",
]);

// Functions, because a column builder shared by tables keeps the first name.
const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();
/** MongoDB `_id` of the record this row was imported from. */
const legacyId = () => text().unique();
/**
 * Set on imported rows that break a rule the app now enforces. They are kept
 * and shown, and are exempt from uniqueness until the owner resolves them.
 */
const needsReview = () => boolean().notNull().default(false);

const isPeriod = (column: AnyPgColumn) =>
  sql`${column} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`;

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    number: text().notNull().unique(),
    /** Suggested rent for new contracts. The agreed rent is on the contract. */
    listPrice: integer().notNull(),
    archivedAt: timestamp({ withTimezone: true }),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [check("rooms_list_price_check", sql`${table.listPrice} >= 0`)],
);

export const tariffs = pgTable(
  "tariffs",
  {
    id: id(),
    /** Null applies to every room without its own tariff. */
    roomId: uuid().references(() => rooms.id),
    electricityPrice: integer().notNull(),
    waterFee: integer().notNull(),
    effectiveFrom: date().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    unique("tariffs_room_effective_from_unique")
      .on(table.roomId, table.effectiveFrom)
      .nullsNotDistinct(),
    check(
      "tariffs_prices_check",
      sql`${table.electricityPrice} >= 0 AND ${table.waterFee} >= 0`,
    ),
  ],
);

export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    fullName: text().notNull(),
    nationalIdEncrypted: text(),
    /** Keyed HMAC, for lookups and duplicate detection. */
    nationalIdDigest: text(),
    phoneEncrypted: text(),
    gender: text(),
    birthYear: integer(),
    needsReview: needsReview(),
    archivedAt: timestamp({ withTimezone: true }),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("tenants_national_id_digest_unique")
      .on(table.nationalIdDigest)
      .where(sql`NOT ${table.needsReview}`),
  ],
);

// A hand-written migration adds an exclusion constraint so that two contracts
// for one room cannot overlap. Drizzle cannot express it.
export const contracts = pgTable(
  "contracts",
  {
    id: id(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id),
    rent: integer().notNull(),
    /** Deposit held. An absent target on older leases means the same amount. */
    deposit: integer().notNull().default(0),
    agreedDeposit: integer(),
    startDate: date().notNull(),
    /** Agreed end. It does not end the contract. */
    plannedEndDate: date(),
    /** Last day of the contract. Null while it is active. */
    endedOn: date(),
    startMeterIndex: integer().notNull(),
    handover: jsonb().$type<{ previousIndex: number; reason: string }>(),
    /** Imported free text, such as "6 tháng". Shown and never used in rules. */
    legacyTerm: text(),
    needsReview: needsReview(),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [
    index("contracts_room_id_index").on(table.roomId),
    check(
      "contracts_amounts_check",
      sql`${table.rent} >= 0 AND ${table.deposit} >= 0 AND ${table.startMeterIndex} >= 0`,
    ),
    check(
      "contracts_deposit_limit",
      sql`${table.agreedDeposit} IS NULL OR ${table.deposit} <= ${table.agreedDeposit}`,
    ),
    check("contracts_dates_check", sql`${table.endedOn} >= ${table.startDate}`),
  ],
);

export const contractTenants = pgTable(
  "contract_tenants",
  {
    contractId: uuid()
      .notNull()
      .references(() => contracts.id),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id),
    /** The person named on invoices. */
    isPrimary: boolean().notNull().default(false),
    /** To the person named on invoices, such as "Mẹ". */
    relation: text(),
  },
  (table) => [
    primaryKey({ columns: [table.contractId, table.tenantId] }),
    uniqueIndex("contract_tenants_primary_unique")
      .on(table.contractId)
      .where(sql`${table.isPrimary}`),
    index("contract_tenants_tenant_id_index").on(table.tenantId),
  ],
);

/** Each time a later end was agreed on. The contract holds the current end. */
export const contractRenewals = pgTable(
  "contract_renewals",
  {
    id: id(),
    contractId: uuid()
      .notNull()
      .references(() => contracts.id),
    /** Null when no end had been agreed on. */
    previousEndDate: date(),
    /** Null when the end was left open. */
    newEndDate: date(),
    createdAt: createdAt(),
  },
  (table) => [
    index("contract_renewals_contract_id_index").on(table.contractId),
  ],
);

/** Photos of the signed paper. They show national IDs, so they are encrypted. */
export const contractPhotos = pgTable(
  "contract_photos",
  {
    id: id(),
    contractId: uuid()
      .notNull()
      .references(() => contracts.id),
    /** A JPEG, encrypted by the vault. */
    encryptedImage: bytea().notNull(),
    createdAt: createdAt(),
    /** Set when it was taken off the contract. */
    removedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index("contract_photos_contract_id_index").on(table.contractId)],
);

export const meterReadings = pgTable(
  "meter_readings",
  {
    id: id(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id),
    /** Null only for imported readings that no invoice of a contract used. */
    contractId: uuid().references(() => contracts.id),
    period: text().notNull(),
    kind: billingKind().notNull().default("monthly"),
    previousIndex: integer().notNull(),
    currentIndex: integer().notNull(),
    /** kWh used on the old meter when it was replaced during the period. */
    replacedMeterUsage: integer().notNull().default(0),
    unitPrice: integer().notNull(),
    voidedAt: timestamp({ withTimezone: true }),
    needsReview: needsReview(),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("meter_readings_contract_period_kind_unique")
      .on(table.contractId, table.period, table.kind)
      .where(sql`${table.voidedAt} IS NULL AND NOT ${table.needsReview}`),
    index("meter_readings_room_id_period_index").on(table.roomId, table.period),
    check("meter_readings_period_check", isPeriod(table.period)),
    check(
      "meter_readings_index_check",
      sql`${table.needsReview} OR (${table.previousIndex} >= 0 AND ${table.currentIndex} >= ${table.previousIndex} AND ${table.replacedMeterUsage} >= 0 AND ${table.unitPrice} >= 0)`,
    ),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    contractId: uuid()
      .notNull()
      .references(() => contracts.id),
    period: text().notNull(),
    kind: billingKind().notNull(),
    readingId: uuid().references(() => meterReadings.id),
    previousInvoiceId: uuid(),
    checkout: jsonb().$type<{
      endedOn: string;
      deposit: number;
      retain: number;
      collected: {
        period: string;
        total: number;
        rent: number;
        water: number;
        paid: number;
      } | null;
    }>(),
    issuedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    voidedAt: timestamp({ withTimezone: true }),
    voidReason: text(),
    note: text(),
    needsReview: needsReview(),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("invoices_contract_period_kind_unique")
      .on(table.contractId, table.period, table.kind)
      .where(sql`${table.voidedAt} IS NULL AND NOT ${table.needsReview}`),
    check("invoices_period_check", isPeriod(table.period)),
    check(
      "invoices_void_reason_check",
      sql`(${table.voidedAt} IS NULL) = (${table.voidReason} IS NULL)`,
    ),
  ],
);

export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: id(),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id),
    position: integer().notNull(),
    kind: lineKind().notNull(),
    description: text().notNull(),
    quantity: integer().notNull(),
    unitPrice: integer().notNull(),
    amount: integer().notNull(),
  },
  (table) => [
    unique("invoice_lines_invoice_position_unique").on(
      table.invoiceId,
      table.position,
    ),
    check(
      "invoice_lines_amount_check",
      sql`${table.amount} = ${table.quantity} * ${table.unitPrice}`,
    ),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id),
    /** Negative for reversals and for money refunded to the tenant. */
    amount: integer().notNull(),
    method: paymentMethod().notNull(),
    paidAt: timestamp({ withTimezone: true }).notNull(),
    note: text(),
    reversesPaymentId: uuid()
      .unique()
      .references((): AnyPgColumn => payments.id),
    /** The settlement that took over the debt. */
    settlementInvoiceId: uuid().references(() => invoices.id),
    /** Chosen by the client so that a repeated request is recorded once. */
    idempotencyKey: uuid().unique(),
    legacyId: legacyId(),
    createdAt: createdAt(),
  },
  (table) => [
    index("payments_invoice_id_index").on(table.invoiceId),
    check("payments_amount_check", sql`${table.amount} <> 0`),
    check(
      "payments_settlement_check",
      sql`(${table.method} = 'settlement') = (${table.settlementInvoiceId} IS NOT NULL)`,
    ),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Null when the actor is a script, or the account was removed. */
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    source: auditSource().notNull(),
    action: text().notNull(),
    /** Text, because imported accounts keep the id of the legacy app. */
    entityId: text().notNull(),
    /** Never put national IDs or phone numbers here. */
    details: jsonb().notNull(),
  },
  (table) => [index("audit_log_entity_id_index").on(table.entityId)],
);
