import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db/client";
import { account, session, user } from "@/db/schema";
import { createTestDatabase } from "@/db/testing";
import { createAccount } from "@/domain/accounts/service";
import { type Auth, createAuth, handleAuthRequest } from "./auth";
import { isLegacyHash } from "./password";

const BASE_URL = "http://localhost:3000";
// "mật khẩu cũ" hashed by the legacy app
const LEGACY_HASH =
  "00112233445566778899aabbccddeeff$f127cedbb10f5ecc65a7a99b895aef3265707153e39080c7edfbb2acb526fbaa";

let db: Database;
let auth: Auth;

beforeEach(async () => {
  db = await createTestDatabase();
  auth = createAuth(db, {
    secret: "test-secret-".repeat(4),
    baseURL: BASE_URL,
  });
  await createAccount(
    db,
    { id: null, source: "cli" },
    { username: "Admin", password: "a long password", role: "admin" },
  );
});

function post(path: string, body: object, headers: HeadersInit = {}) {
  return handleAuthRequest(
    auth,
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE_URL,
        "X-Forwarded-For": "203.0.113.7",
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

const signIn = (username: string, password: string) =>
  post("/sign-in/username", { username, password });

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

describe("sign-in", () => {
  it("creates a session that carries the role, and sign-out ends it", async () => {
    const response = await signIn("admin", "a long password");
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()[0]).toMatch(/HttpOnly/i);

    const headers = new Headers({ cookie: cookieFrom(response) });
    const current = await auth.api.getSession({ headers });
    expect(current?.user).toMatchObject({ name: "Admin", role: "admin" });

    const signOut = await post(
      "/sign-out",
      {},
      { cookie: cookieFrom(response) },
    );
    expect(signOut.status).toBe(200);
    expect(await auth.api.getSession({ headers })).toBeNull();
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it("accepts a legacy password once and stores a stronger hash", async () => {
    await db.update(account).set({ password: LEGACY_HASH });
    expect((await signIn("admin", "sai")).status).toBe(401);
    const [untouched] = await db.select().from(account);
    expect(untouched.password).toBe(LEGACY_HASH);

    expect((await signIn("admin", "mật khẩu cũ")).status).toBe(200);
    const [upgraded] = await db.select().from(account);
    expect(isLegacyHash(upgraded.password ?? "")).toBe(false);
    expect((await signIn("admin", "mật khẩu cũ")).status).toBe(200);
  });

  it("answers the same for a wrong password and an unknown user", async () => {
    const wrongPassword = await signIn("admin", "wrong");
    const unknownUser = await signIn("nobody", "wrong");
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(await unknownUser.json()).toEqual(await wrongPassword.json());
  });

  it("refuses the sixth attempt in a minute, even with the right password", async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await signIn("admin", "wrong")).status).toBe(401);
    }
    expect((await signIn("admin", "a long password")).status).toBe(429);
  });

  it("refuses a request sent from another site", async () => {
    const response = await post(
      "/sign-in/username",
      { username: "admin", password: "a long password" },
      { Origin: "https://evil.example", Cookie: "any=1" },
    );
    expect(response.status).toBe(403);
  });
});

it.each([
  "/sign-up/email",
  "/sign-in/email",
  "/is-username-available",
  "/update-user",
  "/request-password-reset",
])("does not expose %s", async (path) => {
  expect((await post(path, {})).status).toBe(404);
});

it("ends sessions when the user is removed", async () => {
  await signIn("admin", "a long password");
  await db.delete(user).where(eq(user.username, "admin"));
  expect(await db.select().from(session)).toHaveLength(0);
});

it("requires a second factor and accepts a recovery code only once", async () => {
  const { createOTP } = await import("@better-auth/utils/otp");
  const { base32 } = await import("@better-auth/utils/base32");
  const password = "a long password";
  const login = () => signIn("admin", password);
  const old = cookieFrom(await login());
  const cookie = cookieFrom(await login());
  const setup = await post("/two-factor/enable", { password }, { cookie });
  expect(setup.status).toBe(200);
  expect(setup.headers.get("cache-control")).toContain("no-store");
  const { totpURI, backupCodes } = await setup.json();
  const key = new URL(totpURI).searchParams.get("secret") ?? "";
  const code = await createOTP(base32.decode(key)).totp();
  const verified = await post("/two-factor/verify-totp", { code }, { cookie });
  expect(verified.status).toBe(200);
  expect(
    await auth.api.getSession({ headers: new Headers({ cookie: old }) }),
  ).toBeNull();
  const challenge = await login();
  expect(await challenge.json()).toEqual({ twoFactorRedirect: true });
  const headers = { cookie: cookieFrom(challenge) };
  expect(
    await auth.api.getSession({ headers: new Headers(headers) }),
  ).toBeNull();
  expect(
    (await post("/two-factor/verify-totp", { code: "invalid" }, headers)).ok,
  ).toBe(false);
  const recover = () =>
    post("/two-factor/verify-backup-code", { code: backupCodes[0] }, headers);
  const restored = await recover();
  expect(restored.status).toBe(200);
  expect(await restored.json()).not.toHaveProperty("token");
  headers.cookie = cookieFrom(await login());
  expect((await recover()).ok).toBe(false);
  const pending = cookieFrom(await login());
  const { setPassword } = await import("@/domain/accounts/service");
  const [admin] = await db.select().from(user);
  await setPassword(db, { id: null, source: "cli" }, admin.id, password);
  expect(
    (
      await post(
        "/two-factor/verify-backup-code",
        { code: backupCodes[1] },
        { cookie: pending },
      )
    ).ok,
  ).toBe(false);
  const secondDevice = { "X-Forwarded-For": "203.0.113.8" };
  const fresh = await post(
    "/two-factor/verify-backup-code",
    { code: backupCodes[2] },
    {
      ...secondDevice,
      cookie: cookieFrom(
        await post(
          "/sign-in/username",
          { username: "admin", password },
          secondDevice,
        ),
      ),
    },
  );
  expect(fresh.status).toBe(200);
  expect(
    (
      await post(
        "/two-factor/disable",
        { password },
        { cookie: cookieFrom(fresh) },
      )
    ).status,
  ).toBe(200);
});
