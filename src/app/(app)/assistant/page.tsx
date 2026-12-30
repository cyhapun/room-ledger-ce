import { MessagesSquare } from "lucide-react";
import { redirect } from "next/navigation";
import { labAccess } from "@/assistant/access";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { runRehearsal } from "./actions";
import { Lab } from "./lab";

export default async function AssistantPage() {
  if (!(await labAccess(await requireUser()))) redirect("/");
  const result = await runRehearsal({ list: true });
  return (
    <>
      <PageHeader
        title="Trợ lý thử nghiệm"
        icon={MessagesSquare}
        description="Mô phỏng tháng 01/2027 · Không thay đổi sổ trọ, không gửi tin nhắn ra ngoài."
      />
      {result.threads ? (
        <Lab initial={result.threads} />
      ) : (
        <p role="alert">{result.error}</p>
      )}
    </>
  );
}
