import { expect, it } from "vitest";
import { DEMO_SECONDS, demoEnabled, trialSession } from "./demo";

it("rejects unrelated databases, hosts and preview builds", () => {
  const host = "room-ledger-demo.vercel.app";
  const env = {
    NODE_ENV: "production",
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: host,
    BETTER_AUTH_URL: `https://${host}`,
    DATABASE_URL: "postgres://db.example.org/ledger",
  } as const;
  expect(demoEnabled(host, env)).toBe(false);
  expect(demoEnabled("other.example", env)).toBe(false);
  expect(demoEnabled(host, { ...env, VERCEL_ENV: "preview" })).toBe(false);
  const local = {
    NODE_ENV: "production",
    BETTER_AUTH_URL: "http://127.0.0.1:3333",
    DATABASE_URL: "postgres://127.0.0.1/demo",
    DEMO_BROWSER_TEST: "1",
  } as const;
  expect(demoEnabled("127.0.0.1:3333", local)).toBe(true);
  expect(demoEnabled("127.0.0.1:3333", { ...local, VERCEL: "1" })).toBe(false);
});
it("restricts trial workspaces to invited viewers for at most 30 minutes", () => {
  const session = { createdAt: new Date(0), expiresAt: new Date(86400000) };
  const viewer = { role: "user", name: "trial_sample" };
  const end = DEMO_SECONDS * 1000;
  expect(trialSession(viewer, session, 0)).toEqual({
    guest: true,
    guestUntil: end,
  });
  expect(trialSession(viewer, session, end)).toBeNull();
  expect(
    trialSession(viewer, { ...session, expiresAt: new Date(5) }, 6),
  ).toBeNull();
  expect(trialSession({ ...viewer, name: "viewer" }, session, 0)).toEqual({});
  for (const role of ["admin", "manager"])
    expect(trialSession({ ...viewer, role }, session, 0)).toEqual({});
});

it("requires an explicitly pinned demo database on the hosted demo", async () => {
  const { createHash } = await import("node:crypto");
  const host = "room-ledger-demo.vercel.app";
  const env = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: host,
    BETTER_AUTH_URL: `https://${host}`,
    DATABASE_URL: "postgres://db-pooler.example.org/sample",
    DEMO_DATABASE_FINGERPRINT: createHash("sha256")
      .update("db.example.org/sample")
      .digest("hex"),
  } as const;
  expect(demoEnabled(host, env)).toBe(true);
  expect(
    demoEnabled(host, {
      ...env,
      DATABASE_URL: "postgres://db.example.org/other",
    }),
  ).toBe(false);
  expect(
    demoEnabled(host, { ...env, DEMO_DATABASE_FINGERPRINT: undefined }),
  ).toBe(false);
});
