import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { account, auditLog, session, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { actor } from "@/domain/billing/testing";
import { verifyPassword } from "@/lib/auth/password";
import {
  createAccount,
  hasAdministrator,
  listAccounts,
  lockAccount,
  setPassword,
  UsernameTakenError,
  updateAccount,
} from "./service";

let db: Database;
beforeEach(async () => {
  db = await createTestDatabase();
});

const input = {
  username: "Chủ Trọ",
  password: "a long password",
  role: "admin",
} as const;

describe("createAccount", () => {
  it("creates a user with a hashed credential", async () => {
    expect(await hasAdministrator(db)).toBe(false);
    await createAccount(db, actor, input);

    expect(await hasAdministrator(db)).toBe(true);
    const [created] = await db.select().from(user);
    expect(created).toMatchObject({ username: "chủ trọ", name: "Chủ Trọ" });
    const [credential] = await db.select().from(account);
    expect(credential.userId).toBe(created.id);
    expect(credential.password).not.toContain(input.password);
  });

  it("refuses a username that differs only by case and writes nothing", async () => {
    await createAccount(db, actor, input);
    await expect(
      createAccount(db, actor, { ...input, username: "chủ trọ" }),
    ).rejects.toThrow(UsernameTakenError);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(account)).toHaveLength(1);
  });

  it("refuses a short password", async () => {
    await expect(
      createAccount(db, actor, { ...input, password: "short" }),
    ).rejects.toThrow();
    expect(await db.select().from(user)).toHaveLength(0);
  });
});

describe("managing accounts", () => {
  const add = (username: string, role: "admin" | "manager" | "user") =>
    createAccount(db, actor, { username, role, password: "a long password" });
  const signIn = (userId: string) =>
    db.insert(session).values({
      id: userId,
      token: userId,
      userId,
      expiresAt: new Date(Date.now() + 1000),
    });

  it("lists accounts by name, without their passwords", async () => {
    await add("Bình", "manager");
    await add("An", "admin");
    const accounts = await listAccounts(db);
    expect(accounts).toMatchObject([
      { username: "An", role: "admin", locked: false },
      { username: "Bình", role: "manager", locked: false },
    ]);
    expect(JSON.stringify(accounts)).not.toMatch(/password|scrypt/);
  });

  it("keeps a lock and a new role safe from earlier account forms", async () => {
    const { id } = await add("Thử", "manager");
    const [before] = await listAccounts(db);
    await updateAccount(
      db,
      actor,
      id,
      { username: "Thử", role: "user" },
      before.version,
    );
    await expect(lockAccount(db, actor, id, before.version)).rejects.toThrow(
      "đã thay đổi",
    );
    const [changed] = await listAccounts(db);
    await lockAccount(db, actor, id, changed.version);
    await expect(
      updateAccount(
        db,
        actor,
        id,
        { username: "Thử", role: "manager" },
        changed.version,
      ),
    ).rejects.toThrow("đã thay đổi");
    await expect(
      setPassword(db, actor, id, input.password, changed.version),
    ).rejects.toThrow("đã thay đổi");
    expect(await listAccounts(db)).toMatchObject([
      { locked: true, role: "user" },
    ]);
  });

  it("changes the name and role", async () => {
    await add("chủ", "admin");
    const { id } = await add("Bình", "manager");
    await updateAccount(db, actor, id, { username: "Bình An", role: "user" });
    expect((await listAccounts(db))[0]).toMatchObject({
      username: "Bình An",
      role: "user",
    });
    const [changed] = await db.select().from(user).where(eq(user.id, id));
    expect(changed).toMatchObject({ username: "bình an", name: "Bình An" });

    await expect(
      updateAccount(db, actor, id, { username: "CHỦ", role: "user" }),
    ).rejects.toThrow(UsernameTakenError);
  });

  it("always leaves an administrator who can sign in", async () => {
    const { id } = await add("chủ", "admin");
    const second = await add("phụ", "admin");
    await lockAccount(db, actor, second.id);

    await expect(lockAccount(db, actor, id)).rejects.toThrow("quản trị");
    await expect(
      updateAccount(db, actor, id, { username: "chủ", role: "user" }),
    ).rejects.toThrow("quản trị");
    await updateAccount(db, actor, id, { username: "Ông chủ", role: "admin" });
  });

  it("signs out a locked account until it gets a new password", async () => {
    await add("chủ", "admin");
    const { id } = await add("Bình", "manager");
    await signIn(id);
    await lockAccount(db, actor, id);
    expect(await db.select().from(session)).toEqual([]);
    expect(await db.select().from(account)).toHaveLength(1);
    expect((await listAccounts(db))[0]).toMatchObject({ locked: true });

    await setPassword(db, actor, id, "another password");
    expect((await listAccounts(db))[0]).toMatchObject({ locked: false });
  });

  it("replaces a password and signs the account out", async () => {
    const { id } = await add("Bình", "manager");
    await signIn(id);
    await setPassword(db, actor, id, "another password");
    const [credential] = await db.select().from(account);
    const hash = credential.password ?? "";
    expect(await verifyPassword({ hash, password: "another password" })).toBe(
      true,
    );
    expect(await db.select().from(session)).toEqual([]);
    await expect(setPassword(db, actor, id, "short")).rejects.toThrow();
  });

  it("writes changes to imported accounts to the log, without passwords", async () => {
    const id = "677480002e1cfa82b035c26c";
    await db.insert(user).values({
      id,
      name: "cũ",
      email: `${id}@users.invalid`,
      username: "cũ",
      role: "manager",
    });
    await setPassword(db, actor, id, "another password");
    const log = await db.select().from(auditLog);
    expect(log).toMatchObject([
      { entityId: id, action: "account.password_set", details: {} },
    ]);
  });
});
