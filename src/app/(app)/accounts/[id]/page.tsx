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
    <>
      <PageHeader
        icon={ShieldUser}
        title={`Tài khoản ${account.username}`}
        description={
          account.locked
            ? "Đang khóa. Đặt mật khẩu mới để dùng lại."
            : undefined
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <UserRound aria-hidden />
              <h2>Tên và quyền</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AccountForm
              action={changeAccount.bind(null, id)}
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
              action={changePassword.bind(null, id)}
              hint={`Ít nhất ${PASSWORD_MIN} ký tự. Tài khoản sẽ phải đăng nhập lại trên mọi thiết bị.`}
            />
          </CardContent>
        </Card>
      </div>
      {!account.locked && (
        <ConfirmButton
          action={lock.bind(null, id)}
          label="Khóa tài khoản này"
          question="Tài khoản sẽ bị đăng xuất và không đăng nhập được nữa, tới khi bạn đặt mật khẩu mới."
          confirmLabel="Khóa"
        />
      )}
    </>
  );
}
