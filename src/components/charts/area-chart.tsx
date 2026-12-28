"use client";

import { ChartFrame } from "./frame";

/** One series over time: a line above a light fill. */
export function AreaChart(
  props: Omit<React.ComponentProps<typeof ChartFrame>, "children" | "extent">,
) {
  const { points, series } = props;
  const { color } = series[0];
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  return (
    <ChartFrame {...props} extent={points.map(({ values }) => values[0])}>
      {({ y, active }) => {
        const line = points
          .map(({ values }, index) => `${x(index)},${100 - y(values[0])}`)
          .join(" ");
        const zero = 100 - y(0);
        // A single month has no line, so it is marked with a dot.
        const dot = active ?? (points.length === 1 ? 0 : null);
        return (
          <>
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full"
            >
              <polygon
                points={`${x(0)},${zero} ${line} ${x(points.length - 1)},${zero}`}
                fill={color}
                fillOpacity={0.1}
              />
              <polyline
                points={line}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {dot !== null && (
              <>
                <span
                  aria-hidden
                  className="absolute inset-y-0 border-slate-300 border-l"
                  style={{ left: `${x(dot)}%` }}
                />
                <span
                  aria-hidden
                  className="absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-card"
                  style={{
                    left: `${x(dot)}%`,
                    bottom: `${y(points[dot].values[0])}%`,
                    background: color,
                  }}
                />
              </>
            )}
          </>
        );
      }}
    </ChartFrame>
  );
}
