import { formatNumber } from "@/lib/format";

const RADIUS = 40;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 2;

/** Parts of a whole. Every part is named with its number below the ring. */
export function DonutChart({
  parts,
  unit,
}: {
  parts: { name: string; value: number; color: string }[];
  /** Under the total: "phòng". */
  unit: string;
}) {
  const total = parts.reduce((sum, { value }) => sum + value, 0);
  const visible = parts.filter(({ value }) => value > 0);
  const gap = visible.length > 1 ? GAP : 0;
  let start = 0;
  const arcs = visible.map((part) => {
    const length = (part.value / total) * LENGTH;
    const arc = { ...part, offset: -start, length: Math.max(length - gap, 1) };
    start += length;
    return arc;
  });
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative size-40">
        <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle
            cx={50}
            cy={50}
            r={RADIUS}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={total === 0 ? 14 : 0}
          />
          {arcs.map(({ name, color, offset, length }) => (
            <circle
              key={name}
              cx={50}
              cy={50}
              r={RADIUS}
              fill="none"
              stroke={color}
              strokeWidth={14}
              strokeDasharray={`${length} ${LENGTH - length}`}
              strokeDashoffset={offset}
            />
          ))}
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-bold text-2xl">{formatNumber(total)}</span>
          <span className="text-muted-foreground text-xs">{unit}</span>
        </p>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
        {parts.map(({ name, value, color }) => (
          <li key={name} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2.5 rounded-[3px]"
              style={{ background: color }}
            />
            <span className="text-muted-foreground">{name}</span>
            <span className="font-bold tabular-nums">
              {formatNumber(value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
