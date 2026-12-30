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
  unpaid: { label: "Chờ thanh toán", variant: "warning", icon: Clock },
  partial: { label: "Chờ thanh toán", variant: "warning", icon: Clock },
  paid: { label: "Hoàn tất", variant: "success", icon: CircleCheck },
  refund_due: { label: "Chờ hoàn tiền", variant: "secondary", icon: Undo2 },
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
  if (invoice.voidedAt) return <Badge variant="muted">Đã hủy</Badge>;
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {label}
    </Badge>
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
