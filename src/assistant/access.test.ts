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
