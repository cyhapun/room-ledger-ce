import Link from "next/link";
import { cn } from "@/lib/utils";

/** Links that filter a list through one search parameter. */
export function FilterLinks({
  path,
  filters,
  current,
  param = "status",
  keep = {},
  label = "Lọc danh sách",
}: {
  path: string;
  /** The first one is shown without a parameter. */
  filters: readonly { value: string; label: string }[];
  current: string;
  param?: string;
  /** Other search parameters that stay as they are. */
  keep?: Record<string, string>;
  label?: string;
}) {
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap rounded-3xl border bg-muted p-1 md:w-fit"
    >
      {filters.map(({ value, label }, position) => {
        const query = new URLSearchParams(keep);
        if (position > 0) {
          query.set(param, value);
        }
        return (
          <Link
            key={value}
            href={query.size > 0 ? `${path}?${query}` : path}
            aria-current={value === current ? "true" : undefined}
            className={cn(
              "flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-full px-2.5 font-semibold text-[13px] text-muted-foreground transition-colors hover:text-primary md:px-4",
              value === current && "bg-card text-primary shadow-sm",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
