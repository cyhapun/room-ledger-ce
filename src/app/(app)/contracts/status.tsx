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

export function paymentBadgeDetails(status: PaymentStatus) {
  return PAYMENT[status];
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const { label, variant, icon: Icon } = paymentBadgeDetails(status);
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

export function termBadgeDetails(contract: ContractSummary, day: string) {
  const badges: {
    label: string;
    variant: "secondary" | "warning" | "destructive";
  }[] = [];
  const { endedOn, startDate, needsReview } = contract;
  if (!endedOn && startDate > day)
    badges.push({
      variant: "secondary",
      label: `Vào ở ${formatDate(startDate)}`,
    });
  if (isExpiring(contract, day))
    badges.push({ variant: "warning", label: "Sắp hết hạn" });
  if (isPastEnd(contract, day))
    badges.push({ variant: "destructive", label: "Đã hết hạn" });
  if (needsReview)
    badges.push({ variant: "destructive", label: "Cần kiểm tra" });
  return badges;
}

export function TermBadges({
  contract,
  day,
}: {
  contract: ContractSummary;
  day: string;
}) {
  return termBadgeDetails(contract, day).map(({ label, variant }) => (
    <Badge key={label} variant={variant}>
      {label}
    </Badge>
  ));
}
