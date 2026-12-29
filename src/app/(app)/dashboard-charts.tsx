"use client";

import {
  CalendarClock,
  CircleCheck,
  Clock,
  HandCoins,
  Hourglass,
  type LucideIcon,
  TrendingUp,
  TriangleAlert,
  UserRoundPlus,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AreaChart } from "@/components/charts/area-chart";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import type { ChartPoint } from "@/components/charts/frame";
import { RoomTag } from "@/components/list-parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Dashboard } from "@/domain/dashboard/service";
import {
  formatDate,
  formatMoney,
  formatNumber,
  formatShortMoney,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const GREEN = "#059669";
const BLUE = "#2563eb";
const RED = "#ef4444";
const AMBER = "#d97706";

const ALL_RANGES = [
  { value: "days", label: "30 ngày" },
  { value: "6", label: "6 tháng" },
  { value: "12", label: "1 năm" },
  { value: "all", label: "Tất cả" },
] as const;
const MONTH_RANGES = ALL_RANGES.filter(({ value }) => value !== "days");

type Range = (typeof ALL_RANGES)[number]["value"];

function lastMonths<T>(months: T[], range: Range): T[] {
  return range === "6" || range === "12"
    ? months.slice(-Number(range))
    : months;
}

function monthPoint(period: string, values: number[]): ChartPoint {
  const [year, month] = period.split("-");
  return {
    key: period,
    label: `${month}/${year.slice(2)}`,
    title: `Tháng ${month}/${year}`,
    values,
  };
}

function dayPoint(date: string, values: number[]): ChartPoint {
  const full = formatDate(date);
  return { key: date, label: full.slice(0, 5), title: `Ngày ${full}`, values };
}

function Panel({
  icon: Icon,
  title,
  description,
  ranges,
  range,
  onRange,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  ranges?: readonly { value: Range; label: string }[];
  range?: Range;
  onRange?: (range: Range) => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              <Icon aria-hidden />
              <h2>{title}</h2>
            </CardTitle>
            <p className="mt-0.5 text-muted-foreground text-xs">
              {description}
            </p>
          </div>
          {ranges && (
            <fieldset className="flex rounded-full border bg-muted p-0.5">
              <legend className="sr-only">Khoảng thời gian</legend>
              {ranges.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === range}
                  onClick={() => onRange?.(value)}
                  className={cn(
                    "h-9 whitespace-nowrap rounded-full px-2.5 font-semibold md:h-8 text-muted-foreground text-xs hover:text-primary",
                    value === range &&
                      "bg-card text-primary shadow-sm dark:bg-secondary",
                  )}
                >
                  {label}
                </button>
              ))}
            </fieldset>
          )}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function IncomePanel({ income }: { income: Dashboard["income"] }) {
  const [range, setRange] = useState<Range>("6");
  const points =
    range === "days"
      ? income.days.map(({ date, amount }) => dayPoint(date, [amount]))
      : lastMonths(income.months, range).map(({ period, amount }) =>
          monthPoint(period, [amount]),
        );
  return (
    <Panel
      icon={TrendingUp}
      title="Doanh thu"
      description="Tiền đã thu, theo ngày thu"
      ranges={ALL_RANGES}
      range={range}
      onRange={setRange}
    >
      <AreaChart
        points={points}
        series={[{ name: "Đã thu", color: GREEN }]}
        format={formatMoney}
        formatTick={formatShortMoney}
      />
    </Panel>
  );
}

/** How many bars are shown until the rest is asked for. */
const LISTED_BARS = 6;

type RankingContract =
  Dashboard["stays"][number] | Dashboard["incomeByContract"]["all"][number];

function barLabel(contract: RankingContract, range?: Range) {
  const {
    contractId,
    roomNumber,
    tenantName,
    startDate,
    plannedEndDate,
    endedOn,
    length,
    rent,
    started,
  } = contract;
  const status = !started
    ? "Chưa bắt đầu"
    : endedOn
      ? "Đã trả phòng"
      : "Đang thuê";
  const rows: [string, string][] = [["Ngày bắt đầu", formatDate(startDate)]];
  if (endedOn) rows.push(["Ngày trả phòng", formatDate(endedOn)]);
  else if (plannedEndDate)
    rows.push(["Hạn hợp đồng", formatDate(plannedEndDate)]);
  if (started) rows.push(["Thời gian thuê", formatStay(length, true)]);
  rows.push(["Giá thuê / tháng", formatMoney(rent)]);
  if ("amount" in contract) {
    const { firstEntry, lastEntry } = contract;
    const period = ALL_RANGES.find((item) => item.value === range)?.label;
    rows.push([`Thực thu · ${period}`, formatMoney(contract.amount)]);
    if (firstEntry && lastEntry) {
      if (firstEntry === lastEntry)
        rows.push(["Ngày ghi nhận", formatDate(firstEntry)]);
      else
        rows.push(
          ["Ghi nhận từ", formatDate(firstEntry)],
          ["Gần nhất", formatDate(lastEntry)],
        );
    } else rows.push(["Giao dịch", "Chưa phát sinh trong kỳ"]);
  }
  return {
    key: contractId,
    label: `P.${roomNumber} · ${tenantName ?? "Chưa rõ khách thuê"}`,
    details: { href: `/contracts/${contractId}`, status, rows },
  };
}

export function IncomeByRoomPanel({
  income,
}: {
  income: Dashboard["incomeByContract"];
}) {
  const [range, setRange] = useState<Range>("all");
  return (
    <Panel
      icon={HandCoins}
      title="Doanh thu theo hợp đồng"
      description="Tiền thực thu theo phòng và người đứng tên"
      ranges={ALL_RANGES}
      range={range}
      onRange={setRange}
    >
      {income[range].length === 0 && (
        <p className="py-8 text-center text-muted-foreground">
          Chưa có hợp đồng nào.
        </p>
      )}
      <BarList
        bars={income[range].map((contract) => ({
          ...barLabel(contract, range),
          note: contract.renting
            ? undefined
            : contract.started
              ? "đã trả phòng"
              : "chưa bắt đầu",
          value: contract.amount,
          text: formatMoney(contract.amount),
        }))}
        color={GREEN}
        limit={LISTED_BARS}
      />
    </Panel>
  );
}

function formatStay(
  { months, days }: { months: number; days: number },
  precise = false,
) {
  if (months === 0) {
    return `${days} ngày`;
  }
  const years = Math.floor(months / 12);
  return [
    years > 0 && `${years} năm`,
    months % 12 > 0 && `${months % 12} tháng`,
    precise && days > 0 && `${days} ngày`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function StaysPanel({ stays }: { stays: Dashboard["stays"] }) {
  return (
    <Panel
      icon={Hourglass}
      title="Thời gian thuê theo phòng"
      description="Khách đang thuê, xếp từ thời gian thuê dài nhất"
    >
      {stays.length === 0 && (
        <p className="py-8 text-center text-muted-foreground">
          Chưa có khách đang thuê.
        </p>
      )}
      <BarList
        bars={stays.map((stay) => ({
          ...barLabel(stay),
          note: `từ ${formatDate(stay.startDate)}`,
          value: stay.totalDays,
          text: formatStay(stay.length),
        }))}
        color={BLUE}
        limit={LISTED_BARS}
      />
    </Panel>
  );
}

export function MovesPanel({ moves }: { moves: Dashboard["moves"] }) {
  const [range, setRange] = useState<Range>("6");
  const points =
    range === "days"
      ? moves.days.map(({ date, starts, ends }) =>
          dayPoint(date, [starts, ends]),
        )
      : lastMonths(moves.months, range).map(({ period, starts, ends }) =>
          monthPoint(period, [starts, ends]),
        );
  return (
    <Panel
      icon={UserRoundPlus}
      title="Biến động thuê phòng"
      description="Số hợp đồng bắt đầu và kết thúc"
      ranges={ALL_RANGES}
      range={range}
      onRange={setRange}
    >
      <ColumnChart
        points={points}
        series={[
          { name: "Thuê mới", color: BLUE },
          { name: "Trả phòng", color: RED },
        ]}
        format={formatNumber}
      />
    </Panel>
  );
}

const STATUSES = [
  {
    value: "overdue",
    label: "Quá hạn",
    color: "#dc2626",
    icon: TriangleAlert,
    tone: "text-red-700",
  },
  {
    value: "soon",
    label: "Sắp tới",
    color: "#f59e0b",
    icon: Clock,
    tone: "text-amber-700",
  },
  {
    value: "later",
    label: "Còn xa",
    color: GREEN,
    icon: CalendarClock,
    tone: "text-emerald-700",
  },
  {
    value: "invoiced",
    label: "Đã xuất hóa đơn",
    color: "#94a3b8",
    icon: CircleCheck,
    tone: "text-muted-foreground",
  },
] as const;

function daysLeftText(days: number) {
  if (days === 0) {
    return "Hôm nay";
  }
  return days < 0 ? `Quá ${-days} ngày` : `Còn ${days} ngày`;
}

export function SchedulePanel({
  schedule,
  period,
  daysInMonth,
  today,
  editable,
}: Pick<Dashboard, "schedule" | "period" | "daysInMonth"> & {
  today: string;
  editable: boolean;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const points = Array.from({ length: daysInMonth }, (_, index) => {
    const date = `${period}-${String(index + 1).padStart(2, "0")}`;
    const due = schedule.filter(({ dueOn }) => dueOn === date);
    return {
      ...dayPoint(
        date,
        STATUSES.map(
          ({ value }) => due.filter(({ status }) => status === value).length,
        ),
      ),
      label: String(index + 1),
    };
  });
  const shown = schedule.filter(({ dueOn }) => dueOn === chosen);
  return (
    <Panel
      icon={CalendarClock}
      title="Kỳ hạn tháng này"
      description="Số phòng tới hạn thu tiền trong từng ngày. Bấm vào một ngày để xem phòng."
    >
      <div className="space-y-4">
        <ColumnChart
          stacked
          points={points}
          series={STATUSES.map(({ label, color }) => ({ name: label, color }))}
          format={formatNumber}
          selected={chosen ?? undefined}
          onSelect={(date) => setChosen(date === chosen ? null : date)}
          marker={{ key: today, label: "Hôm nay" }}
        />
        {chosen && (
          <div className="border-t pt-4">
            <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
              <h3 className="font-bold">Ngày {formatDate(chosen)}</h3>
              <button
                type="button"
                onClick={() => setChosen(null)}
                className="font-semibold text-primary text-xs hover:underline"
              >
                Bỏ chọn
              </button>
            </div>
            {shown.length === 0 && (
              <p className="py-4 text-center text-muted-foreground">
                Không có phòng nào tới hạn.
              </p>
            )}
            <ul className="grid gap-2 sm:grid-cols-2">
              {shown.map((room) => {
                const status = STATUSES.find(
                  ({ value }) => value === room.status,
                );
                const Icon = status?.icon ?? Clock;
                return (
                  <li
                    key={room.contractId}
                    className="flex items-center gap-2.5 rounded-lg border bg-card p-2"
                  >
                    <RoomTag number={room.roomNumber} />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/contracts/${room.contractId}`}
                        className="block font-semibold hover:text-primary"
                      >
                        {room.tenantName ?? "Chưa rõ khách thuê"}
                      </Link>
                      <p
                        className={cn(
                          "flex items-center gap-1 whitespace-nowrap text-xs",
                          status?.tone,
                        )}
                      >
                        <Icon className="size-3.5 shrink-0" aria-hidden />
                        {room.status === "invoiced"
                          ? status?.label
                          : `${daysLeftText(room.daysLeft)} (${formatDate(room.dueOn).slice(0, 5)})`}
                      </p>
                    </div>
                    {editable && room.status !== "invoiced" && (
                      <Link
                        href={`/contracts/${room.contractId}/bill?period=${period}`}
                        aria-label={`Lập hóa đơn phòng ${room.roomNumber}`}
                        className="shrink-0 rounded-full bg-blue-100 px-3 py-2.5 xl:px-2.5 xl:py-1.5 font-semibold text-blue-700 text-xs hover:bg-blue-200"
                      >
                        Lập HĐ
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

export function ElectricityPanel({
  electricity,
}: {
  electricity: Dashboard["electricity"];
}) {
  const [range, setRange] = useState<Range>("6");
  const months = lastMonths(electricity.months, range);
  const [chosen, setChosen] = useState<string | null>(null);
  const month =
    months.find(({ period }) => period === chosen) ??
    months.findLast(({ total }) => total > 0);
  const top = month?.rooms.slice(0, 5) ?? [];
  return (
    <Panel
      icon={Zap}
      title="Tiêu thụ điện năng"
      description={`Theo kỳ hóa đơn. Bấm vào một tháng để xem phòng dùng nhiều nhất.${
        electricity.toReview > 0
          ? ` Chưa tính ${electricity.toReview} số điện cũ cần xem lại.`
          : ""
      }`}
      ranges={MONTH_RANGES}
      range={range}
      onRange={setRange}
    >
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <ColumnChart
          points={months.map(({ period, total }) =>
            monthPoint(period, [total]),
          )}
          series={[{ name: "Điện đã dùng", color: AMBER }]}
          format={formatKwh}
          formatTick={formatNumber}
          selected={month?.period}
          onSelect={setChosen}
        />
        <div className="min-w-0 max-xl:border-t max-xl:pt-4 xl:rounded-xl xl:border xl:bg-muted xl:p-3">
          <h3 className="mb-3 font-bold">
            {month
              ? `Dùng nhiều nhất, tháng ${monthPoint(month.period, []).title.slice(6)}`
              : "Dùng nhiều nhất"}
          </h3>
          {top.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              Chưa có số điện.
            </p>
          ) : (
            <BarList
              bars={top.map(({ roomId, roomNumber, usage }) => ({
                key: roomId,
                label: `Phòng ${roomNumber}`,
                value: usage,
                text: formatKwh(usage),
              }))}
              color={AMBER}
            />
          )}
        </div>
      </div>
    </Panel>
  );
}

function formatKwh(value: number) {
  return `${formatNumber(value)} kWh`;
}
