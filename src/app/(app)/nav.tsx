"use client";

import {
  ClipboardCheck,
  DoorOpen,
  Ellipsis,
  FileSignature,
  ReceiptText,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-items";

const ICONS = {
  rooms: DoorOpen,
  tenants: Users,
  contracts: FileSignature,
  invoices: ReceiptText,
  prices: Zap,
  review: ClipboardCheck,
  more: Ellipsis,
};
export type NavIcon = keyof typeof ICONS;

export function NavLink({
  item: { href, label, icon, count },
  active,
  className,
}: {
  item: NavItem;
  active: boolean;
  className: string;
}) {
  const Icon = ICONS[icon];
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "font-medium text-muted-foreground hover:text-foreground",
        active && "bg-accent text-accent-foreground",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {label}
      {count ? (
        <Badge variant="secondary" className="ml-auto">
          {count}
          <span className="sr-only"> mục cần xem</span>
        </Badge>
      ) : null}
    </Link>
  );
}

function useIsActive() {
  const pathname = usePathname();
  return ({ href }: NavItem) =>
    pathname === href || pathname.startsWith(`${href}/`);
}

export function SideNav({ items }: { items: NavItem[] }) {
  const isActive = useIsActive();
  return (
    <nav aria-label="Menu chính" className="space-y-1">
      {items.map((item) => (
        <NavLink
          key={item.href}
          item={item}
          active={isActive(item)}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm"
        />
      ))}
    </nav>
  );
}

export function MobileNav({ items }: { items: NavItem[] }) {
  const isActive = useIsActive();
  const more: NavItem = { href: "/more", label: "Thêm", icon: "more" };
  const others = items.filter((item) => !item.main);
  const shown = [...items.filter((item) => item.main), more];
  return (
    <nav
      aria-label="Menu chính"
      className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      {shown.map((item) => (
        <NavLink
          key={item.href}
          item={item}
          active={isActive(item) || (item === more && others.some(isActive))}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-center text-xs"
        />
      ))}
    </nav>
  );
}
