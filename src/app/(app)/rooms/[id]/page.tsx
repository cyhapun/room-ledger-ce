import {
  DoorOpen,
  FileSignature,
  History,
  KeyRound,
  Pencil,
  ReceiptText,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ledgerView } from "@/assistant/guest-view";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Database } from "@/db/client";
import { paymentStatuses, roomHistory } from "@/domain/billing/overview";
import type { PaymentStatus } from "@/domain/billing/payment-status";
import { suggestedRenewalEnd } from "@/domain/contracts/defaults";
import { isExpiring, isPastEnd } from "@/domain/contracts/terms";
import { listRooms } from "@/domain/rooms/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { People } from "../../contracts/people";
import { RenewButton } from "../../contracts/renew-button";
import { PaymentBadge, TermBadges } from "../../contracts/status";
import { InvoiceList } from "../../invoices/invoice-list";
import { RoomStatus } from "../status";

async function loadRoom(db: Database, id: string) {
  for (const archived of [false, true]) {
    const room = (await listRooms(db, { archived })).find(
      (other) => other.id === id,
    );
    if (room) {
      return { ...room, archived, ...(await roomHistory(db, id)) };
    }
  }
}

type Contract = NonNullable<
  Awaited<ReturnType<typeof loadRoom>>
>["contracts"][number];

function CurrentContract({
  contract,
  status,
  meterIndex,
  editable,
}: {
  contract: Contract;
  status?: PaymentStatus;
  meterIndex: number | null;
  editable: boolean;
}) {
  const day = today();
  const { id, tenants, rent, deposit, startDate, plannedEndDate, debt } =
    contract;
  const facts = [
    { label: "Còn nợ", value: formatMoney(debt), alert: debt > 0 },
    { label: "Tiền thuê", value: formatMoney(rent) },
    { label: "Tiền cọc", value: formatMoney(deposit) },
    { label: "Bắt đầu", value: formatDate(startDate) },
    {
      label: "Kết thúc dự kiến",
      value: plannedEndDate ? formatDate(plannedEndDate) : "Chưa hẹn",
    },
    {
      label: "Chỉ số điện",
      value: formatNumber(meterIndex ?? contract.startMeterIndex),
    },
  ];
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            <UserRound aria-hidden />
            <h2>Khách và hợp đồng</h2>
          </CardTitle>
          <span className="flex flex-wrap gap-1">
            {status && <PaymentBadge status={status} />}
            <TermBadges contract={contract} day={day} />
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <h3 className="font-semibold text-muted-foreground text-sm">
          Người ở ({tenants.length})
        </h3>
        <People contract={contract} editable={editable} />
        <dl className="border-t border-dashed">
          {facts.map(({ label, value, alert }) => (
            <div
              key={label}
              className="flex justify-between gap-4 border-b border-dashed py-2"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd
                className={cn(
                  "font-semibold tabular-nums",
                  alert && "text-red-700",
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2 max-sm:*:flex-1">
          <LinkButton href={`/contracts/${id}`} variant="outline">
            <FileSignature aria-hidden /> Xem hợp đồng
          </LinkButton>
          {editable &&
            (isPastEnd(contract, day) || isExpiring(contract, day)) && (
              <RenewButton
                contractId={id}
                roomNumber={contract.roomNumber}
                currentEnd={contract.plannedEndDate}
                suggestedEnd={suggestedRenewalEnd(plannedEndDate, day)}
              />
            )}
          {editable && (
            <LinkButton href={`/contracts/${id}/bill`}>
              <ReceiptText aria-hidden /> Lập hóa đơn
            </LinkButton>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default async function RoomPage({ params }: PageProps<"/rooms/[id]">) {
  const user = await requireUser();
  const editable = canWrite(user);
  const { id } = await params;
  const { room, statuses } = await ledgerView(user, async (db) => {
    const room = await loadRoom(db, id);
    return {
      room,
      statuses: await paymentStatuses(
        db,
        room?.contracts.filter(({ endedOn }) => endedOn === null) ?? [],
        today(),
      ),
    };
  });
  if (!room) {
    notFound();
  }
  const current = room.contracts.filter(({ endedOn }) => endedOn === null);

  const former = room.contracts.filter(({ endedOn }) => endedOn !== null);
  return (
    <>
      <PageHeader
        icon={DoorOpen}
        back={{ href: "/rooms", label: "Phòng" }}
        title={`Phòng ${room.number}`}
        description={`Giá cho khách mới: ${formatMoney(room.listPrice)}`}
        status={
          room.archived ? (
            <Badge variant="muted">Ngừng dùng</Badge>
          ) : (
            <RoomStatus status={room.status} />
          )
        }
      >
        {editable && (
          <>
            <LinkButton href={`/rooms/${room.id}/edit`} variant="outline">
              <Pencil aria-hidden /> Sửa phòng
            </LinkButton>
            {current.length === 0 && !room.archived && (
              <LinkButton href={`/contracts/new?room=${room.id}`}>
                <KeyRound aria-hidden /> Cho thuê
              </LinkButton>
            )}
          </>
        )}
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {current.map((contract) => (
            <CurrentContract
              key={contract.id}
              contract={contract}
              status={statuses.get(contract.id)}
              meterIndex={room.meterIndex}
              editable={editable}
            />
          ))}
          {former.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>
                  <History aria-hidden />
                  <h2>Khách trước đây</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {former.map(({ id, tenants, startDate, endedOn, debt }) => (
                    <li key={id}>
                      <Link
                        href={`/contracts/${id}`}
                        className="flex justify-between gap-3 py-2.5 hover:text-primary"
                      >
                        <span>
                          <span className="block font-semibold">
                            {tenants[0]?.fullName ?? "Chưa rõ khách thuê"}
                          </span>
                          <span className="text-muted-foreground text-sm">
                            {formatDate(startDate)} tới{" "}
                            {endedOn && formatDate(endedOn)}
                          </span>
                        </span>
                        {debt > 0 && (
                          <span className="font-semibold text-red-700 tabular-nums">
                            Nợ {formatMoney(debt)}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
              <ReceiptText aria-hidden />
              <h2>Hóa đơn</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <InvoiceList invoices={room.invoices} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
