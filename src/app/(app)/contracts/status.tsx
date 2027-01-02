import {
  CalendarClock,
  CircleAlert,
  CircleCheck,
  Clock,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { PaymentStatus } from "@/domain/billing/payment-status";
import type { ContractSummary } from "@/domain/contracts/queries";
import { isExpiring, isPastEnd } from "@/domain/contracts/terms";
import { formatDate } from "@/lib/format";

const PAYMENT = {
  previous_unpaid: {
    label: "Chưa đóng tháng trước",
    variant: "destructive",
    icon: CircleAlert,
  },
  unpaid: { label: "Chưa đóng", variant: "destructive", icon: Clock },
  partial: { label: "Chưa đóng đủ", variant: "warning", icon: Clock },
  refund_due: { label: "Phải trả khách", variant: "secondary", icon: Undo2 },
  overdue: { label: "Quá kỳ hạn", variant: "destructive", icon: CircleAlert },
  due_today: {
    label: "Đã đến kỳ hạn",
    variant: "secondary",
    icon: CalendarClock,
  },
  due_soon: {
    label: "Sắp đến kỳ hạn",
    variant: "warning",
    icon: CalendarClock,
  },
  paid: { label: "Đã đóng", variant: "success", icon: CircleCheck },
  not_due: { label: "Chưa đến kỳ hạn", variant: "muted", icon: CalendarClock },
  ended: { label: "Đã kết thúc", variant: "muted", icon: CircleCheck },
} as const;

export function paymentLabel(status: PaymentStatus) {
  return PAYMENT[status].label;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const { label, variant, icon: Icon } = PAYMENT[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

/** What stands out about the term, and nothing for an ordinary contract. */
export function TermBadges({
  contract,
  day,
}: {
  contract: ContractSummary;
  day: string;
}) {
  const { endedOn, startDate, needsReview } = contract;
  return (
    <>
      {!endedOn && startDate > day && (
        <Badge variant="secondary">Vào ở {formatDate(startDate)}</Badge>
      )}
      {isExpiring(contract, day) && (
        <Badge variant="warning">Sắp hết hạn</Badge>
      )}
      {isPastEnd(contract, day) && (
        <Badge variant="destructive">Đã hết hạn</Badge>
      )}
      {needsReview && <Badge variant="destructive">Cần kiểm tra</Badge>}
    </>
  );
}
