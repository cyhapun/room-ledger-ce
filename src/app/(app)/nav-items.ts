import { getDatabase } from "@/db/client";
import { countOpenIssues } from "@/domain/legacy-review/service";
import { requireUser } from "@/lib/auth/session";
import type { NavIcon } from "./nav";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Has a place in the bar at the bottom of a phone. */
  main?: boolean;
  /** Something is waiting there. */
  count?: number;
};

export async function loadNavItems(): Promise<NavItem[]> {
  await requireUser();
  // Null when no legacy data was imported.
  const openIssues = await countOpenIssues(getDatabase());
  return [
    { href: "/rooms", label: "Phòng", icon: "rooms", main: true },
    { href: "/tenants", label: "Khách thuê", icon: "tenants", main: true },
    { href: "/contracts", label: "Hợp đồng", icon: "contracts", main: true },
    { href: "/invoices", label: "Hóa đơn", icon: "invoices", main: true },
    { href: "/prices", label: "Bảng giá", icon: "prices" },
    ...(openIssues === null
      ? []
      : [
          {
            href: "/review",
            label: "Dữ liệu cũ",
            icon: "review" as const,
            count: openIssues,
          },
        ]),
  ];
}
