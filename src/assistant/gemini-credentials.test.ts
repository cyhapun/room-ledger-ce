import { expect, it, vi } from "vitest";
import {
  geminiBackupKey,
  geminiCredentialTransport,
} from "./gemini-credentials";

const endpoint =
  "https://generativelanguage.googleapis.com/v1beta/models/example:generateContent";
const primary = {
  headers: { "x-goog-api-key": "main-fixture" },
  body: "synthetic",
};

function error(status: number, reason: string) {
  return Response.json(
    {
      error: {
        details: [
          { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason },
        ],
      },
    },
    { status },
  );
}

it.each(["API_KEY_INVALID", "API_KEY_EXPIRED"])(
  "switches once within a turn for %s",
  async (reason) => {
    const consume = vi.fn();
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(error(400, reason))
      .mockImplementation(async (_url, init) => {
        expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(
          "backup-fixture",
        );
        expect(init?.body).toBe("synthetic");
        return new Response(null, { status: 200 });
      });
    const request = geminiCredentialTransport(
      "main-fixture",
      "backup-fixture",
      consume,
      send,
    );
    expect((await request(endpoint, primary)).status).toBe(200);
    expect((await request(endpoint, primary)).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(3);
    expect(consume).toHaveBeenCalledTimes(1);
  },
);

it.each([
  [429, "API_KEY_INVALID"],
  [403, "API_KEY_SERVICE_BLOCKED"],
  [503, "UNAVAILABLE"],
] as const)("leaves HTTP %s on the primary path", async (status, reason) => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(error(status, reason));
  const count = vi.fn();
  const request = geminiCredentialTransport(
    "main-fixture",
    "backup-fixture",
    count,
    send,
  );
  expect((await request(endpoint, primary)).status).toBe(status);
  expect(send).toHaveBeenCalledTimes(1);
  expect(count).not.toHaveBeenCalled();
});

it("keeps the original transport for a missing or identical backup", () => {
  const send = vi.fn<typeof fetch>();
  expect(
    geminiCredentialTransport("main-fixture", undefined, vi.fn(), send),
  ).toBe(send);
  expect(
    geminiCredentialTransport("main-fixture", "main-fixture", vi.fn(), send),
  ).toBe(send);
});

it("honors the request budget before making a backup request", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(error(400, "API_KEY_INVALID"));
  const request = geminiCredentialTransport(
    "main-fixture",
    "backup-fixture",
    () => {
      throw new Error("budget exhausted");
    },
    send,
  );
  await expect(request(endpoint, primary)).rejects.toThrow("budget exhausted");
  expect(send).toHaveBeenCalledTimes(1);
});

it("isolates live and staging backup credentials", () => {
  const env = {
    NODE_ENV: "test",
    GEMINI_API_KEY: "demo",
    GEMINI_API_KEY_BACKUP: "demo2",
    ASSISTANT_LIVE_GEMINI_API_KEY_BACKUP: " live2 ",
  } as const;
  expect(geminiBackupKey("live", "live", env)).toBe("live2");
  expect(geminiBackupKey("staging", "demo", env)).toBe("demo2");
  expect(
    geminiBackupKey("staging", "demo", {
      ...env,
      GEMINI_API_KEY_BACKUP: undefined,
    }),
  ).toBeUndefined();
  for (const value of [undefined, "  ", " live ", "demo", " demo2 "]) {
    expect(
      geminiBackupKey("live", "live", {
        ...env,
        ASSISTANT_LIVE_GEMINI_API_KEY_BACKUP: value,
      }),
    ).toBeUndefined();
  }
});
