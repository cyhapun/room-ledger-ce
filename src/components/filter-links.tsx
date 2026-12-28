import { LinkButton } from "@/components/link-button";
import { cn } from "@/lib/utils";

/** Links that filter a list through the `status` search parameter. */
export function FilterLinks({
  path,
  filters,
  current,
}: {
  path: string;
  /** The first one is shown without a parameter. */
  filters: readonly { value: string; label: string }[];
  current: string;
}) {
  return (
    <nav aria-label="Lọc danh sách" className="flex flex-wrap gap-2">
      {filters.map(({ value, label }, position) => (
        <LinkButton
          key={value}
          href={position === 0 ? path : `${path}?status=${value}`}
          variant="outline"
          size="sm"
          aria-current={value === current ? "true" : undefined}
          className={cn(value === current && "border-primary text-primary")}
        >
          {label}
        </LinkButton>
      ))}
    </nav>
  );
}
