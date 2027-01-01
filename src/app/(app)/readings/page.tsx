import { TriangleAlert, Zap } from "lucide-react";
import { ledgerView } from "@/assistant/guest-view";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { PeriodLabel, RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";

import { meterHistory } from "@/domain/billing/meter-history";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatNumber } from "@/lib/format";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";

const FILTERS = [
  { value: "month", label: "Tháng này" },
  { value: "year", label: "Năm này" },
  { value: "all", label: "Tất cả" },
] as const;

type Reading = Awaited<ReturnType<typeof meterHistory>>[number];

const COLUMNS: Column<Reading>[] = [
  {
    header: "Phòng",
    cell: ({ roomNumber, period }) => (
      <span className="flex items-center gap-3">
        <RoomTag number={roomNumber} />
        <span className="xl:hidden">
          <PeriodLabel>{formatPeriod(period)}</PeriodLabel>
        </span>
      </span>
    ),
  },
  {
    header: "Sự kiện",
    cell: ({ event, day }) => (
      <span>
        {event}
        {day && (
          <span className="block text-xs text-muted-foreground">
            {formatDate(day)}
          </span>
        )}
      </span>
    ),
  },
  {
    header: "Tháng",
    align: "center",
    inCard: "hidden",
    cell: ({ period }) => <PeriodLabel>{formatPeriod(period)}</PeriodLabel>,
  },
  {
    header: "Số cũ",
    align: "right",
    cell: ({ previousIndex }) => (
      <span className="tabular-nums">
        {previousIndex === null ? "—" : formatNumber(previousIndex)}
      </span>
    ),
  },
  {
    header: "Số mới",
    align: "right",
    cell: ({ currentIndex }) => (
      <span className="font-semibold tabular-nums">
        {formatNumber(currentIndex)}
      </span>
    ),
  },
  {
    header: "Đã dùng",
    align: "center",
    inCard: "corner",
    cell: ({ usage }) =>
      usage === null ? null : (
        <Badge variant="warning">
          <Zap aria-hidden />
          {formatNumber(usage)} kWh
        </Badge>
      ),
  },
  {
    header: "Ghi chú",
    inCard: "full",
    cell: ({ needsReview, replacedMeterUsage, note }) =>
      (note || needsReview || replacedMeterUsage > 0) && (
        <span className="flex flex-wrap gap-1">
          {note && <span className="text-sm">{note}</span>}
          {needsReview && (
            <Badge variant="destructive">
              <TriangleAlert aria-hidden />
              Cần xem lại
            </Badge>
          )}
          {replacedMeterUsage > 0 && (
            <Badge variant="outline">
              Thay công tơ, số cũ dùng {formatNumber(replacedMeterUsage)} kWh
            </Badge>
          )}
        </span>
      ),
  },
];

export default async function ReadingsPage({
  searchParams,
}: PageProps<"/readings">) {
  const user = await requireUser();
  const { time, q } = await searchParams;
  const search = privateSearch(user.sessionId).read(q);
  const filter = FILTERS.find(({ value }) => value === time)?.value ?? "month";
  const period = periodOf(today());
  const readings = await ledgerView(user, (db) =>
    meterHistory(
      db,
      { month: period, year: period.slice(0, 4), all: undefined }[filter],
    ),
  );
  const shown = readings.filter((reading) =>
    matches(search, reading.roomNumber, formatPeriod(reading.period)),
  );
  return (
    <>
      <PageHeader
        icon={Zap}
        title="Chỉ số điện"
        description="Lịch sử ghi điện, bàn giao và điện phòng trống theo từng phòng."
      />
      <Toolbar>
        <FilterLinks
          path="/readings"
          param="time"
          filters={FILTERS}
          current={filter}
          keep={search && typeof q === "string" ? { q } : {}}
        />
        <SearchBox current={search} placeholder="Tìm phòng, tháng..." />
      </Toolbar>
      <DataTable rows={shown} columns={COLUMNS} empty="Không có số điện nào." />
    </>
  );
}
