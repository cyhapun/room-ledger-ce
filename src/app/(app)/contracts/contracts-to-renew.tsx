import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { RoomTag } from "@/components/list-parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { daysBetween } from "@/domain/billing/payment-status";
import { suggestedRenewalEnd } from "@/domain/contracts/defaults";
import type { ContractSummary } from "@/domain/contracts/queries";
import { isPastEnd } from "@/domain/contracts/terms";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RenewButton } from "./renew-button";

/** How many contracts are listed before the rest is only counted. */
const LISTED = 6;

function endLabel(end: string, day: string) {
  const days = daysBetween(day, end);
  if (days < 0) {
    return `Đã hết hạn ${formatDate(end)}`;
  }
  return `Hết hạn ${formatDate(end)}, ${days === 0 ? "hôm nay" : `còn ${days} ngày`}`;
}

/** The reminder of contracts at or past their agreed end. */
export function ContractsToRenew({
  contracts,
  day,
  editable,
  aboveList = false,
}: {
  contracts: ContractSummary[];
  day: string;
  editable: boolean;
  /** The list with the rest is on the same page. */
  aboveList?: boolean;
}) {
  if (contracts.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CalendarClock aria-hidden />
          <h2>Hợp đồng sắp và đã hết hạn ({contracts.length})</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 sm:grid-cols-2 md:gap-3 xl:grid-cols-3">
          {contracts.slice(0, LISTED).map((contract) => {
            const past = isPastEnd(contract, day);
            return (
              <li
                key={contract.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border border-l-4 bg-muted p-2.5",
                  past ? "border-l-red-500" : "border-l-amber-400",
                )}
              >
                <RoomTag number={contract.roomNumber} />
                <Link
                  href={`/contracts/${contract.id}`}
                  className="min-w-0 flex-1 hover:text-primary"
                >
                  <span className="block font-semibold">
                    {contract.tenants[0]?.fullName ?? "Chưa rõ khách thuê"}
                  </span>
                  <span
                    className={cn(
                      "block text-xs",
                      past ? "text-red-700" : "text-amber-800",
                    )}
                  >
                    {contract.plannedEndDate &&
                      endLabel(contract.plannedEndDate, day)}
                  </span>
                </Link>
                {editable && (
                  <RenewButton
                    contractId={contract.id}
                    roomNumber={contract.roomNumber}
                    currentEnd={contract.plannedEndDate}
                    suggestedEnd={suggestedRenewalEnd(
                      contract.plannedEndDate,
                      day,
                    )}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {contracts.length > LISTED && (
          <p className="mt-3 text-muted-foreground text-sm">
            Còn {contracts.length - LISTED} phòng nữa trong{" "}
            {aboveList ? (
              "danh sách bên dưới"
            ) : (
              <Link
                href="/contracts"
                className="font-semibold text-primary hover:underline"
              >
                danh sách hợp đồng
              </Link>
            )}
            .
          </p>
        )}
      </CardContent>
    </Card>
  );
}
