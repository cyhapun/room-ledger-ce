import { and, eq, gt, isNull, lte, or } from "drizzle-orm";
import type { Database } from "@/db/client";
import { session } from "@/db/schema";

// Match specific clients before the compatibility tokens they also include.
const platforms: [RegExp, string][] = [
  [/iPhone|iPod/i, "iPhone"],
  [/iPad/i, "iPad"],
  [/Android/i, "Android"],
  [/Windows/i, "Windows"],
  [/Macintosh|Mac OS X/i, "Máy Mac"],
  [/CrOS/i, "ChromeOS"],
  [/Linux/i, "Linux"],
];
const browsers: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\//i, "Microsoft Edge"],
  [/SamsungBrowser\//i, "Samsung Internet"],
  [/OPR\/|OPiOS\//i, "Opera"],
  [/FxiOS\/|Firefox\//i, "Firefox"],
  [/Chrome\/|CriOS\//i, "Google Chrome"],
  [/Safari\//i, "Safari"],
];
export function deviceName(agent: string | null) {
  const raw = agent?.slice(0, 1024) ?? "";
  const label = (items: typeof browsers) =>
    items.find(([pattern]) => pattern.test(raw))?.[1];
  return [
    label(platforms) ?? "Thiết bị chưa rõ",
    label(browsers) ?? "Trình duyệt chưa rõ",
  ].join(" · ");
}
const countries = new Intl.DisplayNames("vi", {
  type: "region",
  fallback: "none",
});
export function approximateLocation(
  headers: Pick<Headers, "get">,
  vercel = process.env.VERCEL === "1",
) {
  if (!vercel) return null;
  const code = headers.get("x-vercel-ip-country") ?? "";
  const country =
    /^[A-Z]{2}$/.test(code) && code !== "ZZ" ? countries.of(code) : undefined;
  const raw = headers.get("x-vercel-ip-city") ?? "";
  if (!raw || raw.length > 512) return country ?? null;
  let city: string;
  try {
    city = decodeURIComponent(raw).normalize("NFC").trim();
  } catch {
    return country ?? null;
  }
  if (!/^[\p{L}\p{M} .’'-]{1,80}$/u.test(city) || !/\p{L}/u.test(city))
    return country ?? null;
  if (code === "VN" && /^(Ho Chi Minh( City)?|Hồ Chí Minh)$/i.test(city))
    city = "TP. Hồ Chí Minh";
  if (code === "VN" && /^Ha ?Noi$/i.test(city)) city = "Hà Nội";
  return city === country ? city : [city, country].filter(Boolean).join(", ");
}
const time = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const date = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
export const sessionTime = (at: Date) =>
  `${time.format(at)}, ${date.format(at)}`;
export async function recordActivity(
  db: Database,
  actor: { id: string; sessionId: string },
  location: string | null,
  now = new Date(),
) {
  await db
    .update(session)
    .set({ lastActiveAt: now, lastLocation: location })
    .where(
      and(
        eq(session.userId, actor.id),
        eq(session.id, actor.sessionId),
        gt(session.expiresAt, now),
        or(
          isNull(session.lastActiveAt),
          lte(session.lastActiveAt, new Date(now.getTime() - 60000)),
        ),
      ),
    );
}
