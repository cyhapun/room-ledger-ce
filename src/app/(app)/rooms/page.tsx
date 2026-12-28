import { DoorOpen, KeyRound, Pencil, Plus, UserCheck, Zap } from "lucide-react";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { ActionLink, RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { getDatabase } from "@/db/client";
import { listRooms } from "@/domain/rooms/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { formatMoney, formatNumber } from "@/lib/format";
import { matches, searchText } from "@/lib/search";
import { cn } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "rented", label: "Đang thuê" },
  { value: "empty", label: "Trống" },
  { value: "archived", label: "Ngừng dùng" },
] as const;

type Room = Awaited<ReturnType<typeof listRooms>>[number];

const STATUS = {
  rented: { label: "Đang thuê", variant: "warning", icon: UserCheck },
  reserved: { label: "Sắp có khách", variant: "secondary", icon: KeyRound },
  empty: { label: "Trống", variant: "success", icon: DoorOpen },
} as const;

function Status({ room }: { room: Room }) {
  const { label, variant, icon: Icon } = STATUS[room.status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

function Price({ room }: { room: Room }) {
  return (
    <span className="font-semibold tabular-nums">
      {formatMoney(room.rent ?? room.listPrice)}
      {room.rent !== null && room.rent !== room.listPrice && (
        <span className="block whitespace-normal font-normal text-muted-foreground text-xs">
          Giá cho khách mới: {formatMoney(room.listPrice)}
        </span>
      )}
    </span>
  );
}

const COLUMNS: Column<Room>[] = [
  {
    header: "Phòng",
    cell: (room) => (
      <span className="flex min-w-0 items-center gap-3">
        <RoomTag number={room.number} />
        <span
          className={cn(
            "whitespace-normal xl:hidden",
            room.tenantName ? "font-bold" : "text-muted-foreground",
          )}
        >
          {room.tenantName ?? "Chưa có khách"}
        </span>
      </span>
    ),
  },
  {
    header: "Khách thuê",
    inCard: "hidden",
    cell: (room) =>
      room.tenantName && (
        <span className="whitespace-normal font-semibold">
          {room.tenantName}
        </span>
      ),
  },
  { header: "Giá thuê", cell: (room) => <Price room={room} /> },
  {
    header: "Chỉ số điện",
    cell: (room) =>
      room.meterIndex !== null && (
        <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
          <Zap className="size-4 fill-amber-400 text-amber-500" aria-hidden />
          {formatNumber(room.meterIndex)}
        </span>
      ),
  },
  {
    header: "Trạng thái",
    align: "center",
    inCard: "corner",
    cell: (room) => <Status room={room} />,
  },
];

export default async function RoomsPage({ searchParams }: PageProps<"/rooms">) {
  const user = await requireUser();
  const { status, q } = await searchParams;
  const search = searchText(q);
  const filter = FILTERS.find(({ value }) => value === status)?.value ?? "all";
  const archived = filter === "archived";
  const rooms = await listRooms(getDatabase(), { archived });
  const shown = rooms.filter(
    (room) =>
      (filter === "all" ||
        archived ||
        (filter === "rented") === (room.status === "rented")) &&
      matches(search, room.number, room.tenantName),
  );
  const editable = canWrite(user);

  return (
    <>
      <PageHeader
        icon={DoorOpen}
        title="Quản lý phòng"
        description="Thêm phòng, cập nhật giá thuê và cho thuê phòng trống"
      >
        {editable && (
          <LinkButton href="/rooms/new">
            <Plus aria-hidden /> Thêm phòng
          </LinkButton>
        )}
      </PageHeader>
      <Toolbar>
        <FilterLinks
          path="/rooms"
          filters={FILTERS}
          current={filter}
          keep={search ? { q: search } : {}}
        />
        <SearchBox placeholder="Tìm phòng, khách thuê..." />
      </Toolbar>
      <DataTable
        rows={shown}
        columns={COLUMNS}
        empty="Không có phòng nào."
        actions={
          editable
            ? (room) => {
                const subject = `phòng ${room.number}`;
                return (
                  <>
                    {room.status === "empty" && !archived && (
                      <ActionLink
                        href={`/contracts/new?room=${room.id}`}
                        icon={KeyRound}
                        label="Cho thuê"
                        subject={subject}
                        tone="green"
                      />
                    )}
                    <ActionLink
                      href={`/rooms/${room.id}`}
                      icon={Pencil}
                      label="Sửa"
                      subject={subject}
                    />
                  </>
                );
              }
            : undefined
        }
      />
    </>
  );
}
