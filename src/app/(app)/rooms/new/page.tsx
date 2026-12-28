import { DoorOpen } from "lucide-react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { canWrite, requireUser } from "@/lib/auth/session";
import { saveRoom } from "../actions";
import { RoomForm } from "../room-form";

export default async function NewRoomPage() {
  if (!canWrite(await requireUser())) {
    redirect("/rooms");
  }
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={DoorOpen}
        back={{ href: "/rooms", label: "Phòng" }}
        title="Thêm phòng"
      />
      <Card>
        <CardContent>
          <RoomForm action={saveRoom.bind(null, null)} />
        </CardContent>
      </Card>
    </div>
  );
}
