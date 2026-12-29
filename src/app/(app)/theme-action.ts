"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { saveTheme, type Theme, themeSchema } from "@/lib/theme";

export async function chooseTheme(theme: Theme): Promise<void> {
  await requireUser();
  await saveTheme(themeSchema.parse(theme));
  refresh();
}
