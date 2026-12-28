import { TriangleAlert } from "lucide-react";
import { formatNumber } from "@/lib/format";

/** The form cannot be sent before the box is ticked. */
export function UsageCheck({ usage, usual }: { usage: number; usual: number }) {
  return (
    <div
      role="alert"
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-100 p-3 text-amber-950 text-sm"
    >
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4.5 shrink-0" aria-hidden />
        <span>
          Dùng <strong>{formatNumber(usage)} kWh</strong>, cao hơn nhiều so với
          bình thường (khoảng {formatNumber(usual)} kWh).
        </span>
      </p>
      <label className="flex min-h-10 w-fit items-center gap-2.5 font-semibold">
        <input
          // Another index has to be checked again.
          key={usage}
          name="confirmedUsage"
          value={usage}
          type="checkbox"
          required
          className="size-5 accent-primary"
        />
        Tôi đã xem lại số trên công tơ
      </label>
    </div>
  );
}
