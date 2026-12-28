import Link from "next/link";
import { ConfirmButton } from "@/components/form";
import { Person } from "@/components/list-parts";
import type { ContractSummary } from "@/domain/contracts/queries";
import { removePerson } from "./actions";
import { AddPersonButton } from "./add-person-button";

/** Everyone living in the room, starting with who signed the contract. */
export function People({
  contract,
  editable,
}: {
  contract: ContractSummary;
  editable: boolean;
}) {
  const changeable = editable && contract.endedOn === null;
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {contract.tenants.map((tenant) => (
          <li
            key={tenant.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <Link
              href={`/tenants/${tenant.id}`}
              className="block hover:text-primary"
            >
              <Person name={tenant.fullName}>
                <span className="text-muted-foreground text-xs">
                  {tenant.isPrimary
                    ? "Đứng tên hợp đồng"
                    : (tenant.relation ?? "Ở cùng")}
                </span>
              </Person>
            </Link>
            {changeable && !tenant.isPrimary && (
              <ConfirmButton
                action={removePerson.bind(null, contract.id, tenant.id)}
                label="Đã chuyển đi"
                question={`${tenant.fullName} không còn ở phòng này? Thông tin vẫn được giữ trong danh sách khách.`}
                confirmLabel="Đã chuyển đi"
                size="sm"
              />
            )}
          </li>
        ))}
      </ul>
      {changeable && (
        <AddPersonButton
          contractId={contract.id}
          roomNumber={contract.roomNumber}
        />
      )}
    </div>
  );
}
