"use server";

import { redirect } from "next/navigation";
import { getDatabase } from "@/db/client";
import { resolveLegacyIssues } from "@/domain/legacy-review/service";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm } from "@/lib/forms";

export async function checkIssues(
  ids: string[],
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await resolveLegacyIssues(
      getDatabase(),
      { id: user.id, source: "ui" },
      ids,
    );
    redirect("/review");
  });
}
