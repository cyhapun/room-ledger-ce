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
  unpaid: { label: "Chưa thu", variant: "destructive" },
  partial: { label: "Thu một phần", variant: "secondary" },
  paid: { label: "Đã thu đủ", variant: "outline" },
  refund_due: { label: "Phải trả khách", variant: "secondary" },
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
  const { label, variant } = STATUS[invoice.status];
  return (
    <span className="flex flex-wrap gap-1">
      {invoice.voidedAt ? (
        <Badge variant="outline">Đã hủy</Badge>
      ) : invoice.movedToSettlement > 0 ? (
        <Badge variant="outline">Đã chuyển sang thanh lý</Badge>
      ) : (
        <Badge variant={variant}>
          {invoice.status === "paid" && invoice.total < 0
            ? "Đã trả khách"
            : label}
        </Badge>
      )}
      {invoice.needsReview && <Badge variant="destructive">Cần kiểm tra</Badge>}
    </span>
  );
}
