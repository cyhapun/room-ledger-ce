/** "Đặng Văn Hòa" becomes "dang van hoa", so that accents may be left out. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

/** Whether the texts together have every word that was searched for. */
export function matches(
  search: string,
  ...texts: (string | null | undefined)[]
): boolean {
  const content = plain(texts.filter(Boolean).join(" "));
  return plain(search)
    .split(/\s+/)
    .every((word) => content.includes(word));
}

/** A search parameter as text. Missing or repeated ones count as empty. */
export function searchText(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}
