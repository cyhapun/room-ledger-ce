import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { assistantAccessFor, fixedAssistantPrivacy } from "./access";

const owner = {
  id: "owner",
  role: "admin",
  sessionId: "session",
  name: "Owner",
} as const;
const host = "ledger.example";
const env = {
  NODE_ENV: "test",
  ASSISTANT_OWNER_PREVIEW: "1",
  ASSISTANT_OWNER_ID: owner.id,
  VERCEL_ENV: "production",
  VERCEL_PROJECT_PRODUCTION_URL: host,
  BETTER_AUTH_URL: `https://${host}`,
} as const;

it("limits the named administrator to a status page on the configured live origin", () => {
  expect(assistantAccessFor(owner, host, env)).toBe("owner-status");
  for (const change of [
    { id: "other" },
    { guest: true },
    { role: "manager" },
    { role: "user" },
  ] as const)
    expect(assistantAccessFor({ ...owner, ...change }, host, env)).toBe("off");
  for (const change of [
    { ASSISTANT_DISABLED: "1" },
    { ASSISTANT_DISABLED: "invalid" },
    { ASSISTANT_OWNER_ID: undefined },
    { ASSISTANT_OWNER_PREVIEW: undefined },
    { VERCEL_ENV: "preview" },
    { BETTER_AUTH_URL: "https://other.example" },
  ])
    expect(assistantAccessFor(owner, host, { ...env, ...change })).toBe("off");
  expect(assistantAccessFor(owner, "other.example", env)).toBe("off");
});

it("keeps synthetic access separate and honors the emergency switch", () => {
  const local = "127.0.0.1:3000";
  const test = {
    NODE_ENV: "test",
    DEMO_BROWSER_TEST: "1",
    DATABASE_URL: "postgres://127.0.0.1/test",
    BETTER_AUTH_URL: `http://${local}`,
  } as const;
  const guest = { ...owner, guest: true, guestUntil: Date.now() + 60000 };
  const on = {
    ...test,
    ASSISTANT_GUEST: "1",
    ASSISTANT_LEDGER: "1",
    ASSISTANT_GEMINI: "1",
    GEMINI_API_KEY: "example",
  };
  expect(assistantAccessFor(guest, local, on)).toBe("guest");
  expect(fixedAssistantPrivacy("guest")).toBe("v1.5");
  expect(assistantAccessFor(guest, host, { ...on, ...env })).toBe("off");
  expect(assistantAccessFor({ ...guest, guestUntil: 0 }, local, on)).toBe(
    "off",
  );
  for (const change of [
    { ASSISTANT_DISABLED: "1" },
    { ASSISTANT_GUEST: "0" },
    { GEMINI_API_KEY: "" },
  ])
    expect(assistantAccessFor(guest, local, { ...on, ...change })).toBe("off");
  expect(assistantAccessFor(owner, local, test)).toBe("staging");
  expect(assistantAccessFor({ ...owner, guest: true }, local, test)).toBe(
    "off",
  );
  expect(
    assistantAccessFor(owner, local, { ...test, ASSISTANT_DISABLED: "1" }),
  ).toBe("off");
});

it("requires a separate live credential and locks live privacy to V1.5", () => {
  const configured = {
    ...env,
    ASSISTANT_GEMINI: "1",
    ASSISTANT_LEDGER: "1",
    GEMINI_API_KEY: "synthetic-key",
    ASSISTANT_LIVE_GEMINI_API_KEY_BACKUP: "live-backup",
    GEMINI_API_KEY_BACKUP: "synthetic-backup",
  };
  for (const key of [undefined, " ", "synthetic-key", "synthetic-backup"]) {
    expect(
      assistantAccessFor(owner, host, {
        ...configured,
        ASSISTANT_LIVE_GEMINI_API_KEY: key,
      }),
    ).toBe("owner-status");
  }
  const live = { ...configured, ASSISTANT_LIVE_GEMINI_API_KEY: "live-fixture" };
  expect(assistantAccessFor(owner, host, live)).toBe("live");
  expect(fixedAssistantPrivacy("live", live)).toBe("v1.5");
  expect(assistantAccessFor({ ...owner, id: "other" }, host, live)).toBe("off");
  expect(
    assistantAccessFor(owner, host, { ...live, ASSISTANT_DISABLED: "1" }),
  ).toBe("off");
});

it("requires the configured demo database identity even with all guest switches enabled", () => {
  const demo = "room-ledger-demo.vercel.app";
  const guest = { ...owner, guest: true, guestUntil: Date.now() + 60000 };
  const demoEnv = {
    NODE_ENV: "production" as const,
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: demo,
    BETTER_AUTH_URL: `https://${demo}`,
    DATABASE_URL: "postgres://fixtures.example/synthetic",
    DEMO_DATABASE_FINGERPRINT: createHash("sha256")
      .update("fixtures.example/synthetic")
      .digest("hex"),
    ASSISTANT_GUEST: "1",
    ASSISTANT_LEDGER: "1",
    ASSISTANT_GEMINI: "1",
    GEMINI_API_KEY: "example",
  };
  expect(assistantAccessFor(guest, demo, demoEnv)).toBe("guest");
  expect(
    assistantAccessFor(guest, demo, {
      ...demoEnv,
      DATABASE_URL: "postgres://fixtures.example/other",
    }),
  ).toBe("off");
  expect(
    assistantAccessFor(guest, demo, {
      ...demoEnv,
      DEMO_DATABASE_FINGERPRINT: undefined,
    }),
  ).toBe("off");
});
