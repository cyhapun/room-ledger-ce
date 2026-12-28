import type { LucideIcon } from "lucide-react";

/** Fills a page that has nothing else to show. */
export function MessageScreen({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  /** What can be done about it. */
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 p-4 text-center">
      <span
        aria-hidden
        className="flex size-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700"
      >
        <Icon className="size-8" />
      </span>
      <h1 className="font-bold text-2xl">{title}</h1>
      <p className="max-w-sm text-pretty text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}
