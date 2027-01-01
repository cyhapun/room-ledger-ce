"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function TryDemo({ assistant }: { assistant: boolean }) {
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  async function openDemo() {
    setState("opening");
    const response = await fetch("/api/demo", {
      method: "POST",
      headers: { "x-room-demo": "1" },
      redirect: "error",
    }).catch(() => null);
    if (response?.status === 204)
      window.location.assign(assistant ? "/assistant" : "/");
    else setState("failed");
  }

  return (
    <div className="mb-5 border-b pb-5 text-center">
      <Button
        type="button"
        onClick={openDemo}
        disabled={state === "opening"}
        className="w-full"
      >
        {state === "opening" ? "Đang mở…" : "Trải nghiệm ngay"}
      </Button>
      <p className="mt-2 text-sm text-muted-foreground">
        {assistant
          ? "Dùng thử trợ lý AI và dữ liệu mẫu riêng trong 30 phút."
          : "Chỉ xem dữ liệu mẫu trong 30 phút."}
      </p>
      {state === "failed" && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Không mở được bản thử. Hãy thử lại.
        </p>
      )}
    </div>
  );
}
