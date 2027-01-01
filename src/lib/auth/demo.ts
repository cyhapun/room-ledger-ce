import { createHash, hkdfSync, randomUUID } from "node:crypto";
import { createVault } from "@/lib/vault";

export const DEMO_COOKIE = "ledger-demo";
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

export function demoSessions(secret: string) {
  const key = hkdfSync("sha256", secret, "", "room-ledger/demo", 32);
  const vault = createVault(Buffer.from(key).toString("base64"));
  return {
    issue() {
      return vault.encrypt(
        JSON.stringify({
          id: randomUUID(),
          until: Date.now() + DEMO_SECONDS * 1000,
        }),
      );
    },
    read(value: string) {
      return this.details(value)?.id ?? null;
    },
    details(value: string) {
      if (!/^v1\.[\w-]{1,256}$/.test(value)) return null;
      try {
        const { id, until } = JSON.parse(vault.decrypt(value));
        return typeof id === "string" &&
          Number.isSafeInteger(until) &&
          until > Date.now()
          ? { id: String(id), until: Number(until) }
          : null;
      } catch {
        // Expired or invalid cookies are anonymous.
        return null;
      }
    },
  };
}
