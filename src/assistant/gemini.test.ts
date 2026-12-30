import { expect, it } from "vitest";
import { retrieve } from "@/assistant/retrieve";
import { evaluateGemini } from "../../scripts/assistant-gemini";

const config = { key: "mock", model: "gemini-mock" };
function output(args: unknown, name = "propose") {
  return Response.json({
    candidates: [
      {
        finishReason: "STOP",
        content: { parts: [{ functionCall: { name, args } }] },
      },
    ],
  });
}
it("limits requests to three fixed synthetic prompts with no approval tool", async () => {
  let count = 0;
  const fake: typeof fetch = async (url, init) => {
    expect(String(url)).not.toContain("key=");
    expect(init?.redirect).toBe("error");
    const body = JSON.parse(String(init?.body));
    expect(body.toolConfig.functionCallingConfig.allowedFunctionNames).toEqual([
      "propose",
    ]);
    return output(
      [
        { intent: "invoice", room: 9 },
        { intent: "reading", room: 8, index: 12548 },
        { intent: "clarify" },
      ][count++],
    );
  };
  expect(await evaluateGemini(config, fake)).toEqual([true, true, true]);
  expect(count).toBe(3);
});
it("stops on quota, unexpected tool, malformed or extra fields without retry", async () => {
  for (const response of [
    new Response(null, { status: 429 }),
    output({ intent: "invoice" }, "execute"),
    output({ intent: "invoice", confirm: true }),
    output({ intent: "invoice", room: 0 }),
    Response.json({}),
  ]) {
    let count = 0;
    await expect(
      evaluateGemini(config, async () => {
        count++;
        return response;
      }),
    ).rejects.toThrow();
    expect(count).toBe(1);
  }
});
it("pins required guidance ahead of optional matching examples", () => {
  expect(retrieve("P9 đổi công tơ", "workflow", ["existing"])[0].id).toBe(
    "existing",
  );
  expect(retrieve("P9 đổi công tơ", "workflow")[0].id).toBe("replacement");
  expect(retrieve("?", "workflow")).toEqual([]);
});
