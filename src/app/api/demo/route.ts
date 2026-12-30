import { NextResponse } from "next/server";
import {
  DEMO_COOKIE,
  DEMO_SECONDS,
  demoEnabled,
  demoSessions,
} from "@/lib/auth/demo";
import { getEnv } from "@/lib/env";

export function POST(request: Request) {
  if (!demoEnabled(request.headers.get("host")))
    return new Response(null, { status: 404 });
  const env = getEnv();
  const origin = new URL(env.BETTER_AUTH_URL).origin;
  if (
    request.headers.get("origin") !== origin ||
    request.headers.get("x-room-demo") !== "1"
  )
    return new Response(null, { status: 403 });
  const exit = new URL(request.url).searchParams.get("exit") === "1";
  const response = new NextResponse(null, {
    status: 204,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
  response.cookies.set(
    DEMO_COOKIE,
    exit ? "" : demoSessions(env.BETTER_AUTH_SECRET).issue(),
    {
      httpOnly: true,
      secure: origin.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      maxAge: exit ? 0 : DEMO_SECONDS,
    },
  );
  return response;
}
