import { guestChatEnabled } from "@/assistant/access";
import { forgetGuest } from "@/assistant/guest";
import { getDatabase } from "@/db/client";
import { handleAuthRequest } from "@/lib/auth/auth";
import { getAuth, getCurrentUser } from "@/lib/auth/session";
import { getVault } from "@/lib/vault";

export async function POST(request: Request): Promise<Response> {
  const exiting =
    new URL(request.url).pathname === "/api/auth/sign-out" &&
    guestChatEnabled(request.headers.get("host"));
  const actor = exiting ? await getCurrentUser() : null;
  const response = await handleAuthRequest(getAuth(), request);
  if (response.ok && actor?.guest) {
    await forgetGuest(getDatabase(), getVault(), actor.sessionId).catch(() =>
      console.warn("Guest workspace cleanup deferred"),
    );
  }
  return response;
}
