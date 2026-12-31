import {
  ChevronRight,
  FileSignature,
  IdCard,
  Plus,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Notice } from "@/components/list-parts";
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
      <PageHeader
        icon={UserRound}
        back={{ href: "/tenants", label: "Khách thuê" }}
        title={tenant.fullName}
      >
        {editable && !tenant.archived && (
          <LinkButton href={`/contracts/new?tenant=${tenant.id}`}>
            <Plus aria-hidden /> Tạo hợp đồng
          </LinkButton>
        )}
      </PageHeader>
      {tenant.needsReview && (
        <Notice
          icon={TriangleAlert}
          title="Dữ liệu cũ có điểm bất thường"
          tone="red"
        >
          <p>Hãy kiểm tra lại các thông tin của khách này.</p>
        </Notice>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        {editable && (
          <Card>
            <CardHeader>
              <CardTitle>
                <UserRound aria-hidden /> Thông tin
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TenantForm
                key={tenant.version}
                action={saveTenant.bind(null, {
                  id: tenant.id,
                  version: tenant.version,
                })}
                tenant={tenant}
              />
            </CardContent>
          </Card>
        )}
        <div className="order-first space-y-5 lg:order-none">
          <Card id="contact">
            <CardHeader>
              <CardTitle>
                <IdCard aria-hidden /> Giấy tờ và liên hệ
              </CardTitle>
            </CardHeader>
            <CardContent>
              {editable ? (
                <TenantNumbers
                  key={tenant.version}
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
              <CardTitle>
                <FileSignature aria-hidden /> Hợp đồng
              </CardTitle>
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
                        className="group flex items-center justify-between gap-2 py-1"
                      >
                        <span>
                          <span className="block font-semibold text-primary group-hover:underline">
                            Phòng {contract.roomNumber}
                          </span>
                          <span className="text-muted-foreground">
                            Từ {formatDate(contract.startDate)}
                            {contract.endedOn &&
                              ` tới ${formatDate(contract.endedOn)}`}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-5 text-muted-foreground"
                          aria-hidden
                        />
                      </Link>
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
          action={archiveTenant.bind(
            null,
            tenant.id,
            tenant.version,
            !tenant.archived,
          )}
          label={tenant.archived ? "Hiện lại khách này" : "Ẩn khách này"}
          question={
            tenant.archived
              ? `Đưa ${tenant.fullName} trở lại danh sách?`
              : `Ẩn ${tenant.fullName} khỏi danh sách? Hợp đồng và hóa đơn cũ vẫn được giữ.`
          }
          confirmLabel={tenant.archived ? "Hiện lại" : "Ẩn"}
        />
      )}
    </>
  );
}
