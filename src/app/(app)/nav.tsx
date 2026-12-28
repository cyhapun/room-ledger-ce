"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  ChartPie,
  ClipboardCheck,
  DoorOpen,
  FileSignature,
  Menu,
  ReceiptText,
  ShieldUser,
  Tag,
  Users,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { NavGroup, NavItem } from "./nav-items";

const ICONS = {
  dashboard: ChartPie,
  readings: Zap,
  rooms: DoorOpen,
  tenants: Users,
  contracts: FileSignature,
  invoices: ReceiptText,
  prices: Tag,
  review: ClipboardCheck,
  accounts: ShieldUser,
};
export type NavIcon = keyof typeof ICONS;

function useIsActive() {
  const pathname = usePathname();
  return ({ href }: NavItem) =>
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

function Count({ value, className }: { value?: number; className: string }) {
  return value ? (
    <span
      className={cn(
        "flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 font-bold text-[11px] text-white",
        className,
      )}
    >
      {value}
      <span className="sr-only"> mục cần xem</span>
    </span>
  ) : null;
}

/** On a computer: a strip of icons that opens under the mouse or keyboard. */
export function SideNav({ groups }: { groups: NavGroup[] }) {
  const isActive = useIsActive();
  const reveal =
    "opacity-0 transition-opacity group-hover/side:opacity-100 group-has-focus-visible/side:opacity-100";
  return (
    <nav
      aria-label="Menu chính"
      className="group/side fixed top-17.5 bottom-0 left-0 z-30 hidden w-20 overflow-x-hidden overflow-y-auto border-black/5 border-r bg-card px-3 py-5 transition-[width] duration-150 hover:w-64 hover:shadow-xl has-focus-visible:w-64 has-focus-visible:shadow-xl md:block print:hidden"
    >
      {groups.map(({ title, items }) => (
        <div key={title} className="mb-4">
          <p
            className={cn(
              "mb-2 whitespace-nowrap px-4 font-bold text-muted-foreground text-xs uppercase",
              reveal,
            )}
          >
            {title}
          </p>
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative mb-1 flex h-12 items-center gap-4 rounded-xl px-4 font-medium text-muted-foreground hover:bg-black/3 hover:text-foreground",
                  active &&
                    "bg-accent font-semibold text-primary hover:bg-accent hover:text-primary",
                )}
              >
                <Icon className="size-6 shrink-0" aria-hidden />
                <span className={cn("whitespace-nowrap", reveal)}>
                  {item.label}
                </span>
                <Count
                  value={item.count}
                  className="absolute top-0.5 left-8 group-hover/side:static group-hover/side:ml-auto group-has-focus-visible/side:static group-has-focus-visible/side:ml-auto"
                />
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** On a phone: a button that opens the menu from the left. */
export function MobileNav({
  groups,
  userName,
  roleLabel,
}: {
  groups: NavGroup[];
  userName: string;
  roleLabel: string;
}) {
  const isActive = useIsActive();
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Mở menu"
        className="flex size-10.5 items-center justify-center rounded-xl border border-black/5 bg-card text-primary shadow-sm md:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[80vw] flex-col bg-background shadow-xl outline-none transition-transform data-ending-style:-translate-x-full data-starting-style:-translate-x-full">
          <div className="flex items-center gap-3 rounded-b-[20px] bg-primary p-5 text-white">
            <span
              aria-hidden
              className="flex size-11.5 shrink-0 items-center justify-center rounded-[14px] bg-white font-extrabold text-primary text-xl"
            >
              {userName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{userName}</p>
              <p className="text-sm text-white/85">{roleLabel}</p>
            </div>
            <Dialog.Close
              aria-label="Đóng menu"
              className="flex size-10 items-center justify-center rounded-full hover:bg-white/15"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <nav
            aria-label="Menu chính"
            className="flex-1 space-y-1.5 overflow-y-auto p-3"
          >
            {groups
              .flatMap(({ items }) => items)
              .map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3.5 rounded-xl border border-black/4 bg-card px-3 py-2 font-semibold text-muted-foreground text-sm shadow-sm",
                      active &&
                        "bg-primary text-white shadow-[0_8px_20px_rgb(37_99_235/0.25)]",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9.5 items-center justify-center rounded-[14px] bg-accent text-primary",
                        active && "bg-white/20 text-white",
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </span>
                    {item.label}
                    <Count value={item.count} className="ml-auto" />
                  </Link>
                );
              })}
          </nav>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
