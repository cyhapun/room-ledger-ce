import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: the file is already small
    <img src="/logo.png" alt="" className={cn("shrink-0", className)} />
  );
}
