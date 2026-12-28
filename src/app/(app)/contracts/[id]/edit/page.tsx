import { FileSignature } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { findContract } from "@/domain/contracts/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { changeContract } from "../../actions";
import { ContractForm } from "../../contract-form";
import { contractOptions } from "../../options";

export default async function EditContractPage({
  params,
}: PageProps<"/contracts/[id]/edit">) {
  const { id } = await params;
  if (!canWrite(await requireUser())) {
    redirect(`/contracts/${id}`);
  }
  const contract = await findContract(getDatabase(), id);
  if (!contract) {
    notFound();
  }
  if (contract.endedOn) {
    redirect(`/contracts/${id}`);
  }
  const { rooms, tenants } = await contractOptions();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={FileSignature}
        back={{ href: `/contracts/${id}`, label: "Hợp đồng" }}
        title={`Sửa hợp đồng phòng ${contract.roomNumber}`}
      />
      <Card>
        <CardContent>
          <ContractForm
            key={contract.version}
            action={changeContract.bind(null, id, contract.version)}
            rooms={rooms}
            tenants={tenants}
            initial={contract}
            billed={contract.billed}
            cancelHref={`/contracts/${id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
