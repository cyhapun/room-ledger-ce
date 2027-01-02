import { assistantAccess } from "@/assistant/access";
import { hasPermission } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import type { NavIcon } from "./nav";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
};

export type NavGroup = { title: string; items: NavItem[] };

export async function loadNavGroups(): Promise<NavGroup[]> {
  const user = await requireUser();
  const system: NavItem[] = [];
  if (!user.guest && hasPermission(user.role, "accounts:manage")) {
    system.push({ href: "/accounts", label: "Tài khoản", icon: "accounts" });
    system.push({
      href: "/knowledge",
      label: "Kiến thức AI",
      icon: "knowledge",
    });
  }
  const assistant = await assistantAccess(user);
  if (assistant === "guest" || assistant === "staging" || assistant === "live")
    system.push({
      href: "/assistant",
      label:
        assistant === "guest"
          ? "Trợ lý AI"
          : assistant === "live"
            ? "Trợ lý"
            : "Trợ lý thử nghiệm",
      icon: "assistant",
    });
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
