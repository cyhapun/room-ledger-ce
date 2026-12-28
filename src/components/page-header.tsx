import type { LucideIcon } from "lucide-react";

export function PageHeader({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Buttons shown beside the title. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
      <div>
        <h1 className="flex items-center gap-2 font-bold text-2xl tracking-tight">
          {Icon && (
            <Icon className="size-6 shrink-0 text-primary" aria-hidden />
          )}
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-muted-foreground text-sm">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex flex-wrap gap-2 max-md:*:flex-1">{children}</div>
      )}
    </div>
  );
}
