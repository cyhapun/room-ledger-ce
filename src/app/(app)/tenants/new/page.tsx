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
    <>
      <PageHeader icon={UserPlus} title="Thêm khách thuê" />
      <Card className="max-w-2xl">
        <CardContent>
          <TenantForm action={saveTenant.bind(null, null)} />
        </CardContent>
      </Card>
    </>
  );
}
