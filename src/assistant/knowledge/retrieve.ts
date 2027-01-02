import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  knowledgeDocuments as docs,
  knowledgeRevisions as revisions,
} from "@/db/schema";
import { BusinessRuleError } from "@/domain/errors";
import type { Vault } from "@/lib/vault";
import { guidanceFor } from "../guidance";
import { normalize, type State } from "../workflow";
import { readKnowledgePayload } from "./import";

const key = z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/);
const maxDocuments = 3;
const maxCatalog = 12;
const maxExcerpt = 4000;
/** Returns complete paragraphs, with the same length budget used by the tool. */
export function knowledgeExcerpt(
  id: string,
  text: string,
  budget = maxExcerpt,
) {
  let remaining = budget - id.length - 2;
  const excerpts: string[] = [];
  let truncated = false;
  for (const paragraph of text.trim().split(/\n\s*\n/)) {
    if (!paragraph) continue;
    if (paragraph.length + 2 > remaining) {
      truncated = true;
      break;
    }
    excerpts.push(paragraph);
    remaining -= paragraph.length + 2;
  }
  return { text: excerpts.join("\n\n"), remaining, truncated };
}
export const guidanceArguments = z.strictObject({
  topic: key.optional(),
  ids: z.array(key).min(1).max(maxDocuments).optional(),
  query: z.string().trim().min(1).max(120).optional(),
});
const summary = z.strictObject({
  id: key,
  title: z.string().max(100),
  summary: z.string().max(180).optional(),
});
export const guidanceResult = z.strictObject({
  rules: z.array(z.string()),
  matches: z.array(summary).max(maxCatalog).optional(),
  missing: z.array(key).max(maxDocuments).optional(),
  truncated: z.boolean().optional(),
});
export type KnowledgeStamp = {
  key: string;
  revision: number;
  audience: "staff" | "trial";
};
export type KnowledgeReader = ReturnType<typeof knowledgeReader>;

function unavailable() {
  return new BusinessRuleError(
    "Chưa thể đọc tài liệu nghiệp vụ. Hãy thử lại trước khi tiếp tục.",
  );
}

export function knowledgeReader(
  db: Database,
  vault: Vault,
  audience: KnowledgeStamp["audience"],
) {
  async function load(keys?: string[]) {
    try {
      const rows = await db
        .select({
          key: docs.key,
          revision: revisions.revision,
          envelope: revisions.envelope,
          digest: revisions.digest,
        })
        .from(docs)
        .innerJoin(
          revisions,
          and(
            eq(docs.key, revisions.documentKey),
            eq(docs.activeRevision, revisions.revision),
          ),
        )
        .where(
          and(
            eq(docs.status, "published"),
            ne(docs.kind, "evaluation"),
            keys ? inArray(docs.key, keys) : undefined,
          ),
        )
        .orderBy(asc(docs.key))
        .limit(251);
      if (rows.length > 250) throw unavailable();
      return rows.flatMap((row) => {
        const payload = readKnowledgePayload(vault, row);
        return audience === "trial" && payload.audience !== "trial"
          ? []
          : [{ key: row.key, revision: row.revision, ...payload }];
      });
    } catch {
      throw unavailable();
    }
  }

  async function catalog(query: string) {
    const words = [
      ...new Set(
        normalize(query)
          .split(/[^a-z0-9]+/)
          .filter((word) => word.length > 1),
      ),
    ];
    const documents = await load();
    return documents
      .map((doc) => {
        const searchable = new Set(
          normalize(
            [doc.key, doc.title, doc.summary, ...(doc.terms ?? [])].join(" "),
          ).split(/[^a-z0-9]+/),
        );
        return {
          id: doc.key,
          title: doc.title ?? doc.key,
          summary: doc.summary,
          score: words.filter((word) => searchable.has(word)).length,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, maxCatalog)
      .map(({ score: _score, ...item }) => item);
  }

  return {
    catalog,
    async read(args: unknown, state: State) {
      const { topic, ids, query } = guidanceArguments.parse(args);
      if (Number(!!topic) + Number(!!ids) + Number(!!query) !== 1)
        throw new BusinessRuleError(
          "Hãy chọn tài liệu hoặc tìm chủ đề nghiệp vụ.",
        );
      if (query)
        return {
          data: { rules: [], matches: await catalog(query) },
          stamps: [],
        };
      const selected = [...new Set(ids ?? (topic ? [topic] : []))];
      const applicable = guidanceFor(state).rules.map(({ id }) =>
        id.toLowerCase(),
      );
      const rows = await load([...new Set([...selected, ...applicable])]);
      const byKey = new Map(rows.map((row) => [row.key, row]));
      const missing = selected.filter((id) => !byKey.has(id));
      const rules: string[] = [];
      const stamps: KnowledgeStamp[] = [];
      let remaining = maxExcerpt;
      let truncated = false;
      if (!missing.length) {
        const order = [...new Set([...selected, ...applicable])].filter((id) =>
          byKey.has(id),
        );
        truncated = order.length > maxDocuments;
        for (const id of order.slice(0, maxDocuments)) {
          const row = byKey.get(id);
          if (!row) continue;
          const excerpt = knowledgeExcerpt(id, row.text, remaining);
          truncated ||= excerpt.truncated;
          if (excerpt.text) {
            remaining = excerpt.remaining;
            rules.push(`${id}: ${excerpt.text}`);
            stamps.push({ key: id, revision: row.revision, audience });
          }
        }
      }
      const absent = selected.filter(
        (id) => !stamps.some((stamp) => stamp.key === id),
      );
      return { data: { rules, missing: absent, truncated }, stamps };
    },
  };
}

/** Take row locks inside the same transaction that commits the proposed write. */
export async function knowledgeIsCurrent(
  db: Database,
  stamps: KnowledgeStamp[],
) {
  if (!stamps.length) return true;
  const active = await db
    .select({ key: docs.key, revision: docs.activeRevision })
    .from(docs)
    .where(
      and(
        inArray(
          docs.key,
          stamps.map(({ key }) => key),
        ),
        eq(docs.status, "published"),
        ne(docs.kind, "evaluation"),
      ),
    )
    .orderBy(asc(docs.key))
    .for("share");
  const versions = new Map(active.map(({ key, revision }) => [key, revision]));
  return stamps.every(({ key, revision }) => versions.get(key) === revision);
}
