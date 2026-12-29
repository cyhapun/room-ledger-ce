"use client";

import { Popover } from "@base-ui/react/popover";
import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export type Bar = {
  key: string;
  label: string;
  /** Smaller, after the label. */
  note?: string;
  details?: { href: string; status: string; rows: [string, string][] };
  value: number;
  /** The value in full, always shown. */
  text: string;
};

function BarRow({
  bar,
  color,
  longest,
}: {
  bar: Bar;
  color: string;
  longest: number;
}) {
  const { label, note, text, value, details } = bar;
  const content = (
    <>
      <span className="flex justify-between gap-3">
        <span className="min-w-0 break-words">
          <span className="font-semibold">{label}</span>{" "}
          {note && (
            <span className="inline-block whitespace-nowrap text-muted-foreground text-xs">
              {note}
            </span>
          )}
        </span>
        <span className="shrink-0 whitespace-nowrap tabular-nums">{text}</span>
      </span>
      <span
        aria-hidden
        className="mt-1 block h-2 rounded-r"
        style={{
          width: `${(Math.max(value, 0) / longest) * 100}%`,
          background: color,
        }}
      />
    </>
  );
  if (!details) return content;
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={180}
        closeDelay={100}
        className="block w-full cursor-pointer rounded-md py-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary data-popup-open:bg-muted"
      >
        {content}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="center"
          sideOffset={6}
          collisionPadding={12}
          className="z-50"
        >
          <Popover.Popup className="max-h-[var(--available-height)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border bg-card p-4 text-card-foreground text-sm shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Popover.Title className="break-words font-bold text-base">
                  {label}
                </Popover.Title>
                <Popover.Description className="mt-1 flex items-center gap-1.5 text-muted-foreground text-xs">
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: color }}
                  />
                  {details.status}
                </Popover.Description>
              </div>
              <Popover.Close
                aria-label="Đóng chi tiết"
                className="-mt-1 -mr-1 flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-muted"
              >
                <X className="size-4" aria-hidden />
              </Popover.Close>
            </div>
            <dl className="my-3 space-y-2 border-y py-3">
              {details.rows.map(([key, entry]) => (
                <div
                  key={key}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1"
                >
                  <dt className="text-muted-foreground">{key}</dt>
                  <dd className="ml-auto text-right font-semibold tabular-nums">
                    {entry}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={details.href}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              Xem hợp đồng
              <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Named bars from zero, one under the other. The first is the longest. */
export function BarList({
  bars,
  color,
  limit = bars.length,
}: {
  bars: Bar[];
  color: string;
  /** How many are shown until the rest is asked for. */
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  const longest = Math.max(1, ...bars.map(({ value }) => value));
  return (
    <>
      <ol className={bars[0]?.details ? "-my-1.5" : "space-y-3"}>
        {bars.slice(0, all ? undefined : limit).map((bar) => (
          <li key={bar.key}>
            <BarRow bar={bar} longest={longest} color={color} />
          </li>
        ))}
      </ol>
      {bars.length > limit && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 py-2 font-semibold text-primary text-sm hover:underline"
        >
          {all ? "Thu gọn" : `Xem tất cả (${bars.length})`}
        </button>
      )}
    </>
  );
}
