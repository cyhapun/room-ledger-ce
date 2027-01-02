import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { knowledgeDocuments, knowledgeRevisions } from "@/db/schema";
import type { Vault } from "@/lib/vault";

const identifier = z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/);
const revisionSchema = z.strictObject({
  version: identifier,
  text: z.string().min(1).max(30_000),
  source: z.string().min(1).max(300),
  title: z.string().trim().min(1).max(100).optional(),
  summary: z.string().trim().min(1).max(180).optional(),
  terms: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  audience: z.enum(["staff", "trial"]).optional(),
});

export const knowledgeBundle = z.strictObject({
  format: z.literal(1),
  documents: z
    .array(
      z.strictObject({
        key: identifier,
        kind: z.enum(["guide", "rule", "evaluation"]),
        references: z.array(identifier).max(100),
        original: revisionSchema,
        proposed: revisionSchema.optional(),
      }),
    )
    .min(1)
    .max(250),
});

type Bundle = z.infer<typeof knowledgeBundle>;

function validate(input: unknown): Bundle {
  const parsed = knowledgeBundle.safeParse(input);
  if (!parsed.success) throw new Error("Invalid knowledge bundle");
  const { documents } = parsed.data;
  const keys = new Set(documents.map((entry) => entry.key));
  if (keys.size !== documents.length)
    throw new Error("Duplicate knowledge key");
  for (const entry of documents) {
    if (entry.references.some((key) => !keys.has(key)))
      throw new Error(`Unknown reference for ${entry.key}`);
    if (entry.original.version === entry.proposed?.version)
      throw new Error(`Duplicate source version for ${entry.key}`);
  }
  return parsed.data;
}

export function revisionDigest(vault: Vault, text: string) {
  // Hex preserves punctuation, accents and whitespace through the vault normalizer.
  return vault.digest(
    `assistant-knowledge-v1-${Buffer.from(text, "utf8").toString("hex")}`,
  );
}

export const payloadSchema = revisionSchema.omit({ version: true }).extend({
  references: z.array(identifier).max(100),
});

export function readKnowledgePayload(
  vault: Vault,
  row: { envelope: string; digest: string },
) {
  const value = vault.decrypt(row.envelope);
  if (revisionDigest(vault, value) !== row.digest)
    throw new Error("Knowledge integrity check failed");
  const payload = payloadSchema.safeParse(JSON.parse(value));
  if (!payload.success) throw new Error("Invalid knowledge payload");
  return payload.data;
}

export async function importKnowledge(
  db: Database,
  vault: Vault,
  input: unknown,
  options: { mode: "dry-run" | "apply"; expectedDatabase: string },
) {
  const bundle = validate(input);
  return db.transaction(async (tx) => {
    const result = await tx.execute<{ name: string }>(
      sql`select current_database() as name`,
    );
    const rows = result as unknown as { rows: { name: string }[] };
    if (
      !options.expectedDatabase ||
      rows.rows[0]?.name !== options.expectedDatabase
    )
      throw new Error("Unexpected knowledge database");

    const report = { documents: 0, revisions: 0, unchanged: 0 };
    const entries = [...bundle.documents].sort((a, b) =>
      a.key.localeCompare(b.key),
    );
    for (const entry of entries) {
      const matchDocument = eq(knowledgeDocuments.key, entry.key);
      const apply = options.mode === "apply";
      if (apply) {
        const inserted = await tx
          .insert(knowledgeDocuments)
          .values({ key: entry.key, kind: entry.kind })
          .onConflictDoNothing()
          .returning({ key: knowledgeDocuments.key });
        report.documents += inserted.length;
      }
      const query = tx.select().from(knowledgeDocuments).where(matchDocument);
      const [document] = apply ? await query.for("update") : await query;
      if (!document && !apply) report.documents++;
      if (document && document.kind !== entry.kind)
        throw new Error(`Knowledge kind conflict for ${entry.key}`);

      const stored = await tx
        .select()
        .from(knowledgeRevisions)
        .where(eq(knowledgeRevisions.documentKey, entry.key));
      const sources = entry.proposed
        ? [entry.original, entry.proposed]
        : [entry.original];
      for (const [index, source] of sources.entries()) {
        const payload = JSON.stringify({
          text: source.text,
          source: source.source,
          references: [...entry.references].sort(),
          title: source.title,
          summary: source.summary,
          terms: source.terms,
          audience: source.audience,
        } satisfies z.infer<typeof payloadSchema>);
        const digest = revisionDigest(vault, payload);
        const revision = index + 1;
        const previous = stored.find(
          (row) => row.sourceVersion === source.version,
        );
        if (previous) {
          if (
            previous.revision !== revision ||
            previous.digest !== digest ||
            vault.decrypt(previous.envelope) !== payload
          )
            throw new Error(`Knowledge revision conflict for ${entry.key}`);
          report.unchanged++;
          continue;
        }
        if (
          stored.some((row) => row.revision >= revision) ||
          (document &&
            (document.status !== "draft" || document.editVersion !== 1))
        )
          throw new Error(`Local knowledge edits for ${entry.key}`);
        if (apply) {
          await tx.insert(knowledgeRevisions).values({
            documentKey: entry.key,
            revision,
            sourceVersion: source.version,
            digest,
            envelope: vault.encrypt(payload),
          });
        }
        report.revisions++;
      }
    }
    return report;
  });
}
