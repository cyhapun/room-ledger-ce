import {
  BadgeDollarSign,
  ChartPie,
  CircleAlert,
  DoorClosed,
  DoorOpen,
  Droplets,
  type LucideIcon,
  Plus,
  ShieldUser,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { DonutChart } from "@/components/charts/donut-chart";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { listAccounts } from "@/domain/accounts/service";
import { loadDashboard } from "@/domain/dashboard/service";
import { hasPermission } from "@/lib/auth/permissions";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  ElectricityPanel,
  IncomePanel,
  MovesPanel,
  SchedulePanel,
} from "./dashboard-charts";

const TONES = {
  blue: "bg-blue-100 text-blue-700",
  green: "bg-emerald-100 text-emerald-700",
  red: "bg-red-100 text-red-700",
  yellow: "bg-amber-100 text-amber-700",
  grey: "bg-slate-100 text-slate-600",
};

function Metric({
  icon: Icon,
  label,
  value,
  note,
  tone,
  href,
  main = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note?: string;
  tone: keyof typeof TONES;
  href: string;
  main?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "grid grid-cols-[1fr_auto] content-start items-center gap-x-2 md:content-center rounded-2xl border-l-[5px] bg-card p-3 shadow-panel transition-transform hover:-translate-y-0.5 md:p-4",
        main ? "border-l-blue-500" : "border-l-slate-300",
      )}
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
      {note && (
        <span className="text-muted-foreground text-xs max-md:col-span-2">
          {note}
        </span>
      )}
    </Link>
  );
}

function Share({
  title,
  ...chart
}: { title: string } & React.ComponentProps<typeof DonutChart>) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ChartPie aria-hidden />
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DonutChart {...chart} />
      </CardContent>
    </Card>
  );
}

const BLUE = "#3b82f6";
const GREEN = "#10b981";
const RED = "#ef4444";
const GREY = "#cbd5e1";
const UNKNOWN = "Chưa có";

export default async function DashboardPage() {
  const user = await requireUser();
  const editable = canWrite(user);
  const managesAccounts = hasPermission(user.role, "accounts:manage");
  const day = today();
  const [shown, accounts] = await Promise.all([
    loadDashboard(getDatabase(), day),
    managesAccounts ? listAccounts(getDatabase()) : [],
  ]);
  const { rooms, tenants, invoices, tariff, income } = shown;

  return (
    <>
      <PageHeader
        icon={ChartPie}
        title="Tổng quan nhà trọ"
        description={`Số liệu tính tới ngày ${formatDate(day)}`}
      />
      <nav
        aria-label="Lối tắt quản lý"
        className="flex flex-col gap-3 rounded-2xl border-l-[5px] border-l-emerald-500 bg-card p-4 shadow-panel lg:flex-row lg:items-center lg:justify-between"
      >
        <p className="font-bold">Lối tắt quản lý</p>
        <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2 max-md:*:px-3 max-md:*:last:odd:col-span-2 md:max-lg:*:flex-1 md:max-lg:*:px-3">
          {editable && (
            <LinkButton href="/invoices/new">
              <Plus aria-hidden /> Tạo hóa đơn
            </LinkButton>
          )}
          <LinkButton href="/rooms" variant="outline">
            <DoorOpen aria-hidden /> Quản lý phòng
          </LinkButton>
          <LinkButton href="/tenants" variant="outline">
            <Users aria-hidden /> Khách thuê
          </LinkButton>
          {managesAccounts && (
            <LinkButton href="/accounts" variant="outline">
              <ShieldUser aria-hidden /> Tài khoản
            </LinkButton>
          )}
        </div>
      </nav>
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <Metric
          main
          href="/rooms"
          icon={DoorClosed}
          label="Tổng số phòng"
          value={formatNumber(rooms.total)}
          tone="blue"
        />
        <Metric
          main
          href="/contracts"
          icon={Users}
          label="Phòng đang thuê"
          value={formatNumber(rooms.rented)}
          tone="green"
        />
        <Metric
          main
          href="/invoices"
          icon={CircleAlert}
          label="Hóa đơn chưa đóng đủ"
          value={formatNumber(invoices.unpaid)}
          note={invoices.debt > 0 ? formatMoney(invoices.debt) : undefined}
          tone="red"
        />
        <Metric
          main
          href="/invoices?status=month"
          icon={Wallet}
          label="Thu tháng này"
          value={formatMoney(income.thisMonth)}
          tone="yellow"
        />
        <Metric
          href="/rooms"
          icon={BadgeDollarSign}
          label="Giá phòng trung bình"
          value={
            rooms.averagePrice === null
              ? UNKNOWN
              : formatMoney(rooms.averagePrice)
          }
          tone="grey"
        />
        <Metric
          href="/prices"
          icon={Zap}
          label="Giá điện mỗi kWh"
          value={tariff ? formatMoney(tariff.electricityPrice) : UNKNOWN}
          tone="grey"
        />
        <Metric
          href="/prices"
          icon={Droplets}
          label="Tiền nước mỗi phòng"
          value={tariff ? formatMoney(tariff.waterFee) : UNKNOWN}
          tone="grey"
        />
        {managesAccounts ? (
          <Metric
            href="/accounts"
            icon={ShieldUser}
            label="Tài khoản"
            value={formatNumber(accounts.length)}
            tone="grey"
          />
        ) : (
          <Metric
            href="/tenants"
            icon={Users}
            label="Khách đang thuê"
            value={formatNumber(tenants.renting)}
            tone="grey"
          />
        )}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <IncomePanel income={income} />
        <MovesPanel moves={shown.moves} />
      </div>
      <SchedulePanel
        schedule={shown.schedule}
        period={shown.period}
        daysInMonth={shown.daysInMonth}
        today={day}
        editable={editable}
      />
      <ElectricityPanel electricity={shown.electricity} />
      <div className="grid gap-5 md:grid-cols-3">
        <Share
          title="Tình trạng phòng"
          unit="phòng"
          parts={[
            { name: "Đang thuê", value: rooms.rented, color: BLUE },
            { name: "Trống", value: rooms.free, color: GREY },
          ]}
        />
        <Share
          title="Hóa đơn"
          unit="hóa đơn"
          parts={[
            { name: "Đã đóng đủ", value: invoices.settled, color: GREEN },
            { name: "Chưa đóng đủ", value: invoices.unpaid, color: RED },
          ]}
        />
        <Share
          title="Khách thuê"
          unit="người"
          parts={[
            { name: "Đang thuê", value: tenants.renting, color: BLUE },
            { name: "Đã trả phòng", value: tenants.left, color: GREY },
          ]}
        />
      </div>
    </>
  );
}
