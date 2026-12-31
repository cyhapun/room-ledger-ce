import { redirect } from "next/navigation";
import { assistantAccess, fixedAssistantPrivacy } from "@/assistant/access";
import { listMentions } from "@/assistant/mentions";
import { getDatabase } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { runRehearsal } from "./actions";
import { Lab } from "./lab";

export default async function AssistantPage() {
  const access = await assistantAccess(await requireUser());
  if (access === "off") redirect("/");
  if (access === "owner-status")
    return (
      <section className="space-y-2">
        <h1 className="text-xl font-semibold">Trợ lý Room Ledger</h1>
        <p>Quyền riêng tư V1.5</p>
        <p>
          Trợ lý đang tắt. Quyền gửi dữ liệu cho Gemini đang chờ chủ trọ duyệt.
        </p>
      </section>
    );
  const result = await runRehearsal({ list: true });
  return result.threads ? (
    <Lab
      mentions={
        process.env.ASSISTANT_GEMINI === "1" &&
        process.env.ASSISTANT_LEDGER === "1"
          ? await listMentions(getDatabase())
          : []
      }
      initial={result.threads}
      fixedPrivacy={fixedAssistantPrivacy(access)}
      gemini={process.env.ASSISTANT_GEMINI === "1"}
      ledger={process.env.ASSISTANT_LEDGER === "1"}
    />
  ) : (
    <p role="alert">{result.error}</p>
  );
}
