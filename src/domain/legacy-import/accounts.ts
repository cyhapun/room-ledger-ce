import { randomUUID } from "node:crypto";
import { type account, type user, userRole } from "@/db/schema";
import { isLegacyHash, verifyPassword } from "@/lib/auth/password";
import type { Issue } from "./issues";
import { createdAt, type LegacyDocument, toText } from "./values";

/** Every new installation of the legacy app created `admin` with it. */
const DEFAULT_PASSWORD = "password";

export async function convertAccounts(
  documents: LegacyDocument[],
  existingUsernames: string[],
) {
  const users: (typeof user.$inferInsert)[] = [];
  const credentials: (typeof account.$inferInsert)[] = [];
  const issues: Issue[] = [];
  const taken = new Set(existingUsernames);

  for (const document of documents) {
    const id = toText(document._id);
    const displayUsername = toText(document.username);
    const username = displayUsername.toLowerCase();
    const report = (code: Issue["code"]) =>
      issues.push({
        code,
        collection: "accounts",
        legacyId: id,
        detail: displayUsername,
      });

    if (!username || taken.has(username)) {
      report("duplicate_account");
      continue;
    }
    taken.add(username);
    const role = userRole.enumValues.find((value) => value === document.role);
    if (!role) {
      report("unknown_role");
    }
    users.push({
      id,
      name: displayUsername,
      email: `${id}@users.invalid`,
      username,
      displayUsername,
      role: role ?? "user",
      createdAt: createdAt(document),
    });

    const hash = toText(document.password);
    if (!isLegacyHash(hash)) {
      report("unusable_password");
    } else if (await verifyPassword({ hash, password: DEFAULT_PASSWORD })) {
      report("default_password");
    } else {
      credentials.push({
        id: randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: hash,
      });
    }
  }
  return { users, credentials, issues };
}
