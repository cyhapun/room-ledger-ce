import { HandCoins } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getDatabase } from "@/db/client";
import { lastIndex } from "@/domain/billing/queries";
import { findContract } from "@/domain/contracts/service";
import { canWrite, requireUser } from "@/lib/auth/session";
import { today } from "@/lib/dates";
import { settle } from "./actions";
import { MAX_CHARGES } from "./read-form";
import { SettleForm } from "./settle-form";

export default async function SettlePage({
  params,
}: PageProps<"/contracts/[id]/settle">) {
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
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        icon={HandCoins}
        back={{ href: `/contracts/${id}`, label: "Hợp đồng" }}
        title={`Thanh lý phòng ${contract.roomNumber}`}
        description={contract.tenants[0]?.fullName}
      />
      <Card>
        <CardContent>
          <SettleForm
            action={settle.bind(null, id)}
            contractId={id}
            deposit={contract.deposit}
            previousIndex={await lastIndex(getDatabase(), contract)}
            day={today()}
            maxCharges={MAX_CHARGES}
          />
        </CardContent>
      </Card>
    </div>
  );
}
