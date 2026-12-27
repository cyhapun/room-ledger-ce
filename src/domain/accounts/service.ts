import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { account, user, userRole } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";

export const newAccountSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(10).max(128),
  role: z.enum(userRole.enumValues),
});

export class UsernameTakenError extends Error {
  constructor(username: string) {
    super(`Username "${username}" is already in use`);
    this.name = "UsernameTakenError";
  }
}

export async function createAccount(
  db: Database,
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
        name: username,
        email: `${id}@users.invalid`,
        username: username.toLowerCase(),
        displayUsername: username,
        role,
      })
      .onConflictDoNothing({ target: user.username })
      .returning({ id: user.id });
    if (!created) {
      throw new UsernameTakenError(username);
    }
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: passwordHash,
    });
  });
  return { id };
}

export async function hasAdministrator(db: Database): Promise<boolean> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, "admin"))
    .limit(1);
  return rows.length > 0;
}
