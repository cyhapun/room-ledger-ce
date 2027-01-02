import { createHash } from "node:crypto";

export const DEMO_SECONDS = 1800;
const host = "room-ledger-demo.vercel.app";

export function demoEnabled(
  requestHost: string | null,
  env: NodeJS.ProcessEnv = process.env,
) {
  if (!requestHost || !env.DATABASE_URL) return false;
  const db = new URL(env.DATABASE_URL);
  if (env.DEMO_BROWSER_TEST === "1" && !env.VERCEL) {
    return (
      db.hostname === "127.0.0.1" &&
      requestHost.startsWith("127.0.0.1:") &&
      env.BETTER_AUTH_URL === `http://${requestHost}`
    );
  }
  const fingerprint = createHash("sha256")
    .update(db.hostname.replace("-pooler.", ".") + db.pathname)
    .digest("hex");
  return (
    requestHost === host &&
    env.VERCEL_PROJECT_PRODUCTION_URL === host &&
    env.VERCEL_ENV === "production" &&
    env.BETTER_AUTH_URL?.replace(/\/$/, "") === `https://${host}` &&
    fingerprint === env.DEMO_DATABASE_FINGERPRINT
  );
}

export function trialSession(
  user: { name: string; role: string },
  session: { createdAt: Date; expiresAt: Date },
  now = Date.now(),
) {
  if (user.role !== "user" || !/^trial_.+/i.test(user.name)) return {};
  const guestUntil = Math.min(
    session.createdAt.getTime() + DEMO_SECONDS * 1000,
    session.expiresAt.getTime(),
  );
  return guestUntil > now ? { guest: true, guestUntil } : null;
}
