"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Check,
  ChevronDown,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Theme } from "@/lib/theme";
import { chooseTheme } from "./theme-action";

const THEMES = [
  { value: "system", label: "Theo hệ thống", icon: Monitor },
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
] as const;

export function UserMenu({
  guest,
  userName,
  roleLabel,
  theme,
}: {
  guest?: boolean;
  userName: string;
  roleLabel: string;
  theme: Theme;
}) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function signOut() {
    const response = await fetch(
      guest ? "/api/demo?exit=1" : "/api/auth/sign-out",
      {
        method: "POST",
        headers: guest
          ? { "x-room-demo": "1" }
          : { "Content-Type": "application/json" },
        body: "{}",
      },
    ).catch(() => null);
    if (!response?.ok) {
      setFailed(true);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Tài khoản ${userName}`}
        className="flex h-10.5 min-w-10.5 items-center justify-center gap-0.5 rounded-xl bg-linear-135 from-blue-500 to-blue-600 px-2 font-bold text-lg text-white shadow-sm transition-transform hover:scale-105"
      >
        {userName.charAt(0).toUpperCase()}
        <ChevronDown className="size-3.5" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} className="z-50">
          <Menu.Popup className="min-w-52 rounded-xl bg-card py-2 shadow-xl outline-none ring-1 ring-foreground/10">
            <div className="mb-1 border-b px-4 pt-1 pb-2.5">
              <p className="font-bold">{userName}</p>
              <p className="text-muted-foreground text-sm">{roleLabel}</p>
            </div>
            <Menu.RadioGroup
              value={theme}
              onValueChange={chooseTheme}
              className="mb-1 border-b pb-1"
            >
              <p className="px-4 py-1 font-semibold text-muted-foreground text-xs">
                Giao diện
              </p>
              {THEMES.map(({ value, label, icon: Icon }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  className="flex cursor-pointer items-center gap-2.5 px-4 py-2.5 outline-none data-highlighted:bg-muted"
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                  <Menu.RadioItemIndicator className="ml-auto text-primary">
                    <Check className="size-4" aria-hidden />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            {!guest && (
              <Menu.Item
                onClick={() => router.push("/security")}
                className="flex cursor-pointer items-center gap-2.5 px-4 py-2.5 outline-none data-highlighted:bg-muted"
              >
                <ShieldCheck className="size-4" aria-hidden />
                Bảo mật và thiết bị
              </Menu.Item>
            )}
            <Menu.Item
              closeOnClick={false}
              onClick={signOut}
              className="flex cursor-pointer items-center gap-2.5 px-4 py-2.5 text-red-700 outline-none data-highlighted:bg-muted"
            >
              <LogOut className="size-4" aria-hidden />
              Đăng xuất
            </Menu.Item>
            {failed && (
              <p role="alert" className="px-4 py-2 text-destructive text-sm">
                Không đăng xuất được. Hãy thử lại.
              </p>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
