import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDatabase } from "@/db/client";
import { listRooms } from "@/domain/rooms/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "rented", label: "Đang thuê" },
  { value: "empty", label: "Trống" },
  { value: "archived", label: "Ngừng dùng" },
] as const;

type Room = Awaited<ReturnType<typeof listRooms>>[number];

const STATUS = {
  rented: { label: "Đang thuê", variant: "default" },
  reserved: { label: "Sắp có khách", variant: "secondary" },
  empty: { label: "Trống", variant: "outline" },
} as const;

function Status({ room }: { room: Room }) {
  const { label, variant } = STATUS[room.status];
  return <Badge variant={variant}>{label}</Badge>;
}

function Price({ room }: { room: Room }) {
  return (
    <>
      {formatMoney(room.rent ?? room.listPrice)}
      {room.rent !== null && room.rent !== room.listPrice && (
        <span className="block text-muted-foreground text-sm">
          Giá cho khách mới: {formatMoney(room.listPrice)}
        </span>
      )}
    </>
  );
}

export default async function RoomsPage({ searchParams }: PageProps<"/rooms">) {
  const user = await requireUser();
  const { status } = await searchParams;
  const filter = FILTERS.find(({ value }) => value === status)?.value ?? "all";
  const rooms = await listRooms(getDatabase(), {
    archived: filter === "archived",
  });
  const shown = rooms.filter(
    (room) =>
      filter === "all" ||
      filter === "archived" ||
      (filter === "rented") === (room.status === "rented"),
  );
  const editable = canWrite(user);

  return (
    <>
      <PageHeader title="Phòng">
        {editable && <LinkButton href="/rooms/new">Thêm phòng</LinkButton>}
      </PageHeader>

      <nav aria-label="Lọc phòng" className="flex flex-wrap gap-2">
        {FILTERS.map(({ value, label }) => (
          <LinkButton
            key={value}
            variant="outline"
            size="sm"
            href={value === "all" ? "/rooms" : `/rooms?status=${value}`}
            aria-current={value === filter ? "true" : undefined}
            className={cn(value === filter && "border-primary text-primary")}
          >
            {label}
          </LinkButton>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="text-muted-foreground">Không có phòng nào.</p>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {shown.map((room) => (
              <li key={room.id}>
                <Card className="gap-2 px-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold text-lg">
                      Phòng {room.number}
                    </h2>
                    <Status room={room} />
                  </div>
                  {room.tenantName && <p>{room.tenantName}</p>}
                  <div>
                    <Price room={room} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-muted-foreground text-sm">
                      {room.meterIndex !== null &&
                        `Số điện: ${formatNumber(room.meterIndex)}`}
                    </p>
                    {editable && <EditLink room={room} />}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Card className="hidden py-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phòng</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Khách thuê</TableHead>
                  <TableHead className="text-right">Giá thuê</TableHead>
                  <TableHead className="text-right">Số điện</TableHead>
                  {editable && (
                    <TableHead>
                      <span className="sr-only">Thao tác</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((room) => (
                  <TableRow key={room.id}>
                    <TableCell className="font-semibold">
                      {room.number}
                    </TableCell>
                    <TableCell>
                      <Status room={room} />
                    </TableCell>
                    <TableCell>{room.tenantName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Price room={room} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {room.meterIndex !== null &&
                        formatNumber(room.meterIndex)}
                    </TableCell>
                    {editable && (
                      <TableCell className="text-right">
                        <EditLink room={room} />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </>
  );
}

function EditLink({ room }: { room: Room }) {
  return (
    <LinkButton
      href={`/rooms/${room.id}`}
      aria-label={`Sửa phòng ${room.number}`}
      variant="outline"
      size="sm"
    >
      Sửa
    </LinkButton>
  );
}
