import { z } from "zod";
import {
  privacyModeSchema,
  referencesSchema,
  structuredInputSchema,
} from "@/assistant/privacy";
import { runChat } from "@/assistant/server";

const textRequest = z.strictObject({
  id: z.uuid(),
  revision: z.int().min(0).max(39),
  privacy: privacyModeSchema.optional(),
  structured: structuredInputSchema.optional(),
  references: referencesSchema.optional(),
  event: z.strictObject({ text: z.string().trim().min(1).max(180) }),
});

export async function POST(request: Request) {
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("x-room-chat") !== "1"
  )
    return new Response(null, { status: 403 });
  const input = textRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      function emit(value: unknown) {
        if (controller.desiredSize !== null)
          controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      }
      try {
        const result = await runChat(input.data, (label) => emit({ label }));
        emit({ result });
      } catch {
        emit({
          result: {
            error: "Không thể kết nối với trợ lý. Hãy tải lại để kiểm tra.",
          },
        });
      } finally {
        if (controller.desiredSize !== null) controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
