import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Shown once after a change was saved. `id` tells equal texts apart. */
export type SavedNotice = { id: string; text: string };

export const NOTICE_COOKIE = "saved-notice";
const MAX_AGE_SECONDS = 20;
const ID_LENGTH = 36;

/** Never put personal data of a tenant here: it is kept in a cookie. */
export async function leaveNotice(text: string): Promise<void> {
  (await cookies()).set(NOTICE_COOKIE, `${randomUUID()}${text}`, {
    maxAge: MAX_AGE_SECONDS,
    sameSite: "lax",
    // NoticeToast clears this non-sensitive message after rendering it.
    secure: process.env.BETTER_AUTH_URL?.startsWith("https://") ?? false,
  });
}

export async function readNotice(): Promise<SavedNotice | undefined> {
  const value = (await cookies()).get(NOTICE_COOKIE)?.value;
  return value
    ? { id: value.slice(0, ID_LENGTH), text: value.slice(ID_LENGTH) }
    : undefined;
}

/** Ends a form action that saved something. */
export async function finish(path: string, notice: string): Promise<never> {
  await leaveNotice(notice);
  redirect(path);
}
