import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  integer,
  type PgTableExtraConfigValue,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    key: text().primaryKey(),
    kind: text({ enum: ["guide", "rule", "evaluation"] }).notNull(),
    status: text({ enum: ["draft", "published", "disabled", "archived"] })
      .notNull()
      .default("draft"),
    activeRevision: integer(),
    lastPublishedRevision: integer(),
    editVersion: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t): PgTableExtraConfigValue[] => [
    foreignKey({
      name: "knowledge_active_revision_fk",
      columns: [t.key, t.activeRevision],
      foreignColumns: [
        knowledgeRevisions.documentKey,
        knowledgeRevisions.revision,
      ],
    }),
    foreignKey({
      name: "knowledge_last_publication_fk",
      columns: [t.key, t.lastPublishedRevision],
      foreignColumns: [
        knowledgeRevisions.documentKey,
        knowledgeRevisions.revision,
      ],
    }),
    check(
      "knowledge_evaluation_never_published",
      sql`${t.kind} <> 'evaluation' or ${t.lastPublishedRevision} is null`,
    ),
    check("knowledge_key_format", sql`${t.key} ~ '^[a-z][a-z0-9_-]{0,79}$'`),
    check("knowledge_kind", sql`${t.kind} in ('guide', 'rule', 'evaluation')`),
    check(
      "knowledge_status",
      sql`${t.status} in ('draft', 'published', 'disabled', 'archived')`,
    ),
    check("knowledge_edit_version", sql`${t.editVersion} > 0`),
    check(
      "knowledge_publication",
      sql`(${t.status} = 'published') = (${t.activeRevision} is not null)
          and (${t.kind} <> 'evaluation' or ${t.activeRevision} is null)`,
    ),
  ],
);

export const knowledgeRevisions = pgTable(
  "knowledge_revisions",
  {
    documentKey: text().notNull(),
    revision: integer().notNull(),
    sourceVersion: text().notNull(),
    digest: text().notNull(),
    envelope: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t): PgTableExtraConfigValue[] => [
    primaryKey({ columns: [t.documentKey, t.revision] }),
    foreignKey({
      name: "knowledge_revision_document_fk",
      columns: [t.documentKey],
      foreignColumns: [knowledgeDocuments.key],
    }),
    unique("knowledge_revision_source").on(t.documentKey, t.sourceVersion),
    check("knowledge_revision_number", sql`${t.revision} > 0`),
    check("knowledge_revision_digest", sql`${t.digest} ~ '^[a-f0-9]{64}$'`),
    check(
      "knowledge_revision_envelope",
      sql`${t.envelope} ~ '^v1[.][A-Za-z0-9_-]+$' and length(${t.envelope}) <= 250000`,
    ),
  ],
);
