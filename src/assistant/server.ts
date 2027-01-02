import { drizzle } from "drizzle-orm/node-postgres";
import { headers } from "next/headers";
import { Pool } from "pg";
import { assistantAccess, fixedAssistantPrivacy } from "@/assistant/access";
import { privateContactReply } from "@/assistant/contact";
import {
  geminiBackupKey,
  geminiCredentialTransport,
} from "@/assistant/gemini-credentials";
import { chatRequest, converse, RehearsalError } from "@/assistant/history";
import { knowledgeReader } from "@/assistant/knowledge/retrieve";
import {
  agentTurn,
  GeminiError,
  InvalidGeminiResponse,
  Overloaded,
  type Progress,
  RateLimited,
} from "@/assistant/llm";
import { listMentions } from "@/assistant/mentions";
import type { Database } from "@/db/client";
import { getDatabase } from "@/db/client";
import * as schema from "@/db/schema";
import { BusinessRuleError } from "@/domain/errors";
import { requireUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { getVault } from "@/lib/vault";
import { guestUsage, reserveCall, reserveMessage, workspace } from "./guest";

// A guest can already hold a ledger connection while awaiting a tool response.
let counter: Database | undefined;
function quotaDatabase() {
  counter ??= drizzle(
    new Pool({
      connectionString: getEnv().DATABASE_URL,
      max: 2,
      connectionTimeoutMillis: 4000,
    }),
    { schema, casing: "snake_case" },
  );
  return counter;
}
let budget = { window: 0, count: 0 };
function consumeQuota() {
  const window = Math.floor(Date.now() / 60000);
  if (budget.window !== window) budget = { window, count: 0 };
  if (budget.count >= 14)
    throw new RateLimited(
      "Gemini đang đạt giới hạn thử nghiệm. Hãy thử lại sau một phút.",
    );
  budget.count++;
}

export async function runChat(input: unknown, progress?: Progress) {
  const actor = await requireUser();
  const access = await assistantAccess(actor);
  if (access !== "staging" && access !== "live" && access !== "guest")
    return { error: "Bạn không có quyền thử trợ lý." };
  let remaining: number | undefined;
  try {
    const enabled = process.env.ASSISTANT_GEMINI === "1";
    const ledger = process.env.ASSISTANT_LEDGER === "1";
    const database = getDatabase(),
      vault = getVault();
    const guest = access === "guest";
    const run = (db: Database) =>
      converse(
        db,
        vault,
        guest ? actor.sessionId : actor.id,
        input,
        enabled && ledger
          ? async (state, text, recent, first, references, privateTurn) => {
              const options =
                references.length || privateTurn ? await listMentions(db) : [];
              const targets = references.flatMap(({ id, kind, alias }) => {
                const matching = options.filter(
                  (item) => item.id === id && item.kind === kind,
                );
                const option = matching.length === 1 ? matching[0] : undefined;
                return option
                  ? [
                      {
                        alias,
                        kind,
                        entityId: id,
                        label: option.label,
                        room: option.room,
                        period: option.period,
                        invoiceId: kind === "invoice" ? id : undefined,
                        contractId: option.contractId,
                      },
                    ]
                  : [];
              });
              const contact = privateContactReply(text, targets);
              if (contact) return contact;
              const key =
                access === "live"
                  ? process.env.ASSISTANT_LIVE_GEMINI_API_KEY?.trim()
                  : process.env.GEMINI_API_KEY?.trim();
              if (!key) throw new GeminiError("Gemini chưa được cấu hình.");
              return agentTurn(
                db,
                key,
                state,
                text,
                recent,
                guest ? () => {} : consumeQuota,
                geminiCredentialTransport(
                  key,
                  geminiBackupKey(
                    access === "live" ? "live" : "staging",
                    key,
                    process.env,
                  ),
                  guest ? () => {} : consumeQuota,
                  guest
                    ? async (url, init) => {
                        if ((actor.guestUntil ?? 0) <= Date.now())
                          throw new RateLimited("Phiên đã hết hạn.");
                        await reserveCall(quotaDatabase());
                        return fetch(url, init);
                      }
                    : fetch,
                ),
                progress,
                first,
                targets,
                privateTurn && { ...privateTurn, options },
                process.env.ASSISTANT_KNOWLEDGE_DB === "1"
                  ? knowledgeReader(db, vault, guest ? "trial" : "staff")
                  : undefined,
              );
            }
          : undefined,
        ledger,
        fixedAssistantPrivacy(access),
        access === "live",
      );
    if (!guest) return { threads: await run(database) };
    const session = {
      sessionId: actor.sessionId,
      guestUntil: actor.guestUntil ?? 0,
    };
    const command = chatRequest.parse(input);
    if ("event" in command && "text" in command.event) {
      const ip = process.env.VERCEL
        ? ((await headers()).get("x-vercel-forwarded-for") ?? "")
        : "127.0.0.1";
      remaining = await reserveMessage(database, vault, session, ip);
    } else {
      const used = await guestUsage(database, vault, session);
      if (!used) {
        if ("list" in command) return { threads: [], remaining: 10 };
        throw new RehearsalError("Hãy bắt đầu bằng một tin nhắn.");
      }
      remaining = 10 - used;
    }
    return {
      threads: await workspace(database, vault, session, true, run),
      remaining,
    };
  } catch (error) {
    return {
      remaining,
      diagnostic:
        error instanceof InvalidGeminiResponse ? error.diagnostic : undefined,
      code:
        error instanceof Overloaded
          ? "overload"
          : error instanceof RateLimited
            ? "limit"
            : "failure",
      error:
        error instanceof RehearsalError ||
        error instanceof GeminiError ||
        error instanceof BusinessRuleError
          ? error.message
          : "Không thể xử lý yêu cầu. Hãy tải lại trang để kiểm tra.",
    };
  }
}
