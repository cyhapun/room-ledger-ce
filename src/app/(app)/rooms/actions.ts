"use server";

import { z } from "zod";
import { getDatabase } from "@/db/client";
import {
  createRoom,
  setRoomArchived,
  updateRoom,
} from "@/domain/rooms/service";
import { requirePermission } from "@/lib/auth/session";
import {
  type FormState,
  requiredText,
  submitForm,
  wholeNumber,
} from "@/lib/forms";
import { finish } from "@/lib/notice";

const roomForm = z.object({
  number: requiredText(50),
  listPrice: wholeNumber(),
});

export async function saveRoom(
  target: { id: string; version: string } | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    const actor = { id: user.id, source: "ui" as const };
    const values = roomForm.parse(Object.fromEntries(formData));
    if (target) {
      const { id, version } = target;
      await updateRoom(getDatabase(), actor, id, values, version);
      return finish(`/rooms/${id}`, "Đã lưu phòng");
    }
    const added = await createRoom(getDatabase(), actor, values);
    return finish(`/rooms/${added.id}`, "Đã thêm phòng");
  });
}

export async function archiveRoom(
  id: string,
  version: string,
  archived: boolean,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return submitForm(formData, async () => {
    const user = await requirePermission("records:write");
    await setRoomArchived(
      getDatabase(),
      { id: user.id, source: "ui" },
      id,
      archived,
      version,
    );
    return finish(
      archived ? "/rooms" : `/rooms/${id}`,
      archived ? "Đã ngừng dùng phòng" : "Phòng đã được dùng lại",
    );
  });
}
