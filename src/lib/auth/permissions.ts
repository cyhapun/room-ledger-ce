import type { userRole } from "@/db/schema";

export type Role = (typeof userRole.enumValues)[number];

/** As shown to users. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: "Quản trị",
  manager: "Quản lý",
  user: "Chỉ xem",
};

export type Permission = "records:read" | "records:write" | "accounts:manage";

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ["records:read", "records:write", "accounts:manage"],
  manager: ["records:read", "records:write"],
  user: ["records:read"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
