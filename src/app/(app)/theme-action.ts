"use server";

import { refresh } from "next/cache";
import { saveTheme, type Theme, themeSchema } from "@/lib/theme";

export async function chooseTheme(theme: Theme): Promise<void> {
  await saveTheme(themeSchema.parse(theme));
  refresh();
}
