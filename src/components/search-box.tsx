"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

const TYPING_PAUSE_MS = 250;

/** Filters the list on the page while typing, through the `q` parameter. */
export function SearchBox({ placeholder }: { placeholder: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("q") ?? "";
  const [text, setText] = useState(current);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (text.trim() === current) {
      return;
    }
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (text.trim()) {
        next.set("q", text.trim());
      } else {
        next.delete("q");
      }
      startTransition(() =>
        router.replace(next.size > 0 ? `${pathname}?${next}` : pathname, {
          scroll: false,
        }),
      );
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, current, params, pathname, router]);

  return (
    <div className="relative w-full lg:w-72" aria-busy={pending}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        className="rounded-full pl-10"
      />
    </div>
  );
}
