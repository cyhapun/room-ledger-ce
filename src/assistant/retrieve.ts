import catalog from "../../knowledge/assistant.json";
import { normalize } from "./workflow";
export type Strategy = "all" | "keywords" | "workflow";
export type Guide = (typeof catalog)[number];
export function retrieve(
  query: string,
  strategy: Strategy,
  required: string[] = [],
): Guide[] {
  if (strategy === "all") return catalog;
  const text = ` ${normalize(query)} `;
  const words = new Set(normalize(query).split(" "));
  const ranked = catalog.map((guide) => {
    const phrases = guide.terms.map(normalize);
    const matches = phrases.filter((p) => text.includes(` ${p} `));
    const score =
      strategy === "workflow"
        ? Math.max(0, ...matches.map((p) => p.length)) +
          Number(required.includes(guide.id)) * 100
        : new Set(
            phrases.flatMap((p) => p.split(" ")).filter((w) => words.has(w)),
          ).size;
    return { guide, score };
  });
  return ranked
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.guide);
}
