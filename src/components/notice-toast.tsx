"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { SavedNotice } from "@/lib/notice";

const SHOWN_MS = 4000;

export function NoticeToast({
  notice,
  cookie,
}: {
  notice?: SavedNotice;
  /** Removed once shown, so that the next page does not show it again. */
  cookie: string;
}) {
  const [shown, setShown] = useState<SavedNotice>();
  const id = notice?.id;
  const text = notice?.text;

  useEffect(() => {
    if (id && text) {
      // biome-ignore lint/suspicious/noDocumentCookie: Safari and HTTP lack cookieStore
      document.cookie = `${cookie}=; path=/; max-age=0`;
      setShown({ id, text });
    }
  }, [id, text, cookie]);

  useEffect(() => {
    if (shown) {
      const timer = setTimeout(() => setShown(undefined), SHOWN_MS);
      return () => clearTimeout(timer);
    }
  }, [shown]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center print:hidden"
    >
      {shown && (
        <p
          key={shown.id}
          className="fade-in slide-in-from-bottom-4 flex animate-in items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-primary-foreground text-sm shadow-lg"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          {shown.text}
        </p>
      )}
    </div>
  );
}
