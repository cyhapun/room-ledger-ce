import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const access = vi.hoisted(() => vi.fn());
vi.mock("@/assistant/access", () => ({ labAccess: access }));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ role: "admin" }),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("denies live access and verifies only the distinct backup on Staging", async () => {
  const send = vi.fn().mockResolvedValue(
    Response.json({
      name: "models/gemini-3.5-flash-lite",
      supportedGenerationMethods: ["generateContent"],
      extra: "private",
    }),
  );
  vi.stubGlobal("fetch", send);
  vi.stubEnv("ASSISTANT_GEMINI", "1");
  vi.stubEnv("GEMINI_API_KEY", "primary-fixture");
  vi.stubEnv("GEMINI_API_KEY_BACKUP", "primary-fixture");
  const request = new Request(
    "https://ledger.example/api/assistant/backup-check",
    {
      method: "POST",
      headers: { origin: "https://ledger.example", "x-room-chat": "1" },
    },
  );
  access.mockResolvedValueOnce(false).mockResolvedValue(true);
  expect((await POST(request)).status).toBe(403);
  expect(await (await POST(request)).json()).toEqual({
    status: "missing-or-identical",
  });
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("GEMINI_API_KEY_BACKUP", "backup-fixture");
  expect(await (await POST(request)).json()).toEqual({ status: "visible" });
  expect(send).toHaveBeenCalledWith(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite",
    expect.objectContaining({
      headers: { "x-goog-api-key": "backup-fixture" },
      redirect: "error",
    }),
  );
  expect((await POST(request)).status).toBe(429);
  expect(send).toHaveBeenCalledTimes(1);
});
