import { pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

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
