import { redirect } from "next/navigation";
import { labAccess } from "@/assistant/access";
import { requireUser } from "@/lib/auth/session";
import { runRehearsal } from "./actions";
import { Lab } from "./lab";

export default async function AssistantPage() {
  if (!(await labAccess(await requireUser()))) redirect("/");
  const result = await runRehearsal({ list: true });
  return result.threads ? (
    <Lab initial={result.threads} />
  ) : (
    <p role="alert">{result.error}</p>
  );
}
