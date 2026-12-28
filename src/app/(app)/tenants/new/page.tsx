import { UserPlus } from "lucide-react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { canWrite, requireUser } from "@/lib/auth/session";
import { saveTenant } from "../actions";
import { TenantForm } from "../tenant-form";

export default async function NewTenantPage() {
  if (!canWrite(await requireUser())) {
    redirect("/tenants");
  }
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={UserPlus}
        back={{ href: "/tenants", label: "Khách thuê" }}
        title="Thêm khách thuê"
      />
      <Card>
        <CardContent>
          <TenantForm action={saveTenant.bind(null, null)} />
        </CardContent>
      </Card>
    </div>
  );
}
