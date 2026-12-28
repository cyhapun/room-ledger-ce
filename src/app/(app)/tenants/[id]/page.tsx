import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { tenantContracts } from "@/domain/contracts/queries";
import { findTenant } from "@/domain/tenants/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getVault } from "@/lib/vault";
import { archiveTenant, saveTenant } from "../actions";
import { TenantNumbers } from "../numbers";
import { TenantForm } from "../tenant-form";

export default async function TenantPage({
  params,
}: PageProps<"/tenants/[id]">) {
  const user = await requireUser();
  const tenant = await findTenant(getDatabase(), getVault(), (await params).id);
  if (!tenant) {
    notFound();
  }
  const contracts = await tenantContracts(getDatabase(), tenant.id);
  const editable = canWrite(user);
  return (
    <>
      <PageHeader title={tenant.fullName}>
        {editable && !tenant.archived && (
          <LinkButton href={`/contracts/new?tenant=${tenant.id}`}>
            Lập hợp đồng
          </LinkButton>
        )}
      </PageHeader>
      {tenant.needsReview && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm">
          Dữ liệu cũ của khách này có điểm bất thường. Hãy kiểm tra lại các
          thông tin.
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        {editable && (
          <Card>
            <CardHeader>
              <CardTitle>Thông tin</CardTitle>
            </CardHeader>
            <CardContent>
              <TenantForm
                action={saveTenant.bind(null, tenant.id)}
                tenant={tenant}
              />
            </CardContent>
          </Card>
        )}
        <div className="order-first space-y-5 lg:order-none">
          <Card>
            <CardHeader>
              <CardTitle>Giấy tờ và liên hệ</CardTitle>
            </CardHeader>
            <CardContent>
              {editable ? (
                <TenantNumbers
                  tenantId={tenant.id}
                  masked={{
                    nationalId: tenant.nationalId,
                    phone: tenant.phone,
                  }}
                />
              ) : (
                <p>
                  CCCD: {tenant.nationalId ?? "chưa có"}
                  <br />
                  Điện thoại: {tenant.phone ?? "chưa có"}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Hợp đồng</CardTitle>
            </CardHeader>
            <CardContent>
              {contracts.length === 0 ? (
                <p className="text-muted-foreground">Chưa có hợp đồng.</p>
              ) : (
                <ul className="space-y-2">
                  {contracts.map((contract) => (
                    <li key={contract.id}>
                      <Link
                        href={`/contracts/${contract.id}`}
                        className="text-primary underline"
                      >
                        Phòng {contract.roomNumber}
                      </Link>
                      <span className="block text-muted-foreground text-sm">
                        Từ {formatDate(contract.startDate)}
                        {contract.endedOn &&
                          ` tới ${formatDate(contract.endedOn)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      {editable && (
        <ConfirmButton
          action={archiveTenant.bind(null, tenant.id, !tenant.archived)}
          label={tenant.archived ? "Hiện lại khách này" : "Ẩn khách này"}
          question={
            tenant.archived
              ? "Đưa khách trở lại danh sách?"
              : "Khách sẽ không còn trong danh sách. Hợp đồng và hóa đơn cũ vẫn được giữ."
          }
          confirmLabel={tenant.archived ? "Hiện lại" : "Ẩn"}
        />
      )}
    </>
  );
}
