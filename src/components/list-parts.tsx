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
    <div className="flex items-center gap-3 text-left">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-blue-100 font-bold text-primary shadow-sm"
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

/** A coloured square with an icon, for what can be done with a row. */
export function ActionLink({
  href,
  icon: Icon,
  label,
  subject,
  tone = "blue",
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  /** What it is about, for screen readers: "phòng 101". */
  subject: string;
  tone?: keyof typeof TONES;
}) {
  return (
    <Link
      href={href}
      title={label}
      aria-label={`${label} ${subject}`}
      className={cn(
        "flex size-10 items-center justify-center rounded-lg transition-transform hover:-translate-y-0.5 lg:size-9",
        TONES[tone],
      )}
    >
      <Icon className="size-4.5" aria-hidden />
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
        "flex gap-3 rounded-2xl border p-4 text-sm shadow-sm",
        NOTICES[tone],
      )}
    >
      <Icon className="size-6 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="font-bold text-base">{title}</p>
        {children}
      </div>
    </div>
  );
}
