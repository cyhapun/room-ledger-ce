"use server";

import { changeKnowledge, createKnowledge } from "@/assistant/knowledge/admin";
import { getDatabase } from "@/db/client";
import { requirePermission } from "@/lib/auth/session";
import { type FormState, submitForm } from "@/lib/forms";
import { finish } from "@/lib/notice";
import { getVault } from "@/lib/vault";

function fields(data: FormData) {
  return {
    title: data.get("title"),
    summary: data.get("summary"),
    terms: data.get("terms"),
    text: data.get("text"),
  };
}

export async function addDocument(
  _state: FormState,
  data: FormData,
): Promise<FormState> {
  const actor = await requirePermission("accounts:manage");
  return submitForm(data, async () => {
    const key = String(data.get("key") ?? "").trim();
    await createKnowledge(getDatabase(), getVault(), actor, key, fields(data));
    return finish(`/knowledge/${key}`, "Đã tạo bản nháp");
  });
}

export async function editDocument(
  key: string,
  version: number,
  _state: FormState,
  data: FormData,
): Promise<FormState> {
  const actor = await requirePermission("accounts:manage");
  return submitForm(data, async () => {
    await changeKnowledge(getDatabase(), getVault(), actor, key, version, {
      op: "edit",
      input: fields(data),
    });
    return finish(`/knowledge/${key}`, "Đã lưu bản nháp mới");
  });
}

export async function transitionDocument(
  key: string,
  version: number,
  op: "publish" | "disable" | "enable" | "restore" | "archive",
  revision: number,
  _state: FormState,
  data: FormData,
): Promise<FormState> {
  const actor = await requirePermission("accounts:manage");
  return submitForm(data, async () => {
    await changeKnowledge(
      getDatabase(),
      getVault(),
      actor,
      key,
      version,
      op === "publish" || op === "restore" ? { op, revision } : { op },
    );
    return finish(
      `/knowledge/${key}`,
      {
        publish: "Đã xuất bản",
        disable: "Đã tắt tài liệu",
        enable: "Đã bật lại tài liệu",
        restore: "Đã khôi phục và xuất bản",
        archive: "Đã lưu trữ tài liệu",
      }[op],
    );
  });
}
