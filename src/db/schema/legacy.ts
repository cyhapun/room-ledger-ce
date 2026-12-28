import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** A verbatim copy of every imported MongoDB document. */
export const legacyDocuments = pgTable(
  "legacy_documents",
  {
    collection: text().notNull(),
    /** Matches `legacyId` on the record made from this document. */
    legacyId: text().notNull(),
    /** Canonical Extended JSON, encrypted: it can hold national IDs. */
    encryptedContent: text().notNull(),
    importedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.collection, table.legacyId] })],
);

/** Mistakes the import found in the legacy data, for the owner to check. */
export const legacyIssues = pgTable(
  "legacy_issues",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** A key of `ISSUES` in the import. */
    code: text().notNull(),
    collection: text().notNull(),
    legacyId: text().notNull(),
    room: text(),
    period: text(),
    /** Never holds personal data. */
    detail: text(),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index().on(table.collection, table.legacyId)],
);
