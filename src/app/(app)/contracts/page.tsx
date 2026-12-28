import {
  BellRing,
  CalendarPlus,
  CalendarX,
  Eye,
  FileSignature,
  FileText,
  HandCoins,
  Pencil,
  Plus,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import {
  ActionLink,
  Notice,
  Person,
  RoomTag,
  Toolbar,
} from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { getDatabase } from "@/db/client";
import { contractsToBill, debtByContract } from "@/domain/billing/overview";
import { periodOf } from "@/domain/billing/period";
import {
  type ContractSummary,
  listContracts,
} from "@/domain/contracts/queries";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { matches, searchText } from "@/lib/search";
import { cn } from "@/lib/utils";
import { ContractStatus } from "./status";

const FILTERS = [
  { value: "active", label: "Còn hiệu lực" },
  { value: "ended", label: "Đã kết thúc" },
] as const;

/** How many rooms the reminder names before it only counts them. */
const NAMED_ROOMS = 3;

function columns(
  day: string,
  debts: Map<string, number>,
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
      header: "Tiền cọc",
      align: "right",
      cell: ({ deposit }) => (
        <span className="tabular-nums">{formatMoney(deposit)}</span>
      ),
    },
    {
      header: "Còn nợ",
      align: "right",
      cell: ({ id }) =>
        debts.has(id) && (
          <span className="font-bold text-red-700 tabular-nums">
            {formatMoney(debts.get(id) ?? 0)}
          </span>
        ),
    },
    {
      header: "Tình trạng",
      align: "center",
      inCard: "corner",
      cell: (contract) => <ContractStatus contract={contract} day={day} />,
    },
    {
      header: "Thời hạn",
      cell: ({ startDate, endedOn, plannedEndDate }) => {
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
          </span>
        );
      },
    },
  ];
}

function Actions({
  contract,
  editable,
}: {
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
          <ActionLink
            href={`${href}/edit`}
            icon={Pencil}
            label="Sửa"
            subject={subject}
          />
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

async function Summary({ active }: { active: ContractSummary[] }) {
  const day = today();
  const toBill = await contractsToBill(getDatabase(), periodOf(day));
  const people = new Set(
    active.flatMap(({ tenants }) => tenants.map(({ id }) => id)),
  );
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Notice icon={FileText} title="Tổng quan hiện tại" tone="blue">
        <p>
          Đang có hợp đồng: <strong>{active.length}</strong> phòng,{" "}
          <strong>{people.size}</strong> người thuê.
        </p>
      </Notice>
      {toBill.length > 0 && (
        <Notice
          icon={BellRing}
          title={`Có ${toBill.length} phòng cần lập hóa đơn`}
          tone="yellow"
        >
          <ul className="mt-1 space-y-1">
            {toBill.slice(0, NAMED_ROOMS).map(({ contract, dueOn }) => (
              <li key={contract.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  Phòng {contract.roomNumber}, {contract.tenants[0]?.fullName}
                </span>
                <strong
                  className={cn(
                    "shrink-0 tabular-nums",
                    dueOn <= day && "text-red-700",
                  )}
                >
                  {dueOn < day ? "Quá hạn" : "Tới hạn"}{" "}
                  {formatDate(dueOn).slice(0, 5)}
                </strong>
              </li>
            ))}
          </ul>
          {toBill.length > NAMED_ROOMS && (
            <Link
              href="/invoices"
              className="inline-block py-2 font-semibold underline"
            >
              Xem tất cả
            </Link>
          )}
        </Notice>
      )}
    </div>
  );
}

export default async function ContractsPage({
  searchParams,
}: PageProps<"/contracts">) {
  const editable = canWrite(await requireUser());
  const { status, q } = await searchParams;
  const search = searchText(q);
  const filter = status === "ended" ? "ended" : "active";
  const [contracts, debts] = await Promise.all([
    listContracts(getDatabase(), { ended: filter === "ended" }),
    debtByContract(getDatabase()),
  ]);
  const shown = contracts.filter(({ roomNumber, tenants }) =>
    matches(search, roomNumber, ...tenants.map(({ fullName }) => fullName)),
  );

  return (
    <>
      <PageHeader
        icon={FileSignature}
        title="Quản lý hợp đồng"
        description="Theo dõi thời hạn và các thông tin thỏa thuận thuê phòng"
      >
        {editable && (
          <LinkButton href="/contracts/new">
            <Plus aria-hidden /> Tạo hợp đồng
          </LinkButton>
        )}
      </PageHeader>
      {filter === "active" && <Summary active={contracts} />}
      <Toolbar>
        <FilterLinks
          path="/contracts"
          filters={FILTERS}
          current={filter}
          keep={search ? { q: search } : {}}
        />
        <SearchBox placeholder="Tìm khách thuê, phòng..." />
      </Toolbar>
      <DataTable
        rows={shown}
        columns={columns(today(), debts)}
        empty="Không có hợp đồng nào."
        actions={(contract) => (
          <Actions contract={contract} editable={editable} />
        )}
      />
    </>
  );
}
