"use client";

import { cn } from "@/lib/utils";
import { ChartFrame } from "./frame";

/** Columns from zero, side by side or stacked. Values are never negative. */
export function ColumnChart({
  stacked = false,
  ...props
}: Omit<React.ComponentProps<typeof ChartFrame>, "children" | "extent"> & {
  stacked?: boolean;
}) {
  const { points, series, selected } = props;
  const extent = points.flatMap(({ values }) =>
    stacked ? [values.reduce((sum, value) => sum + value, 0)] : values,
  );
  return (
    <ChartFrame {...props} extent={extent}>
      {({ y, active }) => (
        <div aria-hidden className="absolute inset-0 flex">
          {points.map(({ key, values }, index) => (
            <div
              key={key}
              className={cn(
                "flex min-w-0 flex-1 justify-center gap-0.5 px-px transition-opacity",
                stacked
                  ? "flex-col-reverse items-center justify-start"
                  : "items-end",
                active !== null && active !== index && "opacity-60",
                active === null && selected && selected !== key && "opacity-75",
              )}
            >
              {series.map(
                ({ name, color }, i) =>
                  (values[i] > 0 || !stacked) && (
                    <span
                      key={name}
                      className={cn(
                        "w-full max-w-6 shrink-0 last:rounded-t",
                        !stacked && "min-w-0 shrink rounded-t",
                      )}
                      style={{ height: `${y(values[i])}%`, background: color }}
                    />
                  ),
              )}
            </div>
          ))}
        </div>
      )}
    </ChartFrame>
  );
}
