import { ChevronLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";

export function PageHeader({
  icon: Icon,
  title,
  description,
  back,
  status,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** The page this one belongs to. */
  back?: { href: string; label: string };
  /** Badges shown after the title. */
  status?: React.ReactNode;
  /** Buttons shown beside the title. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="-mt-2 -ml-1 flex h-9 w-fit items-center gap-0.5 pr-2 font-semibold text-muted-foreground text-sm hover:text-primary"
          >
            <ChevronLeft className="size-4.5" aria-hidden />
            {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="flex items-start gap-2 text-balance font-bold text-[1.375rem] leading-8 tracking-tight md:text-2xl">
            {Icon && (
              <Icon className="mt-1 size-6 shrink-0 text-primary" aria-hidden />
            )}
            {title}
          </h1>
          {status}
        </div>
        {description && (
          <p className="mt-1 text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        )}
      </div>
      {children && (
        <div className="flex shrink-0 flex-wrap gap-2 max-md:*:flex-1">
          {children}
        </div>
      )}
    </div>
  );
}
