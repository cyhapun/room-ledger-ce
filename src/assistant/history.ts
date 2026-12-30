import { and, desc, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { rehearsals as table, user } from "@/db/schema";
import { hasPermission } from "@/lib/auth/permissions";
import type { Vault } from "@/lib/vault";
import { guidanceFor } from "./guidance";
import { buttons } from "./labels";
import { eventSchema, type State, start, step } from "./workflow";

const version = { id: z.uuid(), revision: z.int().min(0).max(40) };
const request = z.union([
  z.strictObject({ list: z.literal(true) }),
  z.strictObject({ ...version, remove: z.literal(true) }),
  z.strictObject({ ...version, event: eventSchema }),
]);
export type Thread = {
  id: string;
  revision: number;
  state: State;
  guidance?: ReturnType<typeof guidanceFor>;
  turns: { sequence: number; question: string; answer: string }[];
};
type Row = typeof table.$inferSelect;
function read(vault: Vault, row: Row): Thread {
  const { owner, ...thread } = JSON.parse(vault.decrypt(row.envelope));
  if (
    thread.id !== row.id ||
    owner !== row.owner ||
    row.revision !== thread.revision
  )
    throw Error("Invalid history binding");
  return { ...thread, guidance: guidanceFor(thread.state) };
}
export class RehearsalError extends Error {}
function reject(): never {
  throw new RehearsalError(
    "Phiên đã thay đổi hoặc không còn hiệu lực. Hãy tải lại trang.",
  );
}
export async function converse(
  db: Database,
  vault: Vault,
  owner: string,
  input: unknown,
): Promise<Thread[]> {
  const command = request.parse(input);
  return db.transaction(async (tx) => {
    const [actor] = await tx
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, owner))
      .for("update");
    if (!actor || !hasPermission(actor.role, "records:write")) reject();
    await tx
      .delete(table)
      .where(lte(table.createdAt, sql`now()-interval '720 hours'`));
    const rows = await tx
      .select()
      .from(table)
      .where(eq(table.owner, owner))
      .orderBy(desc(table.createdAt));
    const all = rows.map((row) => read(vault, row));
    if ("list" in command) return all;
    const { id, revision } = command;
    const previous = all.find((t) => t.id === id);
    if ((previous?.revision ?? 0) !== revision) reject();
    const target = and(
      eq(table.owner, owner),
      eq(table.id, id),
      eq(table.revision, revision),
    );
    const others = all.filter((t) => t.id !== id);
    if ("remove" in command) {
      if (!previous) reject();
      await tx.delete(table).where(target);
      return others;
    }
    const { event } = command;
    const prior = previous?.state ?? start;
    if ("button" in event && !prior.actions.includes(event.button)) reject();
    if (previous && !prior.actions.length) reject();
    if (!previous && rows.length >= 20)
      throw new RehearsalError(
        "Đã có 20 cuộc trò chuyện. Hãy xóa một cuộc cũ để thử tiếp.",
      );
    const state = step(prior, event, Date.now());
    if (revision >= 39 && state.actions.length)
      throw new RehearsalError(
        "Cuộc trò chuyện đã dài. Hãy bắt đầu lượt thử mới.",
      );
    const question = "text" in event ? event.text : buttons[event.button];
    const thread = {
      id,
      revision: revision + 1,
      state,
      turns: [
        ...(previous?.turns ?? []),
        { sequence: revision + 1, question, answer: state.message },
      ],
    };
    const envelope = vault.encrypt(JSON.stringify({ ...thread, owner }));
    const values = { revision: thread.revision, envelope };
    if (previous) await tx.update(table).set(values).where(target);
    else await tx.insert(table).values({ ...values, id, owner });
    return [{ ...thread, guidance: guidanceFor(state) }, ...others];
  });
}
