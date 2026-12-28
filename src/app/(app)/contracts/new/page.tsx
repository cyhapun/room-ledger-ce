import { FileSignature, UserPlus } from "lucide-react";
import { redirect } from "next/navigation";
import { LinkButton } from "@/components/link-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { addContract } from "../actions";
import { ContractForm } from "../contract-form";
import { contractOptions } from "../options";

export default async function NewContractPage({
  searchParams,
}: PageProps<"/contracts/new">) {
  if (!canWrite(await requireUser())) {
    redirect("/contracts");
  }
  const { room, tenant } = await searchParams;
  const { rooms, tenants } = await contractOptions();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={FileSignature}
        back={{ href: "/contracts", label: "Hợp đồng" }}
        title="Tạo hợp đồng"
      >
        <LinkButton href="/tenants/new" variant="outline">
          <UserPlus aria-hidden /> Thêm khách thuê
        </LinkButton>
      </PageHeader>
      <Card>
        <CardContent>
          <ContractForm
            action={addContract}
            rooms={rooms}
            tenants={tenants}
            initial={{
              roomId: rooms.find(({ id }) => id === room)?.id ?? "",
              tenants: tenants.filter(({ id }) => id === tenant),
              startDate: today(),
              plannedEndDate: null,
            }}
            cancelHref="/contracts"
          />
        </CardContent>
      </Card>
    </div>
  );
}
