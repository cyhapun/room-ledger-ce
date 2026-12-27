import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { account, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createAccount, hasAdministrator, UsernameTakenError } from "./service";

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
    await createAccount(db, input);

    expect(await hasAdministrator(db)).toBe(true);
    const [created] = await db.select().from(user);
    expect(created).toMatchObject({ username: "chủ trọ", name: "Chủ Trọ" });
    const [credential] = await db.select().from(account);
    expect(credential.userId).toBe(created.id);
    expect(credential.password).not.toContain(input.password);
  });

  it("refuses a username that differs only by case and writes nothing", async () => {
    await createAccount(db, input);
    await expect(
      createAccount(db, { ...input, username: "chủ trọ" }),
    ).rejects.toThrow(UsernameTakenError);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(account)).toHaveLength(1);
  });

  it("refuses a short password", async () => {
    await expect(
      createAccount(db, { ...input, password: "short" }),
    ).rejects.toThrow();
    expect(await db.select().from(user)).toHaveLength(0);
  });
});
