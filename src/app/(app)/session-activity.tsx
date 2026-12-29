"use client";
import { useEffect, useState } from "react";

export function SessionActivity() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let next = 0;
    const controller = new AbortController();
    function sample() {
      if (document.visibilityState !== "visible" || performance.now() < next)
        return;
      next = performance.now() + 60000;
      fetch("/api/activity", {
        method: "POST",
        headers: { "x-room-activity": "1" },
        signal: controller.signal,
      })
        .then((response) => setFailed(!response.ok && response.status !== 401))
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }
    const events = ["visibilitychange", "pointerdown", "keydown", "scroll"];
    for (const event of events)
      document.addEventListener(event, sample, { passive: true });
    sample();
    return () => {
      controller.abort();
      for (const event of events) document.removeEventListener(event, sample);
    };
  }, []);
  return failed ? (
    <p role="status" className="bg-muted p-2 text-center text-sm print:hidden">
      Chưa cập nhật được thời gian hoạt động của phiên này.
    </p>
  ) : null;
}
