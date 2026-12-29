import { and, desc, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { Button } from "@/components/ui/button";
import { getDatabase } from "@/db/client";
import { session, user } from "@/db/schema";
import { endOtherSessions } from "@/lib/auth/devices";
import { requireUser } from "@/lib/auth/session";
import { Authenticator } from "./authenticator";

async function revoke() {
  "use server";
  const actor = await requireUser();
  await endOtherSessions(getDatabase(), actor.id, actor.sessionId);
  revalidatePath("/security");
}

export default async function SecurityPage() {
  const actor = await requireUser();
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
    })
    .from(session)
    .where(and(eq(session.userId, actor.id), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.createdAt));
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="font-bold text-2xl">Bảo mật và thiết bị</h1>
      <Authenticator enabled={account.enabled} />
      <section className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="font-bold text-lg">Phiên đăng nhập</h2>
        <p className="text-muted-foreground text-sm">
          Mỗi phiên kéo dài tối đa 24 giờ. Thời gian hiển thị theo giờ Việt Nam.
        </p>
        {devices.map((device) => (
          <div key={device.id} className="border-t pt-2">
            <p className="font-semibold">
              {device.agent?.match(
                /iPhone|iPad|Android|Windows|Macintosh|Linux/i,
              )?.[0] ?? "Trình duyệt"}{" "}
              {device.id === actor.sessionId ? "(hiện tại)" : ""}
            </p>
            <p className="text-muted-foreground text-sm">
              {device.created.toLocaleString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
              })}
            </p>
          </div>
        ))}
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
