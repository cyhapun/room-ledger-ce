import { describe, expect, it } from "vitest";
import { interpretWithGemini, minimize } from "./llm";
import { start, step } from "./workflow";

const config = { key: "fake", model: "gemini-3.5-flash-lite" };
const output =
  (value: unknown): typeof fetch =>
  async () =>
    Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(value) }] },
        },
      ],
    });
const prior = step(start, { text: "Tạo hóa đơn phòng 9" }, 1000);

describe("Gemini rehearsal", () => {
  it("masks private words and numeric spans before sending", () => {
    const result = minimize("Tui nhầm á, 12333. Khách Nguyễn Ánh 0901234567");
    expect(result.textForModel).toBe("tui nham a, n1 . _ _ _ n2");
    expect(result.numbers).toEqual(["12333", "0901234567"]);
  });
  it("uses the current task and revalidates the model's proposed index", async () => {
    const correction = await interpretWithGemini(
      prior,
      "tui nhầm á, 12333",
      config,
      output({ intent: "index", index: "n1" }),
    );
    const result = step(prior, { text: correction }, 1000);
    expect(result.status).toBe("falling");
    expect(result.actions).not.toContain("confirm");
    const dotted = await interpretWithGemini(
      prior,
      "12.548",
      config,
      output({ intent: "index", index: "n1" }),
    );
    expect(step(prior, { text: dotted }, 1000).status).toBe("meterFormat");
  });
  it("rejects invented or unchecked references and actions", async () => {
    for (const bad of [
      { intent: "index", index: "n2" },
      { intent: "confirm" },
      { intent: "index", index: "n1", confirm: true },
    ]) {
      await expect(
        interpretWithGemini(prior, "12548", config, output(bad)),
      ).rejects.toThrow();
    }
    expect(
      await interpretWithGemini(
        prior,
        "12333 hay 12548",
        config,
        output({ intent: "index", index: "n1" }),
      ),
    ).toBe("?");
  });
  it("keeps the user's confirmation outside the provider response", async () => {
    const preview = step(prior, { text: "12548" }, 1000);
    const ack = await interpretWithGemini(
      preview,
      "đồng ý",
      config,
      output({ intent: "acknowledge" }),
    );
    expect(step(preview, { text: ack }, 1000).status).toBe("preview");
    await expect(
      interpretWithGemini(
        prior,
        "12548",
        config,
        async () => new Response(null, { status: 429 }),
      ),
    ).rejects.toThrow("Gemini");
  });
});

it("distinguishes quota, permissions and upstream errors", async () => {
  for (const [status, message] of [
    [429, "giới hạn lượt gọi"],
    [403, "chưa truy cập được model"],
    [503, "lỗi tạm thời"],
    [400, "không chấp nhận yêu cầu"],
  ] as const) {
    await expect(
      interpretWithGemini(
        prior,
        "12548",
        config,
        async () => new Response("example private upstream error", { status }),
      ),
    ).rejects.toThrow(message);
  }
});
