import { headers } from "next/headers";
import { demoEnabled } from "@/lib/auth/demo";
import { type CurrentUser, canWrite } from "@/lib/auth/session";
export async function labAccess(actor: CurrentUser) {
  return (
    !actor.guest &&
    canWrite(actor) &&
    demoEnabled((await headers()).get("host"))
  );
}
