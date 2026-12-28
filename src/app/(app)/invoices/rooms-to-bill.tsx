import { BellRing, Plus } from "lucide-react";
import Link from "next/link";
import { ActionLink, RoomTag } from "@/components/list-parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { contractsToBill } from "@/domain/billing/overview";
import { formatPeriod } from "@/domain/billing/period";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type ToBill = Awaited<ReturnType<typeof contractsToBill>>;

/** Rooms that still need an invoice, the earliest due date first. */
export function RoomsToBill({
  toBill,
  day,
  editable,
  limit = toBill.length,
  wide = false,
}: {
  toBill: ToBill;
  day: string;
  editable: boolean;
  /** Shows only the first ones, with a link to the rest. */
  limit?: number;
  /** Has the whole width of the page. */
  wide?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <BellRing aria-hidden />
          <h2>Cần lập hóa đơn ({toBill.length})</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul
          className={cn(
            "grid gap-2 sm:grid-cols-2 md:gap-3",
            wide && "xl:grid-cols-3",
          )}
        >
          {toBill.slice(0, limit).map(({ contract, period, dueOn }) => (
            <li
              key={contract.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border border-l-4 bg-muted p-2.5",
                dueOn < day ? "border-l-red-500" : "border-l-amber-400",
              )}
            >
              <RoomTag number={contract.roomNumber} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{contract.tenants[0]?.fullName}</p>
                <p
                  className={cn(
                    "text-xs",
                    dueOn < day ? "text-red-700" : "text-muted-foreground",
                  )}
                >
                  Kỳ {formatPeriod(period)},{" "}
                  <span className="whitespace-nowrap">
                    {dueOn < day ? "quá hạn" : "tới hạn"}{" "}
                    {formatDate(dueOn).slice(0, 5)}
                  </span>
                </p>
              </div>
              {editable && (
                <ActionLink
                  href={`/contracts/${contract.id}/bill?period=${period}`}
                  icon={Plus}
                  label="Lập hóa đơn"
                  subject={`phòng ${contract.roomNumber}`}
                />
              )}
            </li>
          ))}
        </ul>
        {toBill.length === 0 && (
          <p className="text-muted-foreground">
            Mọi phòng đã có hóa đơn tháng này.
          </p>
        )}
        {toBill.length > limit && (
          <Link
            href="/invoices"
            className="mt-2 inline-block py-2 font-semibold text-primary text-sm hover:underline"
          >
            Xem tất cả {toBill.length} phòng
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
