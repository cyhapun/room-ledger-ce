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

function lineDetails(line: InvoiceLine, reading?: Reading | null): string[] {
  if (line.kind === "electricity") {
    const count = `${formatNumber(line.quantity)} kWh x ${formatMoney(line.unitPrice)}`;
    return reading ? [`${readingLabel(reading)}.`, count] : [count];
  }
  return line.quantity === 1
    ? []
    : [`${line.quantity} x ${formatMoney(line.unitPrice)}`];
}

/** How an amount came about. Empty when it is a single fixed amount. */
export function lineDetail(line: InvoiceLine, reading?: Reading | null) {
  return lineDetails(line, reading).join(" ");
}

export function InvoiceLines({
  lines,
  reading,
}: {
  lines: InvoiceLine[];
  reading?: Reading | null;
}) {
  const individual = lines.filter((l) => l.kind === "electricity").length > 1;
  return (
    <ul className="divide-y">
      {lines.map((line, position) => {
        const details = lineDetails(line, individual ? null : reading);
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: the order is fixed
            key={position}
            className="py-2"
          >
            <p className="flex items-baseline justify-between gap-4">
              {line.description}
              <span className="shrink-0 tabular-nums">
                {formatMoney(line.amount)}
              </span>
            </p>
            {details.length > 0 && (
              <p className="flex flex-wrap gap-x-1 text-muted-foreground text-sm">
                {details.map((detail) => (
                  <span key={detail}>{detail}</span>
                ))}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
