"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<number, string> = {
  401: "Tên đăng nhập hoặc mật khẩu không đúng.",
  429: "Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.",
};
const UNKNOWN_ERROR = "Không đăng nhập được. Hãy thử lại sau.";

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
    <form method="post" onSubmit={signIn} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="username" className="font-medium text-sm">
          Tên đăng nhập
        </label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="font-medium text-sm">
          Mật khẩu
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
    </form>
  );
}
