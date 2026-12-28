import { KeyRound, ShieldUser, UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { listAccounts, PASSWORD_MIN } from "@/domain/accounts/service";
import { requireAdministrator } from "@/lib/auth/session";
import { AccountForm, PasswordForm } from "../account-form";
import { changeAccount, changePassword, lock } from "../actions";

export default async function AccountPage({
  params,
}: PageProps<"/accounts/[id]">) {
  await requireAdministrator();
  const { id } = await params;
  const account = (await listAccounts(getDatabase())).find(
    (row) => row.id === id,
  );
  if (!account) {
    notFound();
  }
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={ShieldUser}
        back={{ href: "/accounts", label: "Tài khoản" }}
        title={`Tài khoản ${account.username}`}
        description={
          account.locked
            ? "Đang khóa. Đặt mật khẩu mới để dùng lại."
            : undefined
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>
            <UserRound aria-hidden />
            <h2>Tên và quyền</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AccountForm
            key={account.version}
            action={changeAccount.bind(null, id, account.version)}
            account={account}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <KeyRound aria-hidden />
            <h2>Đặt mật khẩu mới</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordForm
            action={changePassword.bind(null, id, account.version)}
            hint={`Ít nhất ${PASSWORD_MIN} ký tự. Tài khoản sẽ phải đăng nhập lại trên mọi thiết bị.`}
          />
        </CardContent>
      </Card>
      {!account.locked && (
        <ConfirmButton
          action={lock.bind(null, id, account.version)}
          label="Khóa tài khoản này"
          question={`Khóa tài khoản ${account.username}? Tài khoản sẽ bị đăng xuất trên mọi thiết bị cho tới khi bạn đặt mật khẩu mới.`}
          confirmLabel="Khóa"
        />
      )}
    </div>
  );
}
