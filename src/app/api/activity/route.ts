import { getDatabase } from "@/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import {
  approximateLocation,
  recordActivity,
} from "@/lib/auth/session-details";

export async function POST(request: Request) {
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("x-room-activity") !== "1"
  )
    return new Response(null, { status: 403 });
  const actor = await getCurrentUser();
  if (!actor || actor.guest) return new Response(null, { status: 401 });
  await recordActivity(
    getDatabase(),
    actor,
    approximateLocation(request.headers),
  );
  return new Response(null, { status: 204 });
}
