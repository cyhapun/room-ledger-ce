import { Crown, Eye, Lock, Pencil, ShieldUser, UserPlus } from "lucide-react";
import { type Column, DataTable } from "@/components/data-table";
import { LinkButton } from "@/components/link-button";
import { ActionLink, Person } from "@/components/list-parts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { getDatabase } from "@/db/client";
import { listAccounts } from "@/domain/accounts/service";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { requireAdministrator } from "@/lib/auth/session";
import { vietnamDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";

type Account = Awaited<ReturnType<typeof listAccounts>>[number];

const ROLE_ICONS = { admin: Crown, manager: Pencil, user: Eye };

function columns(ownId: string): Column<Account>[] {
  return [
    {
      header: "Tên đăng nhập",
      cell: ({ id, username }) => (
        <Person name={username}>
          {id === ownId && (
            <span className="text-muted-foreground text-xs">
              Tài khoản của bạn
            </span>
          )}
        </Person>
      ),
    },
    {
      header: "Quyền",
      align: "center",
      cell: ({ role }) => {
        const Icon = ROLE_ICONS[role];
        return (
          <Badge variant={role === "user" ? "muted" : "secondary"}>
            <Icon aria-hidden />
            {ROLE_LABELS[role]}
          </Badge>
        );
      },
    },
    {
      header: "Tình trạng",
      align: "center",
      inCard: "corner",
      cell: ({ locked }) =>
        locked ? (
          <Badge variant="destructive">
            <Lock aria-hidden />
            Đã khóa
          </Badge>
        ) : (
          <Badge variant="success">Đang dùng</Badge>
        ),
    },
    {
      header: "Ngày tạo",
      align: "center",
      cell: ({ createdAt }) => formatDate(vietnamDate(createdAt)),
    },
  ];
}

export default async function AccountsPage() {
  const user = await requireAdministrator();
  const accounts = await listAccounts(getDatabase());
  return (
    <>
      <PageHeader
        icon={ShieldUser}
        title="Quản lý tài khoản"
        description="Ai được đăng nhập và được làm gì"
      >
        <LinkButton href="/accounts/new">
          <UserPlus aria-hidden /> Thêm tài khoản
        </LinkButton>
      </PageHeader>
      <DataTable
        rows={accounts}
        columns={columns(user.id)}
        empty="Chưa có tài khoản nào."
        actions={({ id, username }) => (
          <ActionLink
            href={`/accounts/${id}`}
            icon={Pencil}
            label="Sửa"
            subject={`tài khoản ${username}`}
          />
        )}
      />
    </>
  );
}
