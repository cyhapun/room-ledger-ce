"use client";

import {
  DoorOpen,
  FileSignature,
  type LucideIcon,
  ReceiptText,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/rooms", label: "Phòng", icon: DoorOpen },
  { href: "/tenants", label: "Khách thuê", icon: Users },
  { href: "/contracts", label: "Hợp đồng", icon: FileSignature },
  { href: "/invoices", label: "Hóa đơn", icon: ReceiptText },
  { href: "/prices", label: "Bảng giá", icon: Zap },
];

function NavLinks({ className }: { className: string }) {
  const pathname = usePathname();
  return ITEMS.map(({ href, label, icon: Icon }) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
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
      </Link>
    );
  });
}

export function SideNav() {
  return (
    <nav aria-label="Menu chính" className="space-y-1">
      <NavLinks className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm" />
    </nav>
  );
}

export function MobileNav() {
  return (
    <nav
      aria-label="Menu chính"
      className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      <NavLinks className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-center text-xs" />
    </nav>
  );
}
