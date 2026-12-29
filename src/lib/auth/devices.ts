import { and, eq, ne } from "drizzle-orm";
import type { Database } from "@/db/client";
import { session, verification } from "@/db/schema";
import { recordAudit } from "@/domain/audit/log";

export async function endOtherSessions(
  db: Database,
  id: string,
  current: string,
) {
  await db.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.value, id));
    await tx
      .delete(session)
      .where(and(eq(session.userId, id), ne(session.id, current)));
    await recordAudit(
      tx,
      { id, source: "ui" },
      "account.sessions_revoked",
      id,
      {},
    );
  });
}
