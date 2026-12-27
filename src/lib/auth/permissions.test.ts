import { expect, it } from "vitest";
import { hasPermission } from "./permissions";

it.each([
  ["admin", true, true, true],
  ["manager", true, true, false],
  ["user", true, false, false],
] as const)(
  "%s: read %s, write %s, accounts %s",
  (role, read, write, accounts) => {
    expect(hasPermission(role, "records:read")).toBe(read);
    expect(hasPermission(role, "records:write")).toBe(write);
    expect(hasPermission(role, "accounts:manage")).toBe(accounts);
  },
);
