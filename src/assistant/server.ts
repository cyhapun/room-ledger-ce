import { assistantAccess, fixedAssistantPrivacy } from "@/assistant/access";
import { privateContactReply } from "@/assistant/contact";
import { geminiCredentialTransport } from "@/assistant/gemini-credentials";
import { converse, RehearsalError } from "@/assistant/history";
import {
  agentTurn,
  GeminiError,
  InvalidGeminiResponse,
  Overloaded,
  type Progress,
  RateLimited,
} from "@/assistant/llm";
import { listMentions } from "@/assistant/mentions";
import { getDatabase } from "@/db/client";
import { BusinessRuleError } from "@/domain/errors";
import { requireUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";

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
  if (access !== "staging" && access !== "live")
    return { error: "Bạn không có quyền thử trợ lý." };
  try {
    const enabled = process.env.ASSISTANT_GEMINI === "1";
    const ledger = process.env.ASSISTANT_LEDGER === "1";
    const threads = await converse(
      getDatabase(),
      getVault(),
      actor.id,
      input,
      enabled && ledger
        ? async (state, text, recent, first, references, privateTurn) => {
            const options = references.length
              ? await listMentions(getDatabase())
              : [];
            const targets = references.flatMap(({ id, kind, alias }) => {
              const option = options.find(
                (item) => item.id === id && item.kind === kind,
              );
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
              getDatabase(),
              key,
              state,
              text,
              recent,
              consumeQuota,
              geminiCredentialTransport(
                key,
                access === "staging"
                  ? process.env.GEMINI_API_KEY_BACKUP?.trim()
                  : undefined,
                consumeQuota,
              ),
              progress,
              first,
              targets,
              privateTurn,
            );
          }
        : undefined,
      ledger,
      fixedAssistantPrivacy(access),
      access === "live",
    );
    return {
      threads,
    };
  } catch (error) {
    return {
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
