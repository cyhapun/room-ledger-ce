import { TriangleAlert, Zap } from "lucide-react";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { PeriodLabel, RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { getDatabase } from "@/db/client";
import { formatPeriod, periodOf } from "@/domain/billing/period";
import { listReadings } from "@/domain/billing/statistics";
import { requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";

const FILTERS = [
  { value: "month", label: "Tháng này" },
  { value: "year", label: "Năm này" },
  { value: "all", label: "Tất cả" },
] as const;

type Reading = Awaited<ReturnType<typeof listReadings>>[number];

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
    header: "Kỳ hóa đơn",
    align: "center",
    inCard: "hidden",
    cell: ({ period }) => <PeriodLabel>{formatPeriod(period)}</PeriodLabel>,
  },
  {
    header: "Số cũ",
    align: "right",
    cell: ({ previousIndex }) => (
      <span className="tabular-nums">{formatNumber(previousIndex)}</span>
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
    cell: ({ usage }) => (
      <Badge variant="warning">
        <Zap aria-hidden />
        {formatNumber(usage)} kWh
      </Badge>
    ),
  },
  {
    header: "Ghi chú",
    inCard: "full",
    cell: ({ needsReview, replacedMeterUsage }) =>
      (needsReview || replacedMeterUsage > 0) && (
        <span className="flex flex-wrap gap-1">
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
  const readings = await listReadings(
    getDatabase(),
    { month: period, year: period.slice(0, 4), all: undefined }[filter],
  );
  const shown = readings.filter((reading) =>
    matches(search, reading.roomNumber, formatPeriod(reading.period)),
  );
  return (
    <>
      <PageHeader
        icon={Zap}
        title="Chỉ số điện"
        description="Số điện đã chốt hàng tháng của các phòng. Số mới được nhập khi lập hóa đơn."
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
