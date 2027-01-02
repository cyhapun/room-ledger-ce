import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createVault } from "@/lib/vault";
import { importKnowledge, readKnowledgePayload } from "./import";

const fixtures = {
  format: 1,
  documents: Array.from({ length: 49 }, (_, index) => ({
    key: `sample-${index.toString().padStart(2, "0")}`,
    kind: index < 8 ? "guide" : index < 19 ? "rule" : "evaluation",
    references: index ? ["sample-00"] : [],
    original: {
      version: "original",
      text: `Ví dụ hư cấu ${index}\n\nGiữ dấu, cách dòng và ký tự ! \n`,
      source: "Fictional test fixture",
    },
    ...(index < 3
      ? {
          proposed: {
            version: "reviewed",
            text: `Ví dụ chỉnh sửa ${index}.`,
            source: "Fictional review",
          },
        }
      : {}),
  })),
};
const pretendDatabase = { expectedDatabase: "postgres" };
const apply = { ...pretendDatabase, mode: "apply" } as const;

it("imports 49 fictional originals as drafts, replays safely and restores an isolated backup", async () => {
  const source = await createTestDatabase();
  const vault = createVault(randomBytes(32).toString("base64"));
  try {
    const expected = { documents: 49, revisions: 52, unchanged: 0 };
    expect(
      await importKnowledge(source, vault, fixtures, {
        ...pretendDatabase,
        mode: "dry-run",
      }),
    ).toEqual(expected);
    expect(await source.select().from(schema.knowledgeDocuments)).toEqual([]);
    expect(await importKnowledge(source, vault, fixtures, apply)).toEqual(
      expected,
    );
    expect(await importKnowledge(source, vault, fixtures, apply)).toEqual({
      documents: 0,
      revisions: 0,
      unchanged: 52,
    });
    await source
      .update(schema.knowledgeDocuments)
      .set({
        status: "published",
        activeRevision: 2,
      })
      .where(eq(schema.knowledgeDocuments.key, "sample-00"));

    const snapshot = await source.$client.dumpDataDir("gzip", true);
    const backupVault = createVault(randomBytes(32).toString("base64"));
    const encryptedBackup = backupVault.encryptBytes(
      new Uint8Array(await snapshot.arrayBuffer()),
    );
    const restoredArchive = new Blob([
      Uint8Array.from(backupVault.decryptBytes(encryptedBackup)),
    ]);
    const restored = drizzle(
      new PGlite({
        loadDataDir: restoredArchive,
        extensions: { btree_gist },
      }),
      { schema, casing: "snake_case" },
    );
    try {
      const revisions = await restored.select().from(schema.knowledgeRevisions);
      const docs = await restored.select().from(schema.knowledgeDocuments);
      expect(docs).toHaveLength(49);
      expect(docs.find((d) => d.key === "sample-00")?.activeRevision).toBe(2);
      expect(revisions).toHaveLength(52);
      for (const item of fixtures.documents) {
        const original = revisions.find(
          (row) => row.documentKey === item.key && row.revision === 1,
        );
        expect(original).toBeDefined();
        if (!original) throw new Error("Missing restored original");
        expect(original.envelope).not.toContain(item.original.text);
        expect(readKnowledgePayload(vault, original).text).toBe(
          item.original.text,
        );
      }
      expect(() =>
        readKnowledgePayload(
          createVault(randomBytes(32).toString("base64")),
          revisions[0],
        ),
      ).toThrow();
      expect(await restored.select().from(schema.invoices)).toEqual([]);
      await expect(
        restored
          .update(schema.knowledgeDocuments)
          .set({
            status: "published",
            activeRevision: 1,
          })
          .where(eq(schema.knowledgeDocuments.key, "sample-19")),
      ).rejects.toThrow();
      await expect(
        restored
          .update(schema.knowledgeDocuments)
          .set({
            status: "published",
            activeRevision: 3,
          })
          .where(eq(schema.knowledgeDocuments.key, "sample-00")),
      ).rejects.toThrow();
    } finally {
      await restored.$client.close();
    }
  } finally {
    await source.$client.close();
  }
});

it("rejects invalid targets and references, rolls back conflicts, and preserves local revisions", async () => {
  const db = await createTestDatabase();
  const vault = createVault(randomBytes(32).toString("base64"));
  try {
    await expect(
      importKnowledge(db, vault, fixtures, {
        ...apply,
        expectedDatabase: "wrong",
      }),
    ).rejects.toThrow("Unexpected knowledge database");
    const original = fixtures.documents[0];
    await expect(
      importKnowledge(
        db,
        vault,
        {
          ...fixtures,
          documents: [original, original],
        },
        apply,
      ),
    ).rejects.toThrow("Duplicate knowledge key");
    await expect(
      importKnowledge(
        db,
        vault,
        {
          ...fixtures,
          documents: [{ ...original, references: ["unknown"] }],
        },
        apply,
      ),
    ).rejects.toThrow("Unknown reference");
    const separate = { ...original, key: "sample-z" };
    await importKnowledge(
      db,
      vault,
      { ...fixtures, documents: [separate] },
      apply,
    );
    await expect(
      importKnowledge(
        db,
        vault,
        {
          ...fixtures,
          documents: [
            original,
            {
              ...separate,
              original: { ...separate.original, text: "Changed!" },
            },
          ],
        },
        apply,
      ),
    ).rejects.toThrow("Knowledge revision conflict");
    expect(await db.select().from(schema.knowledgeDocuments)).toHaveLength(1);
    await db.update(schema.knowledgeDocuments).set({ editVersion: 2 });
    await expect(
      importKnowledge(
        db,
        vault,
        {
          ...fixtures,
          documents: [
            {
              ...separate,
              proposed: {
                version: "later",
                text: "New review",
                source: "Fictional",
              },
            },
          ],
        },
        apply,
      ),
    ).rejects.toThrow("Local knowledge edits");
    expect(await db.select().from(schema.knowledgeRevisions)).toHaveLength(2);
  } finally {
    await db.$client.close();
  }
});
