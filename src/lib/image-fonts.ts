import { readFile } from "node:fs/promises";
import { join } from "node:path";

async function font(name: string, weight: 400 | 700, file: string) {
  const path = join(
    process.cwd(),
    "node_modules/@fontsource/inter/files",
    file,
  );
  return { name, weight, style: "normal" as const, data: await readFile(path) };
}

let fonts: ReturnType<typeof loadFonts> | undefined;

function loadFonts() {
  return Promise.all([
    font("Inter latin", 400, "inter-latin-400-normal.woff"),
    font("Inter latin", 700, "inter-latin-700-normal.woff"),
    font("Inter vietnamese", 400, "inter-vietnamese-400-normal.woff"),
    font("Inter vietnamese", 700, "inter-vietnamese-700-normal.woff"),
  ]);
}

export function imageFonts() {
  fonts ??= loadFonts();
  return fonts;
}
