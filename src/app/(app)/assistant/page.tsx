import { redirect } from "next/navigation";
import { assistantAccess, fixedAssistantPrivacy } from "@/assistant/access";
import { ledgerView } from "@/assistant/guest-view";
import { listMentions } from "@/assistant/mentions";

import { requireUser } from "@/lib/auth/session";
import { runRehearsal } from "./actions";
import { Lab } from "./lab";

export default async function AssistantPage() {
  const user = await requireUser();
  const access = await assistantAccess(user);
  if (access === "off") redirect("/");
  if (access === "owner-status")
    return (
      <section className="space-y-2">
        <h1 className="text-xl font-semibold">Trợ lý Room Ledger</h1>
        <p>Quyền riêng tư V1.5</p>
        <p>Trợ lý đang chờ cấu hình Gemini cho dữ liệu thật.</p>
      </section>
    );
  const result = await runRehearsal({ list: true });
  return result.threads ? (
    <Lab
      mentions={
        process.env.ASSISTANT_GEMINI === "1" &&
        process.env.ASSISTANT_LEDGER === "1"
          ? await ledgerView(user, listMentions)
          : []
      }
      initial={result.threads}
      live={access === "live"}
      guestRemaining={access === "guest" ? result.remaining : undefined}
      fixedPrivacy={fixedAssistantPrivacy(access)}
      gemini={process.env.ASSISTANT_GEMINI === "1"}
      ledger={process.env.ASSISTANT_LEDGER === "1"}
    />
  ) : (
    <p role="alert">{result.error}</p>
  );
}
