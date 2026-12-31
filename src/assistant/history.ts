import { and, desc, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { rehearsals as table, user } from "@/db/schema";
import { hasPermission } from "@/lib/auth/permissions";
import { today } from "@/lib/dates";
import type { Vault } from "@/lib/vault";
import { guidanceFor } from "./guidance";
import { buttons } from "./labels";
import { confirmLedger, ledgerContext } from "./ledger";
import type { AgentResult, Exchange } from "./llm";
import { type Reference, referencesSchema } from "./privacy";
import { eventSchema, type State, start, step } from "./workflow";

const version = { id: z.uuid(), revision: z.int().min(0).max(40) };
const request = z.union([
  z.strictObject({ list: z.literal(true) }),
  z.strictObject({ ...version, remove: z.literal(true) }),
  z.strictObject({
    ...version,
    event: eventSchema,
    references: referencesSchema.optional(),
    privacy: z.boolean().optional(),
  }),
]);
type ChatMode = { privacy?: boolean };
export function chatPrivacy(previous?: ChatMode, proposed?: boolean) {
  const mode = previous ? (previous.privacy ?? false) : (proposed ?? true);
  if (previous && proposed !== undefined && proposed !== mode)
    throw new RehearsalError(
      "Hãy mở cuộc trò chuyện mới để đổi chế độ quyền riêng tư.",
    );
  return mode;
}
export type Thread = ChatMode & {
  title?: string;
  suspended?: State;
  id: string;
  revision: number;
  state: State;
  guidance?: ReturnType<typeof guidanceFor>;
  turns: {
    agent?: boolean;
    activity?: string[];
    references?: Reference[];
    sequence: number;
    question: string;
    answer: string;
  }[];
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
function activeState(thread?: Thread): State {
  const previous = thread?.suspended ?? thread?.state;
  if (!previous) return start;
  if (previous.expires !== undefined && previous.expires <= Date.now())
    return start;
  return previous;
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
  interpret?: (
    state: State,
    text: string,
    recent: Exchange[],
    first: boolean,
    references: Reference[],
  ) => Promise<string | AgentResult>,
  ledger = false,
): Promise<Thread[]> {
  const command = request.parse(input);
  let modelText: string | AgentResult | undefined;
  if (interpret && "event" in command && "text" in command.event) {
    const [actor] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, owner));
    if (!actor || !hasPermission(actor.role, "records:write")) reject();
    const [row] = await db
      .select()
      .from(table)
      .where(
        and(
          eq(table.id, command.id),
          eq(table.owner, owner),
          sql`${table.createdAt} > now()-interval '720 hours'`,
        ),
      );
    const previous = row && read(vault, row);
    if (
      (previous?.revision ?? 0) !== command.revision ||
      (!ledger && previous && !previous.state.actions.length)
    )
      reject();
    const privacy = chatPrivacy(previous, command.privacy);
    const references = command.references ?? [];
    const expected = new Set(
      command.event.text.match(/@ref_\d{1,2}_\d{1,2}(?!\d)/g),
    );
    if (
      (!privacy && references.length > 0) ||
      new Set(references.map(({ alias }) => alias)).size !==
        references.length ||
      references.some(
        ({ alias }) =>
          !expected.has(alias) ||
          !alias.startsWith(`@ref_${command.revision}_`),
      )
    )
      reject();
    const state = activeState(previous);
    // Expiry is decided by the workflow even if the provider is unavailable.
    if (ledger || state.expires === undefined || state.expires > Date.now())
      modelText = await interpret(
        state,
        command.event.text,
        previous?.turns
          .filter((turn) => turn.agent)
          .slice(-4)
          .map(({ question, answer }) => ({ question, answer })) ?? [],
        !previous,
        [
          ...(previous?.turns
            .slice(-4)
            .flatMap((turn) => turn.references ?? []) ?? []),
          ...references,
        ],
      );
  }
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
    const privacy = chatPrivacy(previous, command.privacy);
    const prior =
      "text" in event ? activeState(previous) : (previous?.state ?? start);
    if ("button" in event && !prior.actions.includes(event.button)) reject();
    if (!ledger && previous && !prior.actions.length) reject();
    if (revision >= 40)
      throw new RehearsalError("Đã đạt 40 lượt. Hãy mở cuộc trò chuyện mới.");
    if (!previous && rows.length >= 20)
      throw new RehearsalError(
        "Đã có 20 cuộc trò chuyện. Hãy xóa một cuộc cũ để thử tiếp.",
      );
    const proposal =
      typeof modelText === "object" && !("answer" in modelText)
        ? modelText
        : undefined;
    const resolved =
      typeof modelText === "string" ? { text: modelText } : event;
    const now = Date.now();
    let state: State;
    if (typeof modelText === "object" && "answer" in modelText) {
      state = { ...start, message: modelText.answer, list: modelText.list };
    } else if (ledger) {
      const needed: { room?: number; period?: string } = {};
      // The workflow parses the proposal first. Read context only once it
      // actually reaches a single room and a possible billing period.
      state = step(
        prior,
        resolved,
        now,
        (room, period) => {
          needed.room = room;
          needed.period = period;
          return {
            month: {
              period: period ?? "",
              rent: 0,
              waterFee: 0,
              utilities: null,
            },
            vacant: true,
          };
        },
        true,
        proposal,
      );
      if (needed.room !== undefined) {
        const context = await ledgerContext(
          tx,
          needed.room,
          today(),
          needed.period,
        );
        state = step(prior, resolved, now, () => context, true, proposal);
      }
      if (
        "button" in event &&
        event.button === "confirm" &&
        state.status === "complete"
      ) {
        state = await confirmLedger(tx, owner, prior);
      }
    } else {
      state = step(prior, resolved, now);
    }
    if (revision >= 39 && state.actions.length)
      throw new RehearsalError(
        "Cuộc trò chuyện đã dài. Hãy bắt đầu lượt thử mới.",
      );
    const question =
      "text" in event
        ? event.text
        : ledger && event.button === "confirm"
          ? "Xác nhận ghi vào Staging"
          : buttons[event.button];
    const result = typeof modelText === "object" ? modelText : undefined;
    const suspended =
      result &&
      "answer" in result &&
      !result.discard &&
      prior.room &&
      prior.mode &&
      prior.expires &&
      prior.expires > now &&
      prior.actions.length
        ? prior
        : undefined;
    const thread = {
      privacy,
      suspended,
      title: previous?.title ?? result?.title,
      id,
      revision: revision + 1,
      state,
      turns: [
        ...(previous?.turns ?? []),
        {
          activity: result?.activity,
          references: command.references,
          agent: !!interpret && ledger,
          sequence: revision + 1,
          question,
          answer: state.message,
        },
      ],
    };
    const envelope = vault.encrypt(JSON.stringify({ ...thread, owner }));
    const values = { revision: thread.revision, envelope };
    if (previous) await tx.update(table).set(values).where(target);
    else await tx.insert(table).values({ ...values, id, owner });
    return [{ ...thread, guidance: guidanceFor(state) }, ...others];
  });
}
