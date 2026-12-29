import { randomUUID } from "node:crypto";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { account, session, user, userRole, verification } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { checkVersion } from "@/domain/edit-version";
import { BusinessRuleError } from "@/domain/errors";
import { hashPassword } from "@/lib/auth/password";

export const PASSWORD_MIN = 15;
const passwordSchema = z.string().min(PASSWORD_MIN).max(128);

export const accountSchema = z.object({
  username: z.string().trim().min(1).max(100),
  role: z.enum(userRole.enumValues),
});
export const newAccountSchema = accountSchema.extend({
  password: passwordSchema,
});

export class UsernameTakenError extends BusinessRuleError {
  constructor(username: string) {
    super(`Đã có tài khoản "${username}"`);
    this.name = "UsernameTakenError";
  }
}

const hasPassword = and(
  eq(account.providerId, "credential"),
  isNotNull(account.password),
);
const byName = new Intl.Collator("vi", { numeric: true });

// Locking and resetting passwords replace the credential independently of the user.
const accountVersion = sql<string>`${user}.xmin::text || ':' || coalesce(${account}.xmin::text, '')`;

export async function listAccounts(db: Database) {
  const rows = await db
    .select({
      id: user.id,
      username: user.name,
      role: user.role,
      createdAt: user.createdAt,
      credentialId: account.id,
      version: accountVersion,
    })
    .from(user)
    .leftJoin(account, and(eq(account.userId, user.id), hasPassword));
  return rows
    .map(({ credentialId, ...row }) => ({
      ...row,
      /** Has no password, so nobody can sign in with it. */
      locked: credentialId === null,
    }))
    .sort((a, b) => byName.compare(a.username, b.username));
}

export async function createAccount(
  db: Database,
  actor: Actor,
  input: z.input<typeof newAccountSchema>,
): Promise<{ id: string }> {
  const { username, password, role } = newAccountSchema.parse(input);
  const id = randomUUID();
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(user)
      .values({
        id,
        email: `${id}@users.invalid`,
        ...nameFields(username),
        role,
      })
      .onConflictDoNothing({ target: user.username })
      .returning({ id: user.id });
    if (!created) {
      throw new UsernameTakenError(username);
    }
    await tx.insert(account).values(credentialOf(id, passwordHash));
    await recordAudit(tx, actor, "account.created", id, { username, role });
  });
  return { id };
}

export async function updateAccount(
  db: Database,
  actor: Actor,
  id: string,
  input: z.input<typeof accountSchema>,
  expectedVersion?: string,
): Promise<void> {
  const { username, role } = accountSchema.parse(input);
  await db.transaction(async (tx) => {
    const before = await lockUser(tx, id, expectedVersion);
    const fields = nameFields(username);
    const [other] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.username, fields.username));
    if (other && other.id !== id) {
      throw new UsernameTakenError(username);
    }
    if (role !== "admin") {
      await assertOtherAdministrator(tx, id);
    }
    await tx
      .update(user)
      .set({ ...fields, role })
      .where(eq(user.id, id));
    await recordAudit(tx, actor, "account.updated", id, {
      before: { username: before.name, role: before.role },
      after: { username, role },
    });
  });
}

/** Also unlocks the account. It has to sign in again everywhere. */
export async function setPassword(
  db: Database,
  actor: Actor,
  id: string,
  password: string,
  expectedVersion?: string,
): Promise<void> {
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  await db.transaction(async (tx) => {
    await lockUser(tx, id, expectedVersion);
    await signOut(tx, id);
    await tx.insert(account).values(credentialOf(id, passwordHash));
    await recordAudit(tx, actor, "account.password_set", id, {});
  });
}

/**
 * Takes away the password. The account itself stays, because the log of
 * changes refers to it.
 */
export async function lockAccount(
  db: Database,
  actor: Actor,
  id: string,
  expectedVersion?: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUser(tx, id, expectedVersion);
    await assertOtherAdministrator(tx, id);
    await signOut(tx, id);
    await recordAudit(tx, actor, "account.locked", id, {});
  });
}

export async function hasAdministrator(db: Database): Promise<boolean> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, "admin"))
    .limit(1);
  return rows.length > 0;
}

function nameFields(username: string) {
  return {
    name: username,
    username: username.toLowerCase(),
    displayUsername: username,
  };
}

function credentialOf(userId: string, password: string) {
  return {
    id: randomUUID(),
    accountId: userId,
    providerId: "credential",
    userId,
    password,
  };
}

/** Ends every session and removes the password. */
async function signOut(tx: Database, userId: string) {
  await tx.delete(verification).where(eq(verification.value, userId));
  await tx.delete(session).where(eq(session.userId, userId));
  await tx
    .delete(account)
    .where(
      and(eq(account.userId, userId), eq(account.providerId, "credential")),
    );
}

/** Locks every administrator too, so that two changes cannot remove both. */
async function lockUser(tx: Database, id: string, expectedVersion?: string) {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, "admin"))
    .orderBy(user.id)
    .for("update");
  const [found] = await tx
    .select()
    .from(user)
    .where(eq(user.id, id))
    .for("update");
  if (!found) {
    throw new BusinessRuleError("Không tìm thấy tài khoản");
  }
  if (expectedVersion !== undefined) {
    const [row] = await tx
      .select({ version: accountVersion })
      .from(user)
      .leftJoin(account, and(eq(account.userId, user.id), hasPassword))
      .where(eq(user.id, id));
    checkVersion(row.version, expectedVersion);
  }
  return found;
}

/** Without one, nobody could manage accounts any more. */
async function assertOtherAdministrator(tx: Database, id: string) {
  const administrators = await tx
    .select({ id: user.id })
    .from(user)
    .innerJoin(account, and(eq(account.userId, user.id), hasPassword))
    .where(eq(user.role, "admin"));
  if (administrators.length === 1 && administrators[0].id === id) {
    throw new BusinessRuleError(
      "Đây là tài khoản quản trị duy nhất đăng nhập được. Cần có một tài khoản quản trị khác trước",
    );
  }
}
