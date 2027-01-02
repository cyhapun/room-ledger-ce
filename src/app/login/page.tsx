import { ExternalLink } from "lucide-react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { StagingLabel } from "@/components/staging-label";
import { demoEnabled } from "@/lib/auth/demo";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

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
          <LoginForm />
          {demo && (
            <p className="mt-5 border-t pt-4 text-center text-sm text-muted-foreground">
              <a
                href="https://github.com/cyhapun"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                Liên hệ tác giả{" "}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>{" "}
              để được cấp tài khoản thử nghiệm.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
