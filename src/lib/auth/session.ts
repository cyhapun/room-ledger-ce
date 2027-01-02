import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/db/client";
import { getEnv } from "@/lib/env";
import { type Auth, createAuth } from "./auth";
import { demoEnabled, trialSession } from "./demo";
import { hasPermission, type Permission, type Role } from "./permissions";

let auth: Auth | undefined;

export function getAuth(): Auth {
  if (!auth) {
    const env = getEnv();
    auth = createAuth(getDatabase(), {
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
    });
  }
  return auth;
}

export type CurrentUser = {
  sessionId: string;
  id: string;
  name: string;
  role: Role;
  guest?: boolean;
  guestUntil?: number;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Read headers first: it marks the page as dynamic, so builds never get here.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const trial = demoEnabled(requestHeaders.get("host"))
    ? trialSession(session.user, session.session)
    : {};
  if (!trial) return null;
  const { id, name, role } = session.user;
  return {
    ...trial,
    sessionId: session.session.id,
    id,
    name,
    role: role as Role,
  };
}

/** For pages: sends visitors without a session to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect("/login");
}

/** Whether to show buttons that change data. The server checks again. */
export function canWrite(user: CurrentUser): boolean {
  return hasPermission(user.role, "records:write");
}

/** For pages only administrators may open. */
export async function requireAdministrator(): Promise<CurrentUser> {
  const user = await requireUser();
  return hasPermission(user.role, "accounts:manage") ? user : redirect("/");
}

export class ForbiddenError extends Error {
  constructor(permission: Permission) {
    super(`Missing permission: ${permission}`);
    this.name = "ForbiddenError";
  }
}

/** For every write: call before touching data. */
export async function requirePermission(
  permission: Permission,
): Promise<CurrentUser> {
  const currentUser = await requireUser();
  if (!hasPermission(currentUser.role, permission)) {
    throw new ForbiddenError(permission);
  }
  return currentUser;
}
