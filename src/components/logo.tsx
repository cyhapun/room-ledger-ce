import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: a drawing needs no resizing
    <img
      src="/logo.svg"
      alt=""
      className={cn("shrink-0 dark:invert", className)}
    />
  );
}
