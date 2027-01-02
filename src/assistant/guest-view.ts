import { type Database, getDatabase } from "@/db/client";
import type { CurrentUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";
import { assistantAccess } from "./access";
import { workspace } from "./guest";

// Only for existing read-only loaders. Form actions keep their original permissions.
export async function ledgerView<T>(
  actor: CurrentUser,
  read: (db: Database) => Promise<T>,
) {
  const db = getDatabase();
  if (!actor.guest || (await assistantAccess(actor)) !== "guest")
    return read(db);
  return workspace(
    db,
    getVault(),
    { sessionId: actor.sessionId, guestUntil: actor.guestUntil ?? 0 },
    false,
    read,
  );
}
