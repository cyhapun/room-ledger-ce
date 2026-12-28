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
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={UserPlus}
        back={{ href: "/accounts", label: "Tài khoản" }}
        title="Thêm tài khoản"
      />
      <Card>
        <CardContent>
          <AccountForm
            action={addAccount}
            passwordHint={`Ít nhất ${PASSWORD_MIN} ký tự`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
