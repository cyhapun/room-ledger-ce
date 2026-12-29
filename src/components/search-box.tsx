"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { encodeSearch } from "@/app/(app)/search-action";
import { Input } from "@/components/ui/input";

const TYPING_PAUSE_MS = 250;

/** Only send search text in the action body. Ignore out-of-order replies. */
export function SearchBox({
  placeholder,
  current,
}: {
  placeholder: string;
  current: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState(current);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (text.trim() === current) {
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const next = new URLSearchParams(params);
        if (text.trim()) {
          const token = await encodeSearch(text.trim());
          if (stale) return;
          next.set("q", token);
        } else {
          next.delete("q");
        }
        setFailed(false);
        startTransition(() =>
          router.replace(next.size > 0 ? `${pathname}?${next}` : pathname, {
            scroll: false,
          }),
        );
      } catch {
        if (!stale) setFailed(true);
      }
    }, TYPING_PAUSE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, current, params, pathname, router]);

  return (
    <div className="relative w-full lg:w-72" aria-busy={pending}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        maxLength={120}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        className="rounded-full pl-10"
      />
      {failed && <p role="alert">Không thể tìm kiếm. Hãy thử lại.</p>}
    </div>
  );
}
