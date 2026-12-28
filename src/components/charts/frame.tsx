"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { axisTicks } from "./scale";

export type Series = { name: string; color: string };

export type ChartPoint = {
  key: string;
  /** Under the axis. */
  label: string;
  /** In full, for the tooltip and the table: "Tháng 05/2027". */
  title: string;
  /** One for each series. */
  values: number[];
};

const LABELS_ON_PHONE = 6;
const LABELS_ON_COMPUTER = 12;

/** Which x labels fit: every one, or one in so many. */
function labelClass(index: number, count: number) {
  const onPhone = index % Math.ceil(count / LABELS_ON_PHONE) === 0;
  const onComputer = index % Math.ceil(count / LABELS_ON_COMPUTER) === 0;
  return cn(!onPhone && "max-md:hidden", !onComputer && "md:hidden");
}

/**
 * Axes, tooltip, legend and the table with the same numbers. The marks are
 * drawn by the chart, in percent of the plot.
 */
export function ChartFrame({
  points,
  series,
  extent,
  format,
  formatTick = format,
  onSelect,
  selected,
  marker,
  children,
}: {
  points: ChartPoint[];
  series: Series[];
  /** The values the vertical axis has to contain. */
  extent: number[];
  format: (value: number) => string;
  formatTick?: (value: number) => string;
  onSelect?: (key: string) => void;
  selected?: string;
  /** A named vertical line, such as today. */
  marker?: { key: string; label: string };
  children: (scale: {
    /** Height of a value in percent of the plot, from the bottom. */
    y: (value: number) => number;
    active: number | null;
  }) => React.ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(extent);
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const y = (value: number) => ((value - low) / (high - low)) * 100;
  const center = (index: number) => ((index + 0.5) / points.length) * 100;
  const shown = active === null ? undefined : points[active];
  const markerIndex = points.findIndex(({ key }) => key === marker?.key);

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-7 flex flex-wrap justify-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
          {series.map(({ name, color }) => (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-[3px]"
                style={{ background: color }}
              />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <div
          aria-hidden
          className="relative h-52 w-11 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2"
              style={{ bottom: `${y(tick)}%` }}
            >
              {formatTick(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52">
            {ticks.map((tick) => (
              <span
                key={tick}
                aria-hidden
                className={cn(
                  "absolute inset-x-0 border-t",
                  tick === 0 ? "border-slate-300" : "border-slate-100",
                )}
                style={{ bottom: `${y(tick)}%` }}
              />
            ))}
            {children({ y, active })}
            {marker && markerIndex >= 0 && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 border-slate-500 border-l-[1.5px] border-dashed"
                style={{ left: `${center(markerIndex)}%` }}
              >
                <span className="absolute -top-4 -translate-x-1/2 whitespace-nowrap font-semibold text-[11px] text-muted-foreground">
                  {marker.label}
                </span>
              </span>
            )}
            <div
              className="absolute inset-0 flex"
              onPointerLeave={() => setActive(null)}
            >
              {points.map((point, index) => (
                <button
                  key={point.key}
                  type="button"
                  aria-label={`${point.title}: ${series
                    .map(({ name }, i) => `${name} ${format(point.values[i])}`)
                    .join(", ")}`}
                  aria-pressed={onSelect ? point.key === selected : undefined}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  onClick={() => onSelect?.(point.key)}
                  className={cn(
                    "h-full min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !onSelect && "cursor-default",
                    onSelect && point.key === selected && "bg-primary/10",
                  )}
                />
              ))}
            </div>
            {shown && active !== null && (
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border bg-card px-3 py-2 text-xs shadow-lg",
                  center(active) > 50 ? "-translate-x-full -ml-3" : "ml-3",
                )}
                style={{ left: `${center(active)}%` }}
              >
                <p className="mb-1 text-muted-foreground">{shown.title}</p>
                {series.map(({ name, color }, i) => (
                  <p key={name} className="flex items-center gap-2">
                    <span
                      className="h-0.5 w-3 rounded-full"
                      style={{ background: color }}
                    />
                    <span className="font-bold tabular-nums">
                      {format(shown.values[i])}
                    </span>
                    {series.length > 1 && (
                      <span className="text-muted-foreground">{name}</span>
                    )}
                  </p>
                ))}
              </div>
            )}
          </div>
          <div aria-hidden className="mt-2 flex h-4">
            {points.map(({ key, label }, index) => (
              <span
                key={key}
                className="relative min-w-0 flex-1 text-[11px] text-muted-foreground tabular-nums"
              >
                <span
                  className={cn(
                    "absolute left-1/2 -translate-x-1/2 whitespace-nowrap",
                    labelClass(index, points.length),
                  )}
                >
                  {label}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-2 text-xs">
        <summary className="w-fit cursor-pointer py-1.5 text-muted-foreground hover:text-primary">
          Xem bảng số liệu
        </summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border">
          <table className="w-full tabular-nums">
            <thead className="sticky top-0 bg-muted text-left">
              <tr>
                <th className="px-3 py-2 font-semibold">Thời gian</th>
                {series.map(({ name }) => (
                  <th key={name} className="px-3 py-2 text-right font-semibold">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map(({ key, title, values }) => (
                <tr key={key} className="border-t">
                  <td className="px-3 py-1.5">{title}</td>
                  {series.map(({ name }, i) => (
                    <td key={name} className="px-3 py-1.5 text-right">
                      {format(values[i])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
