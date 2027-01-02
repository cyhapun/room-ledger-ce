import { and, desc, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { rehearsals as table, user } from "@/db/schema";
import { hasPermission } from "@/lib/auth/permissions";
import { today } from "@/lib/dates";
import type { Vault } from "@/lib/vault";
import { guidanceFor } from "./guidance";
import { knowledgeIsCurrent } from "./knowledge/retrieve";
import { buttons } from "./labels";
import { confirmLedger, ledgerContext } from "./ledger";
import type { AgentContext, AgentResult, Exchange } from "./llm";
import {
  type PrivacyMode,
  privacyModeSchema,
  type Reference,
  referencesSchema,
  structuredInputSchema,
} from "./privacy";
import type { PrivateTurn } from "./privacy-v2";
import { ReferenceRegistry } from "./reference-registry";
import { eventSchema, type State, start, step } from "./workflow";

const version = { id: z.uuid(), revision: z.int().min(0).max(40) };
export const chatRequest = z.union([
  z.strictObject({ list: z.literal(true) }),
  z.strictObject({ ...version, remove: z.literal(true) }),
  z.strictObject({
    ...version,
    event: eventSchema,
    references: referencesSchema.optional(),
    privacy: privacyModeSchema.optional(),
    structured: structuredInputSchema.optional(),
  }),
]);
type ChatMode = { privacy?: PrivacyMode };
export function chatPrivacy(
  previous?: ChatMode,
  proposed?: PrivacyMode,
  fixed?: "v1.5",
) {
  if (fixed) {
    if (
      (previous && previous.privacy !== fixed) ||
      (proposed !== undefined && proposed !== fixed)
    )
      throw new RehearsalError("Hãy mở cuộc trò chuyện mới với chế độ V1.5.");
    return fixed;
  }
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
    contactTenantId?: string;
    references?: Reference[];
    sequence: number;
    question: string;
    answer: string;
  }[];
};
type StoredThread = Thread & {
  lastInvoiceLookup?: AgentContext["lastInvoiceLookup"];
  registry?: ReturnType<ReferenceRegistry["snapshotForNextRevision"]>;
  providerHistory?: Exchange[];
};
function publicThread({
  registry: _registry,
  lastInvoiceLookup: _lastInvoiceLookup,
  providerHistory: _history,
  ...thread
}: StoredThread): Thread {
  const { knowledge: _knowledge, ...state } = thread.state;
  const suspended = thread.suspended && { ...thread.suspended };
  if (suspended) delete suspended.knowledge;
  return { ...thread, state, suspended };
}
const retentionMs = 30 * 24 * 60 * 60 * 1000;
function registryFor(
  owner: string,
  id: string,
  revision: number,
  previous?: StoredThread,
) {
  return new ReferenceRegistry(
    {
      owner,
      threadId: id,
      revision,
      expiresAt:
        previous?.registry?.binding.expiresAt ?? Date.now() + retentionMs,
    },
    previous?.registry,
  );
}
type Row = typeof table.$inferSelect;
function read(vault: Vault, row: Row): StoredThread {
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
  return thread?.suspended && thread.state.list
    ? { ...previous, list: thread.state.list }
    : previous;
}
function isTypedConfirmation(text: string, state: State) {
  const message = text.trim().normalize("NFC");
  return (
    /^xác nhận(?: giúp (?:tôi|mình))?[.!]*$/iu.test(message) ||
    (state.actions.length > 0 && /^(?:ok(?:ay)?|đồng ý)[.!]*$/iu.test(message))
  );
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
    state: AgentContext,
    text: string,
    recent: Exchange[],
    first: boolean,
    references: Reference[],
    privateTurn?: PrivateTurn,
  ) => Promise<string | AgentResult>,
  ledger = false,
  fixedPrivacy?: "v1.5",
  live = false,
): Promise<Thread[]> {
  const command = chatRequest.parse(input);
  let registry: ReferenceRegistry | undefined;
  let modelText: string | AgentResult | undefined;
  if (interpret && "event" in command && "text" in command.event) {
    const [actor] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, owner));
    if (
      !actor ||
      !hasPermission(actor.role, "records:write") ||
      (live && actor.role !== "admin")
    )
      reject();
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
    if (!previous) {
      const [usage] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(table)
        .where(
          and(
            eq(table.owner, owner),
            sql`${table.createdAt} > now()-interval '720 hours'`,
          ),
        );
      if (usage.count >= 20)
        throw new RehearsalError(
          "Đã có 20 cuộc trò chuyện. Hãy xóa một cuộc cũ để thử tiếp.",
        );
    }
    const privacy = chatPrivacy(previous, command.privacy, fixedPrivacy);
    if (command.structured && privacy !== "v2") reject();
    if (privacy === "v2" || privacy === "v1.5")
      registry = registryFor(owner, command.id, command.revision, previous);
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
    const contextWindow = privacy === "v1.5" ? 10 : 4;
    // Expiry is decided by the workflow even if the provider is unavailable.
    if (
      !(
        ledger &&
        isTypedConfirmation(command.event.text, state) &&
        !command.structured &&
        !references.length
      ) &&
      (ledger || state.expires === undefined || state.expires > Date.now())
    )
      modelText = await interpret(
        {
          ...state,
          lastInvoiceLookup:
            previous?.lastInvoiceLookup ?? previous?.state.list?.filter,
        },
        command.event.text,
        registry
          ? (previous?.providerHistory ?? [])
          : (previous?.turns
              .filter((turn) => turn.agent)
              .slice(-4)
              .map(({ question, answer }) => ({ question, answer })) ?? []),
        !previous,
        [
          ...(previous?.turns
            .slice(-contextWindow)
            .flatMap((turn) => turn.references ?? []) ?? []),
          ...references,
        ],
        registry && {
          registry,
          structured: command.structured,
          hybrid: privacy === "v1.5",
        },
      );
  }
  return db.transaction(async (tx) => {
    const [actor] = await tx
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, owner))
      .for("update");
    if (
      !actor ||
      !hasPermission(actor.role, "records:write") ||
      (live && actor.role !== "admin")
    )
      reject();
    await tx
      .delete(table)
      .where(lte(table.createdAt, sql`now()-interval '720 hours'`));
    const rows = await tx
      .select()
      .from(table)
      .where(eq(table.owner, owner))
      .orderBy(desc(table.createdAt));
    const all = rows.map((row) => read(vault, row));
    if ("list" in command) return all.map(publicThread);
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
      return others.map(publicThread);
    }
    const { event } = command;
    const privacy = chatPrivacy(previous, command.privacy, fixedPrivacy);
    if (
      (privacy === "v2" || privacy === "v1.5") &&
      (!ledger || ("text" in event && !registry))
    )
      reject();
    if (command.structured && !registry) reject();
    if ((privacy === "v2" || privacy === "v1.5") && !registry)
      registry = registryFor(owner, id, revision, previous);
    const prior =
      "text" in event ? activeState(previous) : (previous?.state ?? start);
    if ("button" in event && !prior.actions.includes(event.button)) reject();
    const staleKnowledge =
      ledger &&
      "button" in event &&
      event.button === "confirm" &&
      !(await knowledgeIsCurrent(tx, prior.knowledge ?? []));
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
    if (staleKnowledge) {
      state = {
        ...start,
        status: "blocked",
        message:
          "Tài liệu nghiệp vụ đã thay đổi. Hãy yêu cầu lập bản nháp mới.",
      };
    } else if (
      ledger &&
      "text" in event &&
      isTypedConfirmation(event.text, prior) &&
      !command.structured &&
      !command.references?.length
    ) {
      state = prior.actions.includes("confirm")
        ? {
            ...prior,
            message:
              "Hãy kiểm tra bản nháp và bấm nút xác nhận bên dưới để lưu.",
          }
        : prior.actions.length
          ? {
              ...prior,
              message:
                "Bản nháp chưa sẵn sàng. Hãy hoàn tất bước đang hiển thị bên dưới.",
            }
          : {
              ...start,
              message:
                "Chưa có bản nháp sẵn sàng để xác nhận. Hãy yêu cầu lập hóa đơn hoặc ghi điện cho từng phòng.",
            };
    } else if (typeof modelText === "object" && "answer" in modelText) {
      state = {
        ...start,
        message: modelText.answer,
        list: modelText.list,
        lists: modelText.lists,
      };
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
        state = step(
          prior,
          resolved,
          now,
          () =>
            proposal?.expectedContractId &&
            proposal.expectedContractId !== context.contractId
              ? {
                  month: context.month,
                  problem: "Hợp đồng đã thay đổi. Hãy chọn lại hợp đồng.",
                }
              : context,
          true,
          proposal,
        );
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
    const result = typeof modelText === "object" ? modelText : undefined;
    // Preserve the sources of a still-pending action. Unrelated answers and
    // actions for a different room or period do not inherit old guidance.
    const sameDraft =
      state.room === prior.room &&
      state.period === prior.period &&
      state.mode === prior.mode;
    const stamps = new Map(
      (sameDraft ? (prior.knowledge ?? []) : []).map((stamp) => [
        stamp.key,
        stamp,
      ]),
    );
    if (proposal)
      for (const stamp of result?.knowledge ?? []) stamps.set(stamp.key, stamp);
    state = {
      ...state,
      knowledge:
        state.actions.length && state.mode && stamps.size
          ? [...stamps.values()]
          : undefined,
    };
    const question = result?.localContact
      ? "Xem giấy tờ và liên hệ"
      : "text" in event
        ? [
            event.text,
            command.structured?.period && `Kỳ ${command.structured.period}`,
            command.structured?.index &&
              `Chỉ số ${command.structured.index} kWh`,
          ]
            .filter(Boolean)
            .join(" · ")
        : ledger && event.button === "confirm"
          ? "Xác nhận ghi vào sổ"
          : buttons[event.button];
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
    const providerExchange = result?.providerExchange;
    const thread: StoredThread = {
      lastInvoiceLookup:
        state.list?.filter ??
        previous?.lastInvoiceLookup ??
        previous?.state.list?.filter,
      registry: registry?.snapshotForNextRevision(),
      providerHistory: registry
        ? [
            ...(previous?.providerHistory ?? []),
            ...(providerExchange ? [providerExchange] : []),
          ].slice(privacy === "v1.5" ? -10 : -4)
        : undefined,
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
          agent: !!interpret && ledger && !result?.localContact,
          contactTenantId: result?.contactTenantId,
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
    return [
      publicThread({ ...thread, guidance: guidanceFor(state) }),
      ...others.map(publicThread),
    ];
  });
}
