"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function signOut() {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (!response?.ok) {
      setFailed(true);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <div>
      <button type="button" onClick={signOut} className="underline">
        Đăng xuất
      </button>
      {failed && (
        <p role="alert" className="text-red-700">
          Không đăng xuất được. Hãy thử lại.
        </p>
      )}
    </div>
  );
}
