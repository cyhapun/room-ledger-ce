import { DoorOpen } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { ConfirmButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { findRoom } from "@/domain/rooms/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { archiveRoom, saveRoom } from "../../actions";
import { RoomForm } from "../../room-form";

export default async function EditRoomPage({
  params,
}: PageProps<"/rooms/[id]/edit">) {
  if (!canWrite(await requireUser())) {
    redirect("/rooms");
  }
  const room = await findRoom(getDatabase(), (await params).id);
  if (!room) {
    notFound();
  }
  const archived = room.archivedAt !== null;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={DoorOpen}
        back={{ href: `/rooms/${room.id}`, label: `Phòng ${room.number}` }}
        title={`Sửa phòng ${room.number}`}
      />
      <Card>
        <CardContent>
          <RoomForm
            key={room.version}
            action={saveRoom.bind(null, { id: room.id, version: room.version })}
            cancelHref={`/rooms/${room.id}`}
            room={{ number: room.number, listPrice: room.listPrice }}
          />
        </CardContent>
      </Card>
      <ConfirmButton
        action={archiveRoom.bind(null, room.id, room.version, !archived)}
        label={archived ? "Dùng lại phòng này" : "Ngừng dùng phòng này"}
        question={
          archived
            ? `Đưa phòng ${room.number} trở lại danh sách?`
            : `Ngừng dùng phòng ${room.number}? Hợp đồng và hóa đơn cũ vẫn được giữ.`
        }
        confirmLabel={archived ? "Dùng lại" : "Ngừng dùng"}
      />
    </div>
  );
}
