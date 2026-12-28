import { Badge } from "@/components/ui/badge";
import type { ContractSummary } from "@/domain/contracts/queries";
import { formatDate } from "@/lib/format";

/** `day` is today, so that every row is judged by the same date. */
export function ContractStatus({
  contract,
  day,
}: {
  contract: ContractSummary;
  day: string;
}) {
  const { endedOn, plannedEndDate, startDate, needsReview } = contract;
  return (
    <span className="flex flex-wrap gap-1">
      {endedOn ? (
        <Badge variant="outline">Kết thúc {formatDate(endedOn)}</Badge>
      ) : startDate > day ? (
        <Badge variant="secondary">Từ {formatDate(startDate)}</Badge>
      ) : (
        <Badge>Còn hiệu lực</Badge>
      )}
      {!endedOn && plannedEndDate && plannedEndDate < day && (
        <Badge variant="destructive">
          Quá hạn từ {formatDate(plannedEndDate)}
        </Badge>
      )}
      {needsReview && <Badge variant="destructive">Cần kiểm tra</Badge>}
    </span>
  );
}
