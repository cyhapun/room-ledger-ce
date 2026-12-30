"use server";
import { labAccess } from "@/assistant/access";
import { converse, RehearsalError } from "@/assistant/history";
import { getDatabase } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";

export async function runRehearsal(input: unknown) {
  const actor = await requireUser();
  if (!(await labAccess(actor)))
    return { error: "Bạn không có quyền thử trợ lý." };
  try {
    return {
      threads: await converse(getDatabase(), getVault(), actor.id, input),
    };
  } catch (error) {
    return {
      error:
        error instanceof RehearsalError
          ? error.message
          : "Không thể xử lý yêu cầu. Hãy tải lại trang để kiểm tra.",
    };
  }
}
