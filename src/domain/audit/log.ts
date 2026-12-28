import type { Database } from "@/db/client";
import { auditLog, type auditSource } from "@/db/schema";

/** Who made a change, and through what. The id is null for scripts. */
export type Actor = {
  id: string | null;
  source: (typeof auditSource.enumValues)[number];
};

/**
 * Call inside the transaction that makes the change. Never pass national IDs
 * or phone numbers in `details`.
 */
export async function recordAudit(
  tx: Database,
  actor: Actor,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({
    actorId: actor.id,
    source: actor.source,
    action,
    entityId,
    details,
  });
}
