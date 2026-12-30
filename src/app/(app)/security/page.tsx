import { and, desc, eq, gt } from "drizzle-orm";
import { Clock3, MapPin, Monitor, Smartphone } from "lucide-react";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getDatabase } from "@/db/client";
import { session, user } from "@/db/schema";
import { endOtherSessions } from "@/lib/auth/devices";
import { requireUser } from "@/lib/auth/session";
import {
  approximateLocation,
  deviceName,
  sessionTime,
} from "@/lib/auth/session-details";
import { Authenticator } from "./authenticator";

async function revoke() {
  "use server";
  const actor = await requireUser();
  if (actor.guest) redirect("/");
  await endOtherSessions(getDatabase(), actor.id, actor.sessionId);
  revalidatePath("/security");
}

export default async function SecurityPage() {
  const actor = await requireUser();
  if (actor.guest) redirect("/");
  const db = getDatabase();
  const [account] = await db
    .select({ enabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, actor.id));
  const devices = await db
    .select({
      id: session.id,
      agent: session.userAgent,
      created: session.createdAt,
      active: session.lastActiveAt,
      location: session.lastLocation,
    })
    .from(session)
    .where(and(eq(session.userId, actor.id), gt(session.expiresAt, new Date())))
    .orderBy(desc(eq(session.id, actor.sessionId)), desc(session.createdAt));
  const currentLocation = approximateLocation(await headers());
  const now = new Date();
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="font-bold text-2xl">Bảo mật và thiết bị</h1>
      <Authenticator enabled={account.enabled} />
      <section className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="font-bold text-lg">Phiên đăng nhập</h2>
        <p className="text-muted-foreground text-sm">
          Phiên đăng nhập kéo dài tối đa 24 giờ. Giờ Việt Nam.
        </p>
        {devices.map((device) => {
          const current = device.id === actor.sessionId;
          const location = current ? currentLocation : device.location;
          const active = current ? now : device.active;
          const name = deviceName(device.agent);
          const Icon = /^(Android|iPhone|iPad)/.test(name)
            ? Smartphone
            : Monitor;
          return (
            <article
              key={device.id}
              className="flex items-start gap-3 border-t pt-4"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-base">{name}</h3>
                  {current && (
                    <span className="rounded-full bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-700 text-xs dark:text-emerald-400">
                      Phiên hiện tại
                    </span>
                  )}
                </div>
                <p className="flex items-start gap-1.5">
                  <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span className="break-words">
                    {location ?? "Chưa xác định được vị trí"}
                  </span>
                </p>
                <div className="flex items-start gap-1.5 text-muted-foreground">
                  <Clock3 aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p>Đăng nhập lúc {sessionTime(device.created)}</p>
                    <p>
                      {active
                        ? `Hoạt động gần nhất lúc ${sessionTime(active)}`
                        : "Chưa ghi nhận hoạt động"}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        <p className="text-muted-foreground text-xs leading-relaxed">
          Vị trí gần đúng theo địa chỉ IP, có thể sai khi dùng VPN hoặc mạng di
          động. Thời gian hoạt động được ghi nhận theo phút. Tải lại trang để
          xem cập nhật.
        </p>
        {devices.length > 1 && (
          <form action={revoke}>
            <Button variant="outline" type="submit">
              Đăng xuất các phiên khác
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
