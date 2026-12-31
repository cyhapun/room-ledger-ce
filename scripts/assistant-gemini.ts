import { z } from "zod";
import { retrieve } from "@/assistant/retrieve";

// No server route, CLI text, database input or chat history can enter this corpus.
const cases = [
  { text: "Tạo hóa đơn phòng 9", expected: { intent: "invoice", room: 9 } },
  {
    text: "P8 điện 12548",
    expected: { intent: "reading", room: 8, index: 12548 },
  },
  { text: "Chuyển khoản rồi", expected: { intent: "clarify" } },
] as const;
const proposal = z.strictObject({
  intent: z.enum(["invoice", "reading", "clarify"]),
  room: z.int().min(1).max(99).optional(),
  index: z.int().min(0).max(99999999).optional(),
});
const response = z.object({
  candidates: z.tuple([
    z.object({
      finishReason: z.literal("STOP"),
      content: z.object({
        parts: z.tuple([
          z.object({
            functionCall: z.object({
              name: z.literal("propose"),
              args: proposal,
            }),
          }),
        ]),
      }),
    }),
  ]),
});

export async function evaluateGemini(
  config: { model: string; key: string },
  transport: typeof fetch,
) {
  if (!/^gemini-[a-z0-9.-]{1,60}$/.test(config.model) || !config.key)
    throw Error("Missing model or credential");
  const results: boolean[] = [];
  for (const sample of cases) {
    const guidance = retrieve(sample.text, "workflow").map(
      ({ rule, example }) => ({ rule, example }),
    );
    const payload = {
      systemInstruction: {
        parts: [
          {
            text: `Extract an invoice or meter request, otherwise clarify. Omit unknown values. Do not approve or execute anything. Guidance: ${JSON.stringify(guidance)}`,
          },
        ],
      },
      contents: [{ role: "user", parts: [{ text: sample.text }] }],
      tools: [
        {
          functionDeclarations: [
            {
              name: "propose",
              description: "Propose a synthetic intent only",
              parameters: {
                type: "OBJECT",
                properties: {
                  intent: {
                    type: "STRING",
                    enum: ["invoice", "reading", "clarify"],
                  },
                  room: { type: "INTEGER" },
                  index: { type: "INTEGER" },
                },
                required: ["intent"],
              },
            },
          ],
        },
      ],
      toolConfig: {
        functionCallingConfig: {
          mode: "ANY",
          allowedFunctionNames: ["propose"],
        },
      },
      generationConfig: { candidateCount: 1, maxOutputTokens: 512 },
    };
    const r = await transport(
      `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": config.key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!r.ok) throw Error("Provider unavailable");
    const parsed = response.safeParse(await r.json());
    if (!parsed.success) throw Error("Invalid proposal");
    const args = parsed.data.candidates[0].content.parts[0].functionCall.args;
    results.push(JSON.stringify(args) === JSON.stringify(sample.expected));
  }
  return results;
}
