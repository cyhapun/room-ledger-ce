import type { InvoiceLine } from "@/domain/billing/calculate";
import { formatMoney, formatNumber } from "@/lib/format";

type Reading = {
  previousIndex: number;
  currentIndex: number;
  replacedMeterUsage: number;
};

/** "Số cũ 1.000, số mới 1.100", for the electricity line. */
export function readingLabel(reading: Reading): string {
  const label = `Số cũ ${formatNumber(reading.previousIndex)}, số mới ${formatNumber(reading.currentIndex)}`;
  return reading.replacedMeterUsage > 0
    ? `${label}, công tơ cũ ${formatNumber(reading.replacedMeterUsage)} kWh`
    : label;
}

/** How an amount came about. Empty when it is a single fixed amount. */
export function lineDetail(line: InvoiceLine, reading?: Reading | null) {
  const count =
    line.kind === "electricity"
      ? `${formatNumber(line.quantity)} kWh x ${formatMoney(line.unitPrice)}`
      : line.quantity !== 1
        ? `${line.quantity} x ${formatMoney(line.unitPrice)}`
        : "";
  return line.kind === "electricity" && reading
    ? `${readingLabel(reading)}. ${count}`
    : count;
}

export function InvoiceLines({
  lines,
  reading,
}: {
  lines: InvoiceLine[];
  reading?: Reading | null;
}) {
  return (
    <ul className="divide-y">
      {lines.map((line, position) => {
        const detail = lineDetail(line, reading);
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: the order is fixed
            key={position}
            className="flex items-baseline justify-between gap-4 py-2"
          >
            <span>
              {line.description}
              {detail && (
                <span className="block text-muted-foreground text-sm">
                  {detail}
                </span>
              )}
            </span>
            <span className="shrink-0 tabular-nums">
              {formatMoney(line.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
