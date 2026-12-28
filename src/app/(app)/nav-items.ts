import { getDatabase } from "@/db/client";
import { countOpenIssues } from "@/domain/legacy-review/service";
import { hasPermission } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import type { NavIcon } from "./nav";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Something is waiting there. */
  count?: number;
};

export type NavGroup = { title: string; items: NavItem[] };

export async function loadNavGroups(): Promise<NavGroup[]> {
  const user = await requireUser();
  // Null when no legacy data was imported.
  const openIssues = await countOpenIssues(getDatabase());
  const system: NavItem[] = [];
  if (hasPermission(user.role, "accounts:manage")) {
    system.push({ href: "/accounts", label: "Tài khoản", icon: "accounts" });
  }
  if (openIssues !== null) {
    system.push({
      href: "/review",
      label: "Dữ liệu cũ",
      icon: "review",
      count: openIssues,
    });
  }
  const groups: NavGroup[] = [
    {
      title: "Danh mục chính",
      items: [
        { href: "/", label: "Tổng quan", icon: "dashboard" },
        { href: "/rooms", label: "Phòng", icon: "rooms" },
        { href: "/tenants", label: "Khách thuê", icon: "tenants" },
        { href: "/contracts", label: "Hợp đồng", icon: "contracts" },
      ],
    },
    {
      title: "Tài chính và dịch vụ",
      items: [
        { href: "/readings", label: "Chỉ số điện", icon: "readings" },
        { href: "/invoices", label: "Hóa đơn", icon: "invoices" },
        { href: "/prices", label: "Giá điện nước", icon: "prices" },
      ],
    },
    { title: "Hệ thống", items: system },
  ];
  return groups.filter(({ items }) => items.length > 0);
}
