import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { guestChatEnabled } from "@/assistant/access";
import { Logo } from "@/components/logo";
import { StagingLabel } from "@/components/staging-label";
import { demoEnabled } from "@/lib/auth/demo";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";
import { TryDemo } from "./try-demo";

export default async function LoginPage() {
  if (await getCurrentUser()) {
    redirect("/");
  }
  const host = (await headers()).get("host");
  const demo = demoEnabled(host);
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-100 overflow-hidden rounded-3xl border border-foreground/4 bg-card shadow-xl shadow-slate-900/8">
        <div className="bg-linear-135 from-accent to-card px-8 pt-10 pb-6 text-center">
          <span className="mx-auto mb-3 flex size-20 items-center justify-center rounded-full bg-card shadow-sm">
            <Logo className="size-16" />
          </span>
          <h1 className="font-bold text-2xl">Quản lý nhà trọ</h1>
          <StagingLabel />
          <p className="mt-1 text-muted-foreground text-sm">
            Đăng nhập để tiếp tục vào hệ thống
          </p>
        </div>
        <div className="p-8 pt-6">
          {demo && <TryDemo assistant={guestChatEnabled(host)} />}
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
