import { headers } from "next/headers";
import { demoEnabled } from "@/lib/auth/demo";
import { hasPermission } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/session";

export function assistantAccessFor(
  actor: CurrentUser,
  host: string | null,
  env: NodeJS.ProcessEnv,
) {
  if (actor.guest || !hasPermission(actor.role, "records:write")) return "off";
  if (env.ASSISTANT_DISABLED !== undefined && env.ASSISTANT_DISABLED !== "0")
    return "off";
  if (demoEnabled(host, env)) return "staging";
  // Live access is limited to a status page pending outbound policy review.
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
  )
    return "owner-status";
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
  return access === "owner-status" ||
    (access === "staging" && env.ASSISTANT_FIXED_PRIVACY === "1")
    ? ("v1.5" as const)
    : undefined;
}
