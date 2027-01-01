import { DoorOpen, Eye, KeyRound, Plus, Zap } from "lucide-react";
import { ledgerView } from "@/assistant/guest-view";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { ActionLink, RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { listRooms } from "@/domain/rooms/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { formatMoney, formatNumber } from "@/lib/format";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";
import { RoomStatus } from "./status";

const FILTERS = [
  { value: "rented", label: "Đang thuê" },
  { value: "all", label: "Tất cả" },
  { value: "empty", label: "Trống" },
  { value: "archived", label: "Ngừng dùng" },
] as const;

type Room = Awaited<ReturnType<typeof listRooms>>[number];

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

function Others({ room }: { room: Room }) {
  return (
    room.others > 0 && (
      <span className="block font-normal text-muted-foreground text-xs">
        và {room.others} người ở cùng
      </span>
    )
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
          <Others room={room} />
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
          <Others room={room} />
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
    cell: (room) => <RoomStatus status={room.status} />,
  },
];

export default async function RoomsPage({ searchParams }: PageProps<"/rooms">) {
  const user = await requireUser();
  const { status, q } = await searchParams;
  const search = privateSearch(user.sessionId).read(q);
  const filter =
    FILTERS.find(({ value }) => value === status)?.value ?? "rented";
  const archived = filter === "archived";
  const rooms = await ledgerView(user, (db) => listRooms(db, { archived }));
  const shown = rooms.filter(
    (room) =>
      (filter === "all" ||
        archived ||
        (filter === "rented") === (room.status === "rented")) &&
      matches(search, room.number, room.tenantName),
  );
  const notRented = rooms.filter((room) => room.status !== "rented").length;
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
          counts={archived ? {} : { empty: notRented }}
          keep={search && typeof q === "string" ? { q } : {}}
        />
        <SearchBox current={search} placeholder="Tìm phòng, khách thuê..." />
      </Toolbar>
      <DataTable
        rows={shown}
        columns={COLUMNS}
        empty="Không có phòng nào."
        actions={(room) => {
          const subject = `phòng ${room.number}`;
          return (
            <>
              <ActionLink
                href={`/rooms/${room.id}`}
                icon={Eye}
                label="Xem"
                subject={subject}
              />
              {editable && room.status === "empty" && !archived && (
                <ActionLink
                  href={`/contracts/new?room=${room.id}`}
                  icon={KeyRound}
                  label="Cho thuê"
                  subject={subject}
                  tone="green"
                />
              )}
            </>
          );
        }}
      />
    </>
  );
}
