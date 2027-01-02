"use client";

import { Printer } from "lucide-react";
import { useSyncExternalStore } from "react";
import { LinkButton } from "@/components/link-button";
import type { Theme } from "@/lib/theme";

const media = "(prefers-color-scheme: dark)";

function subscribe(callback: () => void) {
  const preference = window.matchMedia(media);
  preference.addEventListener("change", callback);
  return () => preference.removeEventListener("change", callback);
}

export function ContractImageLink({
  query,
  theme,
}: {
  query: string;
  theme: Theme;
}) {
  const systemDark = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(media).matches,
    () => false,
  );
  const params = new URLSearchParams(query);
  params.set(
    "scheme",
    theme === "system" ? (systemDark ? "dark" : "light") : theme,
  );
  return (
    <LinkButton
      href={`/contracts/image?${params}`}
      target="_blank"
      rel="noopener noreferrer"
      prefetch={false}
      variant="outline"
    >
      <Printer aria-hidden /> In danh sách (ảnh)
    </LinkButton>
  );
}
