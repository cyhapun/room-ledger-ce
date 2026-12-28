"use client";

import Link from "next/link";
import { useState } from "react";

export type Bar = {
  key: string;
  label: string;
  /** Smaller, after the label. */
  note?: string;
  href?: string;
  value: number;
  /** The value in full, always shown. */
  text: string;
};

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
      <ol className="space-y-3">
        {bars
          .slice(0, all ? undefined : limit)
          .map(({ key, label, note, href, value, text }) => (
            <li key={key}>
              <p className="flex justify-between gap-3">
                <span className="min-w-0">
                  {href ? (
                    <Link
                      href={href}
                      className="font-semibold hover:text-primary"
                    >
                      {label}
                    </Link>
                  ) : (
                    <span className="font-semibold">{label}</span>
                  )}{" "}
                  {note && (
                    <span className="inline-block whitespace-nowrap text-muted-foreground text-xs">
                      {note}
                    </span>
                  )}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  {text}
                </span>
              </p>
              <span
                aria-hidden
                className="mt-1 block h-2 rounded-r"
                style={{
                  width: `${(Math.max(value, 0) / longest) * 100}%`,
                  background: color,
                }}
              />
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
