"use client";

import { Lock, LogIn, type LucideIcon, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<number, string> = {
  401: "Tên đăng nhập hoặc mật khẩu không đúng.",
  429: "Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.",
};
const UNKNOWN_ERROR = "Không đăng nhập được. Hãy thử lại sau.";

function IconField({
  icon: Icon,
  label,
  name,
  ...input
}: React.ComponentProps<"input"> & {
  icon: LucideIcon;
  label: string;
  name: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="block font-semibold text-muted-foreground text-sm"
      >
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id={name}
          name={name}
          required
          className="rounded-xl bg-card pl-11"
          {...input}
        />
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/auth/sign-in/username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
        }),
      });
      if (response.ok) {
        router.replace("/");
        router.refresh();
        return;
      }
      setError(ERROR_MESSAGES[response.status] ?? UNKNOWN_ERROR);
    } catch {
      setError(UNKNOWN_ERROR);
    }
    setPending(false);
  }

  return (
    <form method="post" onSubmit={signIn} className="space-y-5">
      <IconField
        icon={User}
        label="Tên đăng nhập"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        placeholder="Nhập tên đăng nhập"
      />
      <IconField
        icon={Lock}
        label="Mật khẩu"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Nhập mật khẩu"
      />
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm"
        >
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={pending}
        className="mt-2 h-12 w-full font-bold text-base"
      >
        <LogIn aria-hidden />
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
    </form>
  );
}
