import {
  CalendarPlus,
  CalendarX,
  Eye,
  FileSignature,
  HandCoins,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
} from "lucide-react";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { ActionLink, Person, RoomTag, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { depositShortfall } from "@/domain/billing/calculate";
import type { PaymentStatus } from "@/domain/billing/payment-status";
import { formatPeriod } from "@/domain/billing/period";
import { suggestedRenewalEnd } from "@/domain/contracts/defaults";
import type { ContractSummary } from "@/domain/contracts/queries";
import {
  contractsToRenew,
  isExpiring,
  isPastEnd,
} from "@/domain/contracts/terms";
import { canWrite, requireUser } from "@/lib/auth/session";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { privateSearch } from "@/lib/private-search";
import { ContractsToRenew } from "./contracts-to-renew";
import { contractListData } from "./list-data";
import { RenewButton } from "./renew-button";
import { PaymentBadge, TermBadges } from "./status";

const FILTERS = [
  { value: "active", label: "Đang thuê" },
  { value: "ended", label: "Đã kết thúc" },
] as const;

function columns(
  day: string,
  statuses: Map<string, PaymentStatus>,
  electricity: Awaited<ReturnType<typeof contractListData>>["electricity"],
): Column<ContractSummary>[] {
  return [
    {
      header: "Khách thuê",
      cell: ({ tenants, roomNumber }) => (
        <Person name={tenants[0]?.fullName ?? "Chưa rõ khách thuê"}>
          <Badge variant="outline" className="mt-1 xl:hidden">
            Phòng {roomNumber}
          </Badge>
          {tenants.length > 1 && (
            <p className="whitespace-normal text-muted-foreground text-xs">
              Ở cùng:{" "}
              {tenants
                .slice(1)
                .map(({ fullName }) => fullName)
                .join(", ")}
            </p>
          )}
        </Person>
      ),
    },
    {
      header: "Phòng",
      align: "center",
      inCard: "hidden",
      cell: ({ roomNumber }) => <RoomTag number={roomNumber} />,
    },
    {
      header: "Tiền thuê",
      align: "right",
      cell: ({ rent }) => (
        <span className="font-semibold tabular-nums">{formatMoney(rent)}</span>
      ),
    },
    {
      header: "Cọc đã nhận",
      align: "right",
      cell: (contract) => (
        <span className="tabular-nums">
          {formatMoney(contract.deposit)}
          {!contract.endedOn && depositShortfall(contract) > 0 && (
            <span className="block text-sm text-amber-700 dark:text-amber-300">
              Thiếu {formatMoney(depositShortfall(contract))}
            </span>
          )}
        </span>
      ),
    },
    {
      header: "Chỉ số điện tháng trước",
      align: "right",
      cell: ({ id }) => {
        const reading = electricity.get(id);
        return (
          <span className="tabular-nums">
            {reading ? formatNumber(reading.index) : "—"}
          </span>
        );
      },
    },
    {
      header: "Tiêu thụ tháng trước",
      align: "right",
      cell: ({ id }) => {
        const reading = electricity.get(id);
        return (
          <span className="tabular-nums">
            {reading ? `${formatNumber(reading.usage)} kWh` : "—"}
          </span>
        );
      },
    },
    {
      header: "Tình trạng",
      align: "center",
      inCard: "corner",
      cell: ({ id }) => {
        const status = statuses.get(id);
        return status && <PaymentBadge status={status} />;
      },
    },
    {
      header: "Thời hạn",
      cell: (contract) => {
        const { startDate, endedOn, plannedEndDate } = contract;
        const end = endedOn ?? plannedEndDate;
        return (
          <span className="space-y-1 font-semibold text-xs tabular-nums">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <CalendarPlus className="size-3.5" aria-hidden />
              <span className="sr-only">Bắt đầu </span>
              {formatDate(startDate)}
            </span>
            {end && (
              <span className="flex items-center gap-1.5 text-red-700">
                <CalendarX className="size-3.5" aria-hidden />
                <span className="sr-only">Kết thúc </span>
                {formatDate(end)}
              </span>
            )}
            <TermBadges contract={contract} day={day} />
          </span>
        );
      },
    },
  ];
}

function Actions({
  contract,
  day,
  editable,
}: {
  day: string;
  contract: ContractSummary;
  editable: boolean;
}) {
  const href = `/contracts/${contract.id}`;
  const subject = `hợp đồng phòng ${contract.roomNumber}`;
  return (
    <>
      <ActionLink href={href} icon={Eye} label="Xem" subject={subject} />
      {editable && !contract.endedOn && (
        <>
          {isPastEnd(contract, day) || isExpiring(contract, day) ? (
            <RenewButton
              contractId={contract.id}
              roomNumber={contract.roomNumber}
              currentEnd={contract.plannedEndDate}
              suggestedEnd={suggestedRenewalEnd(contract.plannedEndDate, day)}
              inList
            />
          ) : (
            <ActionLink
              href={`${href}/edit`}
              icon={Pencil}
              label="Sửa"
              subject={subject}
            />
          )}
          <ActionLink
            href={`${href}/bill`}
            icon={ReceiptText}
            label="Lập hóa đơn"
            shortLabel="Hóa đơn"
            subject={subject}
            tone="green"
          />
          <ActionLink
            href={`${href}/settle`}
            icon={HandCoins}
            label="Thanh lý"
            subject={subject}
            tone="yellow"
          />
        </>
      )}
    </>
  );
}

export default async function ContractsPage({
  searchParams,
}: PageProps<"/contracts">) {
  const user = await requireUser();
  const editable = canWrite(user);
  const { status, q } = await searchParams;
  const search = privateSearch(user.sessionId).read(q);
  const filter = status === "ended" ? "ended" : "active";
  const { contracts, shown, statuses, electricity, day, previousMonth } =
    await contractListData(user, filter === "ended", search);
  const imageQuery = new URLSearchParams({ status: filter });
  if (search && typeof q === "string") imageQuery.set("q", q);

  return (
    <>
      <PageHeader
        icon={FileSignature}
        title="Quản lý hợp đồng"
        description="Theo dõi thời hạn và các thông tin thỏa thuận thuê phòng"
      >
        {shown.length > 0 && (
          <LinkButton
            href={`/contracts/image?${imageQuery}`}
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
            variant="outline"
          >
            <Printer aria-hidden /> In danh sách (ảnh)
          </LinkButton>
        )}
        {editable && (
          <LinkButton href="/contracts/new">
            <Plus aria-hidden /> Tạo hợp đồng
          </LinkButton>
        )}
      </PageHeader>
      <ContractsToRenew
        contracts={contractsToRenew(contracts, day)}
        day={day}
        editable={editable}
        aboveList
      />
      <Toolbar>
        <FilterLinks
          path="/contracts"
          filters={FILTERS}
          current={filter}
          keep={search && typeof q === "string" ? { q } : {}}
        />
        <SearchBox current={search} placeholder="Tìm khách thuê, phòng..." />
      </Toolbar>
      <p className="text-muted-foreground text-sm">
        Số điện tháng trước · {formatPeriod(previousMonth)}
      </p>
      <DataTable
        rows={shown}
        columns={columns(day, statuses, electricity)}
        empty="Không có hợp đồng nào."
        actions={(contract) => (
          <Actions contract={contract} day={day} editable={editable} />
        )}
      />
    </>
  );
}
