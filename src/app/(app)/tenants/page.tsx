import { FilterLinks } from "@/components/filter-links";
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
import { listTenants } from "@/domain/tenants/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";

const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "renting", label: "Đang thuê" },
  { value: "idle", label: "Không thuê" },
  { value: "archived", label: "Đã ẩn" },
] as const;

type Tenant = Awaited<ReturnType<typeof listTenants>>[number];

function Status({ tenant }: { tenant: Tenant }) {
  return (
    <span className="flex flex-wrap gap-1">
      {tenant.rooms.length > 0 ? (
        <Badge>Phòng {tenant.rooms.join(", ")}</Badge>
      ) : (
        <Badge variant="outline">Không thuê</Badge>
      )}
      {tenant.needsReview && <Badge variant="destructive">Cần kiểm tra</Badge>}
    </span>
  );
}

function OpenLink({ tenant }: { tenant: Tenant }) {
  return (
    <LinkButton
      href={`/tenants/${tenant.id}`}
      aria-label={`Xem ${tenant.fullName}`}
      variant="outline"
      size="sm"
    >
      Xem
    </LinkButton>
  );
}

export default async function TenantsPage({
  searchParams,
}: PageProps<"/tenants">) {
  const user = await requireUser();
  const { status } = await searchParams;
  const filter = FILTERS.find(({ value }) => value === status)?.value ?? "all";
  const tenants = await listTenants(getDatabase(), getVault(), {
    archived: filter === "archived",
  });
  const shown = tenants.filter(
    ({ rooms }) =>
      filter === "all" ||
      filter === "archived" ||
      (filter === "renting") === rooms.length > 0,
  );

  return (
    <>
      <PageHeader title="Khách thuê">
        {canWrite(user) && (
          <LinkButton href="/tenants/new">Thêm khách</LinkButton>
        )}
      </PageHeader>
      <FilterLinks path="/tenants" filters={FILTERS} current={filter} />
      {shown.length === 0 ? (
        <p className="text-muted-foreground">Không có khách nào.</p>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {shown.map((tenant) => (
              <li key={tenant.id}>
                <Card className="gap-2 px-4">
                  <h2 className="font-semibold text-lg">{tenant.fullName}</h2>
                  <Status tenant={tenant} />
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-muted-foreground text-sm">
                      Điện thoại: {tenant.phone ?? "chưa có"}
                      <br />
                      CCCD: {tenant.nationalId ?? "chưa có"}
                    </p>
                    <OpenLink tenant={tenant} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Card className="hidden py-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Họ tên</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead>Điện thoại</TableHead>
                  <TableHead>CCCD</TableHead>
                  <TableHead>Giới tính</TableHead>
                  <TableHead>Năm sinh</TableHead>
                  <TableHead>
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((tenant) => (
                  <TableRow key={tenant.id}>
                    <TableCell className="font-semibold">
                      {tenant.fullName}
                    </TableCell>
                    <TableCell>
                      <Status tenant={tenant} />
                    </TableCell>
                    <TableCell>{tenant.phone}</TableCell>
                    <TableCell>{tenant.nationalId}</TableCell>
                    <TableCell>{tenant.gender}</TableCell>
                    <TableCell>{tenant.birthYear}</TableCell>
                    <TableCell className="text-right">
                      <OpenLink tenant={tenant} />
                    </TableCell>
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
