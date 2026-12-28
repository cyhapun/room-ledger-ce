import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/link-button";
import { getDatabase } from "@/db/client";
import { contractsToBill } from "@/domain/billing/overview";
import { periodOf } from "@/domain/billing/period";
import { today, vietnamDate } from "@/lib/dates";

/** Leads on to the next room to bill, on invoices issued today. */
export async function NextRoom({
  invoice,
  editable,
}: {
  invoice: { kind: "monthly" | "settlement"; issuedAt: Date };
  editable: boolean;
}) {
  const day = today();
  if (
    !editable ||
    invoice.kind !== "monthly" ||
    vietnamDate(invoice.issuedAt) !== day
  ) {
    return null;
  }
  const waiting = await contractsToBill(getDatabase(), periodOf(day));
  if (waiting.length === 0) {
    return null;
  }
  const [{ contract, period }] = waiting;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-100/70 p-3 pl-4 text-blue-900 text-sm">
      <p>
        Còn <strong>{waiting.length} phòng</strong> cần lập hóa đơn.
      </p>
      <LinkButton href={`/contracts/${contract.id}/bill?period=${period}`}>
        Lập tiếp phòng {contract.roomNumber} <ArrowRight aria-hidden />
      </LinkButton>
    </div>
  );
}
