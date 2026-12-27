"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

const ERROR_MESSAGES: Record<number, string> = {
  401: "Tên đăng nhập hoặc mật khẩu không đúng.",
  429: "Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.",
};
const UNKNOWN_ERROR = "Không đăng nhập được. Hãy thử lại sau.";

const inputClass =
  "mt-1 block w-full rounded-md border border-neutral-400 px-3 py-2";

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
      <label className="block">
        Tên đăng nhập
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          className={inputClass}
        />
      </label>
      <label className="block">
        Mật khẩu
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-neutral-900 px-3 py-2 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>
    </form>
  );
}
