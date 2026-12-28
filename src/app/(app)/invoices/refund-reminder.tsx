import Link from "next/link";
import { formatPeriod } from "@/domain/billing/period";
import type { openRefunds } from "@/domain/billing/queries";
import { formatMoney } from "@/lib/format";

export function RefundReminder({
  refunds,
}: {
  refunds: ReturnType<typeof openRefunds>;
}) {
  if (!refunds.length) return null;
  return (
    <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-100 p-3 text-amber-950 text-sm">
      <p className="font-semibold">Còn tiền phải trả riêng cho khách</p>
      {refunds.map((item) => (
        <Link
          key={item.invoiceId}
          className="block py-1 underline"
          href={`/invoices/${item.invoiceId}#payment`}
        >
          Hóa đơn tháng {formatPeriod(item.period)} · {formatMoney(item.amount)}
        </Link>
      ))}
      <p>Khoản này vẫn ở hóa đơn cũ và chưa tính vào thanh lý.</p>
    </div>
  );
}
