import { redirect } from "next/navigation";
import { labAccess } from "@/assistant/access";
import { requireUser } from "@/lib/auth/session";
import { runRehearsal } from "./actions";
import { Lab } from "./lab";

export default async function AssistantPage() {
  if (!(await labAccess(await requireUser()))) redirect("/");
  const result = await runRehearsal({ list: true });
  return result.threads ? (
    <Lab
      initial={result.threads}
      gemini={process.env.ASSISTANT_GEMINI === "1"}
      ledger={process.env.ASSISTANT_LEDGER === "1"}
    />
  ) : (
    <p role="alert">{result.error}</p>
  );
}
