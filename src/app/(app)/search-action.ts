"use server";
import { requireUser } from "@/lib/auth/session";
import { privateSearch } from "@/lib/private-search";
export async function encodeSearch(input: string) {
  const user = await requireUser();
  if (typeof input !== "string" || input.length > 120)
    throw Error("Invalid search");
  return privateSearch(user.sessionId).encode(input);
}
