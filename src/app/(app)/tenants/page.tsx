import { Eye, House, Phone, UserPlus, Users } from "lucide-react";
import { type Column, DataTable } from "@/components/data-table";
import { FilterLinks } from "@/components/filter-links";
import { LinkButton } from "@/components/link-button";
import { ActionLink, Person, Toolbar } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { getDatabase } from "@/db/client";
import { listTenants } from "@/domain/tenants/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { privateSearch } from "@/lib/private-search";
import { matches } from "@/lib/search";
import { getVault } from "@/lib/vault";

const FILTERS = [
  { value: "renting", label: "Đang thuê" },
  { value: "all", label: "Tất cả" },
  { value: "idle", label: "Không thuê" },
  { value: "archived", label: "Đã ẩn" },
] as const;

type Tenant = Awaited<ReturnType<typeof listTenants>>[number];

const COLUMNS: Column<Tenant>[] = [
  {
    header: "Họ tên",
    cell: (tenant) => <Person name={tenant.fullName} />,
  },
  {
    header: "Liên hệ",
    cell: ({ phone }) =>
      phone && (
        <span className="inline-flex items-center gap-2 text-muted-foreground tabular-nums">
          <Phone className="size-3.5" aria-hidden />
          {phone}
        </span>
      ),
  },
  {
    header: "Giới tính",
    align: "center",
    cell: ({ gender }) => gender,
  },
  {
    header: "Năm sinh",
    align: "center",
    cell: ({ birthYear }) => birthYear,
  },
  {
    header: "CCCD",
    cell: ({ nationalId }) =>
      nationalId && (
        <span className="font-medium tabular-nums tracking-wide">
          {nationalId}
        </span>
      ),
  },
  {
    header: "Tình trạng",
    align: "center",
    inCard: "corner",
    cell: (tenant) => (
      <span className="flex flex-wrap gap-1">
        {tenant.rooms.length > 0 ? (
          <Badge variant="warning">
            <House aria-hidden />
            Phòng {tenant.rooms.join(", ")}
          </Badge>
        ) : (
          <Badge variant="muted">Không thuê</Badge>
        )}
        {tenant.needsReview && (
          <Badge variant="destructive">Cần kiểm tra</Badge>
        )}
      </span>
    ),
  },
];

export default async function TenantsPage({
  searchParams,
}: PageProps<"/tenants">) {
  const user = await requireUser();
  const { status, q } = await searchParams;
  const search = privateSearch(user.sessionId).read(q);
  const filter =
    FILTERS.find(({ value }) => value === status)?.value ?? "renting";
  const tenants = await listTenants(getDatabase(), getVault(), {
    archived: filter === "archived",
  });
  const shown = tenants.filter(
    ({ fullName, rooms }) =>
      (filter === "all" ||
        filter === "archived" ||
        (filter === "renting") === rooms.length > 0) &&
      matches(search, fullName, ...rooms),
  );

  return (
    <>
      <PageHeader
        icon={Users}
        title="Khách thuê"
        description="Quản lý thông tin liên hệ và giấy tờ của khách thuê"
      >
        {canWrite(user) && (
          <LinkButton href="/tenants/new">
            <UserPlus aria-hidden /> Thêm khách thuê
          </LinkButton>
        )}
      </PageHeader>
      <Toolbar>
        <FilterLinks
          path="/tenants"
          filters={FILTERS}
          current={filter}
          keep={search && typeof q === "string" ? { q } : {}}
        />
        <SearchBox current={search} placeholder="Tìm tên, phòng..." />
      </Toolbar>
      <DataTable
        rows={shown}
        columns={COLUMNS}
        empty="Không có khách nào."
        actions={(tenant) => (
          <ActionLink
            href={`/tenants/${tenant.id}`}
            icon={Eye}
            label="Xem"
            subject={tenant.fullName}
          />
        )}
      />
    </>
  );
}
