import { DoorOpen, KeyRound, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { listRooms } from "@/domain/rooms/service";

type Status = Awaited<ReturnType<typeof listRooms>>[number]["status"];

const STATUS = {
  rented: { label: "Đang thuê", variant: "warning", icon: UserCheck },
  reserved: { label: "Sắp có khách", variant: "secondary", icon: KeyRound },
  empty: { label: "Trống", variant: "success", icon: DoorOpen },
} as const;

export function RoomStatus({ status }: { status: Status }) {
  const { label, variant, icon: Icon } = STATUS[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}
