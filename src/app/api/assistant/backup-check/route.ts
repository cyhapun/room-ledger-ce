import { labAccess } from "@/assistant/access";
import { requireUser } from "@/lib/auth/session";

let nextCheck = 0;
export async function POST(request: Request) {
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("x-room-chat") !== "1"
  )
    return new Response(null, { status: 403 });
  const actor = await requireUser();
  if (
    actor.role !== "admin" ||
    !(await labAccess(actor)) ||
    process.env.ASSISTANT_GEMINI !== "1"
  )
    return new Response(null, { status: 403 });

  const key = process.env.GEMINI_API_KEY_BACKUP?.trim();
  if (!key || key === process.env.GEMINI_API_KEY?.trim())
    return Response.json({ status: "missing-or-identical" });
  if (Date.now() < nextCheck) return new Response(null, { status: 429 });
  nextCheck = Date.now() + 60000;
  const model = "models/gemini-3.5-flash-lite";
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${model}`,
      {
        headers: { "x-goog-api-key": key },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok)
      return Response.json({ status: "rejected", http: response.status });
    const data = await response.json();
    return Response.json({
      status:
        data?.name === model &&
        Array.isArray(data.supportedGenerationMethods) &&
        data.supportedGenerationMethods.includes("generateContent")
          ? "visible"
          : "unverified",
    });
  } catch {
    return Response.json({ status: "unavailable" });
  }
}
