import { CircleCheck, Clock, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { InvoiceStatus } from "@/domain/billing/calculate";
import { formatPeriod } from "@/domain/billing/period";

export function invoiceTitle(invoice: {
  kind: "monthly" | "settlement";
  period: string;
}) {
  return invoice.kind === "monthly"
    ? `Tháng ${formatPeriod(invoice.period)}`
    : `Thanh lý ${formatPeriod(invoice.period)}`;
}

const STATUS = {
  unpaid: { label: "Chưa đóng", variant: "destructive", icon: Clock },
  partial: { label: "Chưa đóng đủ", variant: "warning", icon: Clock },
  paid: { label: "Đã đóng", variant: "success", icon: CircleCheck },
  refund_due: { label: "Phải trả khách", variant: "secondary", icon: Undo2 },
} as const;

export function InvoiceBadges({
  invoice,
}: {
  invoice: {
    status: InvoiceStatus;
    voidedAt: Date | null;
    needsReview: boolean;
    movedToSettlement: number;
    total: number;
  };
}) {
  const { label, variant, icon: Icon } = STATUS[invoice.status];
  return (
    <span className="flex flex-wrap gap-1">
      {invoice.voidedAt ? (
        <Badge variant="muted">Đã hủy</Badge>
      ) : invoice.movedToSettlement > 0 ? (
        <Badge variant="muted">Đã chuyển sang thanh lý</Badge>
      ) : (
        <Badge variant={variant}>
          <Icon aria-hidden />
          {invoice.status === "paid" && invoice.total < 0
            ? "Đã trả khách"
            : label}
        </Badge>
      )}
      {invoice.needsReview && <Badge variant="destructive">Cần kiểm tra</Badge>}
    </span>
  );
}

/** Settlements, and invoices they closed, are corrected by voiding them. */
export function canCorrect(invoice: {
  kind: "monthly" | "settlement";
  voidedAt: Date | null;
  contract: { endedOn: string | null };
}): boolean {
  return (
    invoice.kind === "monthly" &&
    invoice.voidedAt === null &&
    invoice.contract.endedOn === null
  );
}
