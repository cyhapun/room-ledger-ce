import { headers } from "next/headers";
import { demoEnabled } from "@/lib/auth/demo";
import { hasPermission } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/session";

export function guestChatEnabled(
  host: string | null,
  env: NodeJS.ProcessEnv = process.env,
) {
  return (
    demoEnabled(host, env) &&
    env.ASSISTANT_GUEST === "1" &&
    env.ASSISTANT_GEMINI === "1" &&
    env.ASSISTANT_LEDGER === "1" &&
    !!env.GEMINI_API_KEY?.trim() &&
    (env.ASSISTANT_DISABLED === undefined || env.ASSISTANT_DISABLED === "0")
  );
}

export function assistantAccessFor(
  actor: CurrentUser,
  host: string | null,
  env: NodeJS.ProcessEnv,
) {
  if (actor.guest)
    return actor.guestUntil &&
      actor.guestUntil > Date.now() &&
      guestChatEnabled(host, env)
      ? "guest"
      : "off";
  if (!hasPermission(actor.role, "records:write")) return "off";
  if (env.ASSISTANT_DISABLED !== undefined && env.ASSISTANT_DISABLED !== "0")
    return "off";
  if (demoEnabled(host, env)) return "staging";
  if (
    env.ASSISTANT_OWNER_PREVIEW === "1" &&
    actor.role === "admin" &&
    actor.id &&
    actor.id === env.ASSISTANT_OWNER_ID &&
    env.VERCEL_ENV === "production" &&
    host &&
    host !== "room-ledger-demo.vercel.app" &&
    host === env.VERCEL_PROJECT_PRODUCTION_URL &&
    env.BETTER_AUTH_URL?.replace(/\/$/, "") === `https://${host}`
  ) {
    return env.ASSISTANT_GEMINI === "1" &&
      env.ASSISTANT_LEDGER === "1" &&
      env.ASSISTANT_LIVE_GEMINI_API_KEY?.trim() &&
      env.ASSISTANT_LIVE_GEMINI_API_KEY.trim() !== env.GEMINI_API_KEY?.trim() &&
      env.ASSISTANT_LIVE_GEMINI_API_KEY.trim() !==
        env.GEMINI_API_KEY_BACKUP?.trim()
      ? "live"
      : "owner-status";
  }
  return "off";
}

export async function assistantAccess(actor: CurrentUser) {
  return assistantAccessFor(actor, (await headers()).get("host"), process.env);
}

export async function labAccess(actor: CurrentUser) {
  return (await assistantAccess(actor)) === "staging";
}

export function fixedAssistantPrivacy(
  access: Awaited<ReturnType<typeof assistantAccess>>,
  env: NodeJS.ProcessEnv = process.env,
) {
  return access === "guest" ||
    access === "live" ||
    access === "owner-status" ||
    (access === "staging" && env.ASSISTANT_FIXED_PRIVACY === "1")
    ? ("v1.5" as const)
    : undefined;
}
