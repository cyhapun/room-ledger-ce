import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  knowledgeDocuments as docs,
  knowledgeRevisions as revisions,
  user,
} from "@/db/schema";
import { recordAudit } from "@/domain/audit/log";
import { BusinessRuleError } from "@/domain/errors";
import { type CurrentUser, ForbiddenError } from "@/lib/auth/session";
import type { Vault } from "@/lib/vault";
import { payloadSchema, readKnowledgePayload, revisionDigest } from "./import";

type Admin = Pick<CurrentUser, "id" | "role" | "guest">;
export const knowledgeKey = z
  .string()
  .regex(
    /^[a-z][a-z0-9_-]{0,79}$/,
    "Dùng chữ thường, số, dấu gạch và bắt đầu bằng chữ.",
  );
export const editorFields = z.strictObject({
  title: z.string().trim().min(1, "Hãy nhập tiêu đề.").max(100),
  summary: z.string().trim().max(180),
  terms: z
    .string()
    .max(1700)
    .transform((text) => [
      ...new Set(
        text
          .split(",")
          .map((term) => term.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(z.string().max(80)).max(20)),
  text: z
    .string()
    .max(30_000)
    .refine((text) => text.trim().length > 0, "Hãy nhập nội dung."),
});
export type EditorValues = z.input<typeof editorFields>;
type Payload = z.infer<typeof payloadSchema>;

async function authorize(db: Database, actor: Admin, write = false) {
  if (actor.guest || actor.role !== "admin")
    throw new ForbiddenError("accounts:manage");
  const query = db
    .select({ role: user.role })
    .from(user)
    .where(eq(user.id, actor.id));
  const [account] = write ? await query.for("share") : await query;
  if (account?.role !== "admin") throw new ForbiddenError("accounts:manage");
}

export async function listKnowledge(db: Database, vault: Vault, actor: Admin) {
  await authorize(db, actor);
  const rows = await db
    .select({
      document: docs,
      revision: revisions.revision,
      digest: revisions.digest,
      envelope: revisions.envelope,
    })
    .from(docs)
    .innerJoin(
      revisions,
      and(
        eq(revisions.documentKey, docs.key),
        eq(
          revisions.revision,
          sql<number>`(select max(r.revision) from knowledge_revisions r where r.document_key = ${docs.key})`,
        ),
      ),
    )
    .orderBy(desc(docs.updatedAt), docs.key);
  return rows.map(({ document, revision, ...row }) => {
    const { title, summary } = readKnowledgePayload(vault, row);
    return { ...document, revision, title, summary };
  });
}

export async function getKnowledge(
  db: Database,
  vault: Vault,
  actor: Admin,
  key: string,
) {
  await authorize(db, actor);
  if (!knowledgeKey.safeParse(key).success) return null;
  // A single query keeps the active pointer and displayed revisions consistent.
  const rows = await db
    .select({ document: docs, row: revisions })
    .from(docs)
    .innerJoin(revisions, eq(docs.key, revisions.documentKey))
    .where(eq(docs.key, key))
    .orderBy(desc(revisions.revision));
  if (!rows[0]) return null;
  return {
    document: rows[0].document,
    versions: rows.map(({ row }) => ({
      revision: row.revision,
      createdAt: row.createdAt,
      payload: readKnowledgePayload(vault, row),
    })),
  };
}

async function append(
  db: Database,
  vault: Vault,
  key: string,
  revision: number,
  payload: Payload,
) {
  const text = JSON.stringify(payloadSchema.parse(payload));
  const envelope = vault.encrypt(text);
  if (envelope.length > 250_000)
    throw new BusinessRuleError(
      "Nội dung quá lớn. Hãy chia thành các tài liệu ngắn hơn.",
    );
  await db.insert(revisions).values({
    documentKey: key,
    revision,
    sourceVersion: `ui-${randomUUID()}`,
    envelope,
    digest: revisionDigest(vault, text),
  });
}

function fromEditor(input: unknown, previous?: Payload): Payload {
  const { title, summary, terms, text } = editorFields.parse(input);
  return {
    title,
    summary: summary || undefined,
    terms,
    text,
    source: "Knowledge editor",
    references: previous?.references ?? [],
    audience: previous?.audience ?? "staff",
  };
}

export async function createKnowledge(
  db: Database,
  vault: Vault,
  actor: Admin,
  key: string,
  input: unknown,
) {
  return db.transaction(async (tx) => {
    await authorize(tx, actor, true);
    const payload = fromEditor(input);
    const parsed = knowledgeKey.safeParse(key);
    if (!parsed.success)
      throw new BusinessRuleError(
        "Mã tài liệu cần bắt đầu bằng chữ thường và chỉ dùng chữ thường, số hoặc dấu gạch.",
      );
    const created = await tx
      .insert(docs)
      .values({ key, kind: "guide" })
      .onConflictDoNothing()
      .returning({ key: docs.key });
    if (!created.length)
      throw new BusinessRuleError("Mã tài liệu đã được sử dụng.");
    await append(tx, vault, key, 1, payload);
    await recordAudit(
      tx,
      { id: actor.id, source: "ui" },
      "knowledge.create",
      key,
      { revision: 1 },
    );
  });
}

const positive = z.int().min(1);
const changeSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("edit"), input: z.unknown() }),
  z.object({ op: z.enum(["publish", "restore"]), revision: positive }),
  z.object({ op: z.enum(["disable", "enable", "archive"]) }),
]);
type Change = z.input<typeof changeSchema>;

export async function changeKnowledge(
  db: Database,
  vault: Vault,
  actor: Admin,
  key: string,
  expected: number,
  request: Change,
) {
  return db.transaction(async (tx) => {
    await authorize(tx, actor, true);
    const change = changeSchema.parse(request);
    const [doc] = await tx
      .select()
      .from(docs)
      .where(eq(docs.key, knowledgeKey.parse(key)))
      .for("update");
    if (!doc || doc.editVersion !== positive.parse(expected))
      throw new BusinessRuleError(
        "Tài liệu đã thay đổi. Hãy tải lại trang trước khi tiếp tục.",
      );
    if (doc.kind === "evaluation")
      throw new BusinessRuleError("Tình huống đánh giá chỉ dùng để đối chiếu.");
    const [latest] = await tx
      .select()
      .from(revisions)
      .where(eq(revisions.documentKey, key))
      .orderBy(desc(revisions.revision))
      .limit(1);
    if (!latest) throw new BusinessRuleError("Tài liệu chưa có phiên bản.");
    const { op } = change;
    let status = doc.status;
    let active = doc.activeRevision;
    let lastPublished = doc.lastPublishedRevision ?? doc.activeRevision;
    let affected: number | null = active;
    let copiedFrom: number | undefined;
    if (op === "edit") {
      if (status === "archived")
        throw new BusinessRuleError(
          "Hãy khôi phục tài liệu trước khi chỉnh sửa.",
        );
      affected = latest.revision + 1;
      await append(
        tx,
        vault,
        key,
        affected,
        fromEditor(change.input, readKnowledgePayload(vault, latest)),
      );
    } else if (op === "publish") {
      if (
        status === "archived" ||
        change.revision !== latest.revision ||
        active === latest.revision
      )
        throw new BusinessRuleError(
          "Phiên bản này không thể xuất bản. Hãy kiểm tra bản nháp hiện tại.",
        );
      active = lastPublished = affected = latest.revision;
      status = "published";
    } else if (op === "restore" || op === "enable") {
      if (op === "enable" && status !== "disabled")
        throw new BusinessRuleError("Tài liệu chưa được tắt.");
      copiedFrom =
        (op === "restore" ? change.revision : lastPublished) ?? undefined;
      const [old] = copiedFrom
        ? await tx
            .select()
            .from(revisions)
            .where(
              and(
                eq(revisions.documentKey, key),
                eq(revisions.revision, copiedFrom),
              ),
            )
        : [];
      if (!old)
        throw new BusinessRuleError("Không tìm thấy phiên bản để khôi phục.");
      active = lastPublished = affected = latest.revision + 1;
      await append(tx, vault, key, active, readKnowledgePayload(vault, old));
      status = "published";
    } else {
      if (op === "disable" && status !== "published")
        throw new BusinessRuleError("Chỉ có thể tắt tài liệu đang sử dụng.");
      if (op === "archive" && status === "archived")
        throw new BusinessRuleError("Tài liệu đã được lưu trữ.");
      active = null;
      status = op === "disable" ? "disabled" : "archived";
    }
    await tx
      .update(docs)
      .set({
        status,
        activeRevision: active,
        lastPublishedRevision: lastPublished,
        editVersion: doc.editVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(docs.key, key));
    await recordAudit(
      tx,
      { id: actor.id, source: "ui" },
      `knowledge.${op}`,
      key,
      { revision: affected, ...(copiedFrom ? { copiedFrom } : {}) },
    );
  });
}
