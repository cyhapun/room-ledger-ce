"use client";
import Image from "next/image";
import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Authenticator({ enabled }: { enabled: boolean }) {
  const [setup, setSetup] = useState<{
    totpURI: string;
    backupCodes: string[];
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const action = setup ? "verify-totp" : enabled ? "disable" : "enable";
      const response = await fetch(`/api/auth/two-factor/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          setup
            ? { code: data.get("code") }
            : { password: data.get("password") },
        ),
      });
      form.reset();
      if (!response.ok) {
        setError(
          response.status === 429
            ? "Thử quá nhiều lần. Vui lòng chờ."
            : setup
              ? "Không xác nhận được. Hãy kiểm tra mã."
              : "Không thực hiện được. Hãy kiểm tra mật khẩu.",
        );
        return;
      }
      if (action === "enable") {
        setSetup(await response.json());
      } else {
        window.location.reload();
      }
    } catch {
      setError("Không nhận được phản hồi. Hãy tải lại trang để kiểm tra.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="space-y-4 rounded-xl border bg-card p-4"
    >
      <h2 className="font-bold text-lg">
        Xác thực hai bước · {enabled ? "Đã bật" : "Chưa bật"}
      </h2>
      <p className="text-muted-foreground text-sm">
        Khi bật, mỗi lần đăng nhập cần thêm mã từ ứng dụng xác thực. Bật hoặc
        tắt sẽ đăng xuất các phiên khác.
      </p>
      {setup ? (
        <>
          <p>Quét mã bằng ứng dụng xác thực trên điện thoại.</p>
          <Image
            unoptimized
            width={220}
            height={220}
            className="mx-auto bg-white"
            src={`data:image/svg+xml,${encodeURIComponent(renderSVG(setup.totpURI, { border: 4 }))}`}
            alt="Mã QR thiết lập xác thực"
          />
          <details>
            <summary>Nhập khóa thủ công</summary>
            <code className="break-all">
              {new URL(setup.totpURI).searchParams.get("secret")}
            </code>
          </details>
          <p>
            Cất riêng các mã dự phòng dưới đây để dùng khi mất điện thoại. Mỗi
            mã chỉ dùng một lần.
          </p>
          <div className="grid grid-cols-2 gap-1 font-mono text-sm">
            {setup.backupCodes.map((code) => (
              <span key={code}>{code}</span>
            ))}
          </div>
          <label className="block">
            <input type="checkbox" required /> Tôi đã lưu mã dự phòng
          </label>
          <label htmlFor="mfa-code" className="block">
            Mã xác thực 6 số
            <Input
              required
              id="mfa-code"
              name="code"
              pattern="[0-9]{6}"
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
        </>
      ) : (
        <label htmlFor="mfa-password" className="block">
          Mật khẩu hiện tại
          <Input
            id="mfa-password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button disabled={busy} type="submit">
        {setup
          ? "Xác nhận bật"
          : enabled
            ? "Tắt xác thực hai bước"
            : "Thiết lập xác thực"}
      </Button>
      {setup && (
        <Button
          type="button"
          disabled={busy}
          variant="ghost"
          onClick={() => {
            setSetup(undefined);
            setError("");
          }}
        >
          Hủy
        </Button>
      )}
    </form>
  );
}
