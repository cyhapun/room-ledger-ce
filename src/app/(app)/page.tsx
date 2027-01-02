import { randomUUID } from "node:crypto";
import {
  ChartPie,
  CircleAlert,
  DoorOpen,
  type LucideIcon,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { ledgerView } from "@/assistant/guest-view";
import { RoomTag } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { type Dashboard, loadDashboard } from "@/domain/dashboard/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ContractsToRenew } from "./contracts/contracts-to-renew";
import {
  ElectricityPanel,
  IncomeByRoomPanel,
  IncomePanel,
  MovesPanel,
  SchedulePanel,
  StaysPanel,
} from "./dashboard-charts";
import { CollectButton } from "./invoices/collect-button";
import { invoiceTitle } from "./invoices/labels";
import { RoomsToBill } from "./invoices/rooms-to-bill";

/** How many rooms each list shows before it links to the rest. */
const LISTED_ROOMS = 6;

const TONES = {
  blue: "bg-blue-100 text-blue-700",
  green: "bg-emerald-100 text-emerald-700",
  red: "bg-red-100 text-red-700",
};

function Metric({
  icon: Icon,
  label,
  value,
  tone,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone: keyof typeof TONES;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="grid grid-cols-[1fr_auto] content-start items-center gap-x-2 rounded-2xl border-l-[5px] border-l-blue-500 bg-card p-3 shadow-panel transition-transform hover:-translate-y-0.5 md:content-center md:p-4"
    >
      <span className="font-semibold text-muted-foreground text-xs max-md:flex max-md:min-h-8 max-md:items-center">
        {label}
      </span>
      <span
        aria-hidden
        className={cn(
          "flex size-8 items-center justify-center rounded-xl md:row-span-3 md:size-11",
          TONES[tone],
        )}
      >
        <Icon className="size-4 md:size-5" />
      </span>
      <span className="whitespace-nowrap font-bold text-lg tracking-tight max-md:col-span-2 md:text-2xl">
        {value}
      </span>
    </Link>
  );
}

/** Invoices that are not fully paid, with a button to collect the rest. */
function RoomsInDebt({
  unpaid,
  editable,
}: {
  unpaid: Dashboard["unpaid"];
  editable: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CircleAlert aria-hidden />
          <h2>Còn nợ ({unpaid.length})</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {unpaid.length === 0 && (
          <p className="text-muted-foreground">Không ai còn nợ.</p>
        )}
        <ul className="grid gap-2 sm:grid-cols-2 md:gap-3">
          {unpaid.slice(0, LISTED_ROOMS).map((invoice) => (
            <li
              key={invoice.id}
              className="flex items-center gap-3 rounded-xl border border-l-4 border-l-red-500 bg-muted p-2.5"
            >
              <RoomTag number={invoice.contract.roomNumber} />
              <Link
                href={`/invoices/${invoice.id}`}
                className="min-w-0 flex-1 hover:text-primary"
              >
                <span className="block font-semibold">
                  {invoice.contract.tenants[0]?.fullName}
                </span>
                <span className="block text-muted-foreground text-xs">
                  {invoiceTitle(invoice)}
                </span>
                <span className="block font-bold text-red-700 tabular-nums">
                  {formatMoney(invoice.due)}
                </span>
              </Link>
              {editable && (
                <CollectButton
                  payment={{
                    invoiceId: invoice.id,
                    amount: invoice.due,
                    idempotencyKey: randomUUID(),
                  }}
                  roomNumber={invoice.contract.roomNumber}
                  title={invoiceTitle(invoice)}
                />
              )}
            </li>
          ))}
        </ul>
        {unpaid.length > LISTED_ROOMS && (
          <Link
            href="/invoices?status=open"
            className="mt-2 inline-block py-2 font-semibold text-primary text-sm hover:underline"
          >
            Xem tất cả {unpaid.length} hóa đơn
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const editable = canWrite(user);
  const day = today();
  const shown = await ledgerView(user, (db) => loadDashboard(db, day));
  const { rooms, toBill, toRenew, unpaid, debt, income } = shown;

  return (
    <>
      <PageHeader
        icon={ChartPie}
        title="Tổng quan nhà trọ"
        description={`Số liệu tính tới ngày ${formatDate(day)}`}
      />
      <div className="grid grid-cols-2 gap-3 max-md:*:last:col-span-2 md:grid-cols-3 md:gap-4">
        <Metric
          href="/invoices?status=open"
          icon={CircleAlert}
          label="Khách còn nợ"
          value={formatMoney(debt)}
          tone="red"
        />
        <Metric
          href="/invoices"
          icon={Wallet}
          label="Thu tháng này"
          value={formatMoney(income.thisMonth)}
          tone="green"
        />
        <Metric
          href="/rooms"
          icon={DoorOpen}
          label="Phòng đang thuê"
          value={`${formatNumber(rooms.rented)}/${formatNumber(rooms.total)}`}
          tone="blue"
        />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <RoomsToBill
          toBill={toBill}
          day={day}
          editable={editable}
          limit={LISTED_ROOMS}
        />
        <RoomsInDebt unpaid={unpaid} editable={editable} />
      </div>
      <ContractsToRenew contracts={toRenew} day={day} editable={editable} />
      <div className="grid gap-5 xl:grid-cols-2">
        <IncomePanel income={income} />
        <MovesPanel moves={shown.moves} />
        <IncomeByRoomPanel income={shown.incomeByContract} />
        <StaysPanel stays={shown.stays} />
      </div>
      <ElectricityPanel electricity={shown.electricity} />
      <SchedulePanel
        schedule={shown.schedule}
        period={shown.period}
        daysInMonth={shown.daysInMonth}
        today={day}
        editable={editable}
      />
    </>
  );
}
