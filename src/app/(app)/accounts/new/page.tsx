import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { PASSWORD_MIN } from "@/domain/accounts/service";
import { requireAdministrator } from "@/lib/auth/session";
import { AccountForm } from "../account-form";
import { addAccount } from "../actions";

export default async function NewAccountPage() {
  await requireAdministrator();
  return (
    <>
      <PageHeader icon={UserPlus} title="Thêm tài khoản" />
      <Card className="max-w-lg">
        <CardContent>
          <AccountForm
            action={addAccount}
            passwordHint={`Ít nhất ${PASSWORD_MIN} ký tự`}
          />
        </CardContent>
      </Card>
    </>
  );
}
