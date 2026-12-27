import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins";
import type { Database } from "@/db/client";
import {
  account,
  rateLimit,
  session,
  user,
  userRole,
  verification,
} from "@/db/schema";
import { hashPassword, isLegacyHash, verifyPassword } from "./password";

const SEVEN_DAYS = 60 * 60 * 24 * 7;

export function createAuth(
  db: Database,
  config: { secret: string; baseURL: string },
) {
  return betterAuth({
    ...config,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    user: {
      additionalFields: {
        role: {
          type: [...userRole.enumValues],
          required: true,
          input: false,
          defaultValue: "user",
        },
      },
    },
    // Server Components cannot renew the cookie, so sessions have a fixed end.
    session: { expiresIn: SEVEN_DAYS, disableSessionRefresh: true },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/sign-in/username": { window: 60, max: 5 } },
    },
    // Better Auth turns these checks off under test runners unless told not to.
    advanced: { disableOriginCheck: false, disableCSRFCheck: false },
    plugins: [
      // Legacy usernames follow no format, so accept any and let lookup decide.
      username({
        minUsernameLength: 1,
        maxUsernameLength: 100,
        usernameValidator: () => true,
      }),
    ],
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const signedIn = ctx.context.newSession;
        if (ctx.path !== "/sign-in/username" || !signedIn) {
          return;
        }
        const credential =
          await ctx.context.internalAdapter.findCredentialAccount(
            signedIn.user.id,
          );
        if (credential?.password && isLegacyHash(credential.password)) {
          await ctx.context.internalAdapter.updatePassword(
            signedIn.user.id,
            await hashPassword(ctx.body.password),
          );
        }
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Better Auth serves many endpoints; only these are part of this app. */
const PUBLIC_ENDPOINTS = new Set([
  "POST /api/auth/sign-in/username",
  "POST /api/auth/sign-out",
]);

export async function handleAuthRequest(
  auth: Auth,
  request: Request,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!PUBLIC_ENDPOINTS.has(`${request.method} ${pathname}`)) {
    return new Response(null, { status: 404 });
  }
  return auth.handler(request);
}
