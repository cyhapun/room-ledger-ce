"use server";
import { runChat } from "@/assistant/server";
export async function runRehearsal(input: unknown) {
  return runChat(input);
}
