import { CalendarDays, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** The white bar above a list, for filters and a search box. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl bg-card p-3 shadow-panel md:p-4 lg:flex-row lg:items-center">
      {children}
    </div>
  );
}

export function RoomTag({ number }: { number: string }) {
  return (
    <span className="inline-flex min-w-11 justify-center rounded-lg border bg-muted px-2.5 py-1 font-bold text-sm">
      {number}
    </span>
  );
}

/** A name with its first letter in a square. */
export function Person({
  name,
  children,
}: {
  name: string;
  /** Shown under the name. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 text-left">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-blue-100 font-bold text-blue-700 shadow-sm"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="whitespace-normal font-bold">{name}</p>
        {children}
      </div>
    </div>
  );
}

export function PeriodLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
      <CalendarDays className="size-4" aria-hidden />
      {children}
    </span>
  );
}

const TONES = {
  blue: "bg-blue-100 text-blue-700 hover:bg-blue-200",
  green: "bg-emerald-100 text-emerald-700 hover:bg-emerald-200",
  yellow: "bg-amber-100 text-amber-700 hover:bg-amber-200",
  red: "bg-red-100 text-red-700 hover:bg-red-200",
};

/** The look of an action of a row, for a link and for a button. */
export function actionStyle(tone: keyof typeof TONES) {
  return cn(
    "flex size-10 items-center justify-center gap-1.5 rounded-lg transition-transform hover:-translate-y-0.5 in-data-[slot=table]:max-xl:h-auto in-data-[slot=table]:max-xl:min-h-10 in-data-[slot=table]:max-xl:w-auto in-data-[slot=table]:max-xl:flex-1 xl:size-9",
    TONES[tone],
  );
}

export function ActionContent({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <>
      <Icon className="size-4.5 shrink-0" aria-hidden />
      <span className="hidden font-semibold text-xs in-data-[slot=table]:max-xl:inline">
        {label}
      </span>
    </>
  );
}

/**
 * What can be done with a row: a square with an icon in a table, and a button
 * with a label in a card.
 */
export function ActionLink({
  href,
  icon,
  label,
  shortLabel = label,
  subject,
  tone = "blue",
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  /** Shown beside the icon in a card, where there is little room. */
  shortLabel?: string;
  /** What it is about, for screen readers: "phòng 101". */
  subject: string;
  tone?: keyof typeof TONES;
}) {
  return (
    <Link
      href={href}
      title={label}
      aria-label={`${label} ${subject}`}
      className={actionStyle(tone)}
    >
      <ActionContent icon={icon} label={shortLabel} />
    </Link>
  );
}

const NOTICES = {
  blue: "border-blue-200 bg-blue-100/70 text-blue-900 [&>svg]:text-blue-700",
  yellow:
    "border-amber-200 bg-amber-100/70 text-amber-950 [&>svg]:text-amber-600",
  red: "border-red-200 bg-red-100/70 text-red-900 [&>svg]:text-red-700",
};

export function Notice({
  icon: Icon,
  title,
  tone,
  children,
}: {
  icon: LucideIcon;
  title: string;
  tone: keyof typeof NOTICES;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[auto_1fr] content-start items-center gap-x-3 gap-y-1 rounded-2xl border p-4 text-sm shadow-sm",
        NOTICES[tone],
      )}
    >
      <Icon className="size-6 shrink-0" aria-hidden />
      <p className="font-bold text-base">{title}</p>
      <div className="col-span-2 min-w-0 md:col-span-1 md:col-start-2">
        {children}
      </div>
    </div>
  );
}
