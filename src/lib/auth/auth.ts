import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { twoFactor as authenticator, username } from "better-auth/plugins";
import type { Database } from "@/db/client";
import {
  account,
  rateLimit,
  session,
  twoFactor,
  user,
  userRole,
  verification,
} from "@/db/schema";
import { endOtherSessions } from "./devices";
import { hashPassword, isLegacyHash, verifyPassword } from "./password";

const ONE_DAY = 60 * 60 * 24;

export function createAuth(
  db: Database,
  config: { secret: string; baseURL: string },
) {
  return betterAuth({
    ...config,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit, twoFactor },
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
    session: { expiresIn: ONE_DAY, disableSessionRefresh: true },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/sign-in/username": { window: 60, max: 5 } },
    },
    // Better Auth turns these checks off under test runners unless told not to.
    advanced: {
      useSecureCookies: config.baseURL.startsWith("https://"),
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    plugins: [
      authenticator({
        issuer: "Room Ledger",
        twoFactorCookieMaxAge: 300,
        backupCodeOptions: { storeBackupCodes: "encrypted" },
      }),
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
        if (
          signedIn &&
          ctx.context.session &&
          (ctx.path === "/two-factor/disable" ||
            ctx.path === "/two-factor/verify-totp")
        ) {
          await endOtherSessions(db, signedIn.user.id, signedIn.session.id);
        }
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
  "POST /api/auth/two-factor/enable",
  "POST /api/auth/two-factor/disable",
  "POST /api/auth/two-factor/verify-totp",
  "POST /api/auth/two-factor/verify-backup-code",
]);

export async function handleAuthRequest(
  auth: Auth,
  request: Request,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!PUBLIC_ENDPOINTS.has(`${request.method} ${pathname}`)) {
    return new Response(null, { status: 404 });
  }
  const response = await auth.handler(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  // Only setup needs to return sensitive material. Never expose session tokens to JS.
  if (response.ok && !pathname.endsWith("/enable")) {
    const result = await response.json();
    headers.delete("content-length");
    return Response.json(
      { twoFactorRedirect: result?.twoFactorRedirect === true },
      { headers },
    );
  }
  return new Response(response.body, { headers, status: response.status });
}
