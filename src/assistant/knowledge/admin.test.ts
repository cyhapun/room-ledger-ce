import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { auditLog, knowledgeRevisions, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createVault } from "@/lib/vault";
import {
  changeKnowledge,
  createKnowledge,
  getKnowledge,
  listKnowledge,
} from "./admin";
import { importKnowledge, readKnowledgePayload } from "./import";
import { knowledgeReader } from "./retrieve";

const admin = { id: "knowledge-admin", role: "admin" } as const;
const fields = (text: string) => ({
  title: "Tài liệu giả lập",
  summary: "Dùng cho kiểm thử",
  terms: "mẫu,  giả lập",
  text,
});

it("audits the full lifecycle while retaining exact imported originals", async () => {
  const db = await createTestDatabase();
  const vault = createVault(randomBytes(32).toString("base64"));
  const key = "demo-guide";
  const original = "Ví dụ giả lập.\n\n  Giữ nguyên xuống dòng.  \n";
  try {
    await db.insert(user).values({
      ...admin,
      name: admin.id,
      username: admin.id,
      email: "admin@example.invalid",
    });
    await importKnowledge(
      db,
      vault,
      {
        format: 1,
        documents: [
          {
            key,
            kind: "guide",
            references: [],
            original: {
              version: "original",
              text: original,
              source: "Fictional source",
            },
          },
        ],
      },
      { mode: "apply", expectedDatabase: "postgres" },
    );
    const reader = knowledgeReader(db, vault, "staff");
    expect(await reader.catalog("mẫu")).toEqual([]);
    await changeKnowledge(db, vault, admin, key, 1, {
      op: "publish",
      revision: 1,
    });
    await changeKnowledge(db, vault, admin, key, 2, {
      op: "edit",
      input: fields("Nội dung phiên bản hai."),
    });
    let data = await getKnowledge(db, vault, admin, key);
    expect(data?.document.activeRevision).toBe(1);
    expect(data?.versions[0].revision).toBe(2);
    expect(
      (
        await reader.read(
          { topic: key },
          { status: "idle", message: "", actions: [] },
        )
      ).data.rules[0],
    ).toContain("Ví dụ giả lập");
    await expect(
      changeKnowledge(db, vault, admin, key, 2, { op: "publish", revision: 2 }),
    ).rejects.toThrow("đã thay đổi");
    await changeKnowledge(db, vault, admin, key, 3, {
      op: "publish",
      revision: 2,
    });
    await changeKnowledge(db, vault, admin, key, 4, {
      op: "edit",
      input: fields("Nội dung riêng trong bản nháp."),
    });
    await changeKnowledge(db, vault, admin, key, 5, { op: "disable" });
    expect(await reader.catalog("mẫu")).toEqual([]);
    await changeKnowledge(db, vault, admin, key, 6, { op: "enable" });
    const entries = await listKnowledge(db, vault, admin);
    expect(entries[0]).toMatchObject({
      key,
      activeRevision: 4,
      status: "published",
    });
    expect(
      (
        await reader.read(
          { topic: key },
          { status: "idle", message: "", actions: [] },
        )
      ).data.rules,
    ).toEqual(["demo-guide: Nội dung phiên bản hai."]);
    await changeKnowledge(db, vault, admin, key, 7, {
      op: "restore",
      revision: 1,
    });
    await changeKnowledge(db, vault, admin, key, 8, { op: "archive" });
    expect(await reader.catalog("mẫu")).toEqual([]);
    await changeKnowledge(db, vault, admin, key, 9, {
      op: "restore",
      revision: 2,
    });
    data = await getKnowledge(db, vault, admin, key);
    expect(data?.document.activeRevision).toBe(6);
    expect(
      data?.versions.find(({ revision }) => revision === 1)?.payload.text,
    ).toBe(original);
    expect(
      data?.versions.find(({ revision }) => revision === 3)?.payload.text,
    ).toBe("Nội dung riêng trong bản nháp.");
    for (const row of await db.select().from(knowledgeRevisions)) {
      const text = readKnowledgePayload(vault, row).text;
      expect(row.envelope).not.toContain(text);
    }
    const audited = await db.select().from(auditLog);
    expect(audited).toHaveLength(9);
    expect(
      audited.every(
        (event) => event.actorId === admin.id && event.entityId === key,
      ),
    ).toBe(true);
    expect(JSON.stringify(audited)).not.toMatch(/Ví dụ giả lập|Nội dung riêng/);
  } finally {
    await db.$client.close();
  }
});

it("blocks role bypasses, duplicate IDs, cross-document revisions and editing evaluation cases", async () => {
  const db = await createTestDatabase();
  const vault = createVault(randomBytes(32).toString("base64"));
  try {
    await db.insert(user).values([
      {
        ...admin,
        name: admin.id,
        username: admin.id,
        email: "admin@example.invalid",
      },
      {
        id: "manager",
        role: "manager",
        name: "Manager",
        username: "manager",
        email: "manager@example.invalid",
      },
    ]);
    await createKnowledge(
      db,
      vault,
      admin,
      "sample",
      fields("Một ví dụ hư cấu."),
    );
    await expect(
      createKnowledge(db, vault, admin, "sample", fields("Trùng mã.")),
    ).rejects.toThrow("đã được sử dụng");
    for (const stranger of [
      { ...admin, role: "user" as const },
      { ...admin, guest: true },
      { id: "manager", role: "admin" as const },
    ]) {
      await expect(listKnowledge(db, vault, stranger)).rejects.toThrow(
        "Missing permission",
      );
      await expect(getKnowledge(db, vault, stranger, "sample")).rejects.toThrow(
        "Missing permission",
      );
      await expect(
        changeKnowledge(db, vault, stranger, "sample", 1, {
          op: "publish",
          revision: 1,
        }),
      ).rejects.toThrow("Missing permission");
    }
    await importKnowledge(
      db,
      vault,
      {
        format: 1,
        documents: [
          {
            key: "sample-evaluation",
            kind: "evaluation",
            references: [],
            original: {
              version: "original",
              text: "Ca kiểm thử giả.",
              source: "Fictional source",
            },
            proposed: {
              version: "new",
              text: "Ca kiểm thử giả sửa.",
              source: "Fictional source",
            },
          },
        ],
      },
      { mode: "apply", expectedDatabase: "postgres" },
    );
    await expect(
      changeKnowledge(db, vault, admin, "sample", 1, {
        op: "restore",
        revision: 2,
      }),
    ).rejects.toThrow("Không tìm thấy phiên bản");
    for (const op of ["publish", "restore"] as const)
      await expect(
        changeKnowledge(db, vault, admin, "sample-evaluation", 1, {
          op,
          revision: 1,
        }),
      ).rejects.toThrow("chỉ dùng để đối chiếu");
    await db.update(user).set({ role: "manager" }).where(eq(user.id, admin.id));
    await expect(
      createKnowledge(
        db,
        vault,
        admin,
        "stale-admin",
        fields("Tài liệu giả lập."),
      ),
    ).rejects.toThrow("Missing permission");
  } finally {
    await db.$client.close();
  }
});
