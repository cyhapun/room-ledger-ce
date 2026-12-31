import { z } from "zod";

const kinds = ["room", "tenant", "contract", "invoice"] as const;
export type Mention = {
  kind: (typeof kinds)[number];
  id: string;
  label: string;
  detail?: string;
  room: number;
  period?: string;
  contractId?: string;
};
export const referenceSchema = z.strictObject({
  alias: z.string().regex(/^@ref_\d{1,2}_\d{1,2}$/),
  kind: z.enum(kinds),
  id: z.uuid(),
});
export type Reference = z.infer<typeof referenceSchema>;
export const referencesSchema = z.array(referenceSchema).max(8);
export type Span = { start: number; end: number; mention?: Mention };

export function replaceText(
  text: string,
  spans: Span[],
  start: number,
  end: number,
  replacement: string,
) {
  const shift = replacement.length - (end - start);
  return {
    text: text.slice(0, start) + replacement + text.slice(end),
    spans: spans.flatMap((span) =>
      span.end <= start
        ? [span]
        : span.start >= end
          ? [{ ...span, start: span.start + shift, end: span.end + shift }]
          : [],
    ),
  };
}

export function trackEdit(before: string, after: string, spans: Span[]) {
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = before.length;
  let newEnd = after.length;
  while (
    end > start &&
    newEnd > start &&
    before[end - 1] === after[newEnd - 1]
  ) {
    end--;
    newEnd--;
  }
  const updated = replaceText(
    before,
    spans,
    start,
    end,
    after.slice(start, newEnd),
  ).spans;
  const touched = spans.filter(
    (span) => !span.mention && span.start < end && span.end > start,
  );
  if (!touched.length) return updated;
  const first = Math.min(start, ...touched.map((span) => span.start));
  const last = Math.max(
    newEnd,
    ...touched.map((span) => span.end + newEnd - end),
  );
  return first < last ? [...updated, { start: first, end: last }] : updated;
}

export function prepareMessage(text: string, spans: Span[], revision: number) {
  const references: Reference[] = [];
  let message = text;
  const ordered = [...spans].sort((a, b) => b.start - a.start);
  for (const [index, span] of ordered.entries()) {
    const alias = `@ref_${revision}_${ordered.length - index}`;
    if (span.mention) {
      const { id, kind } = span.mention;
      references.unshift({ id, kind, alias });
    }
    message =
      message.slice(0, span.start) +
      (span.mention ? alias : "[Đã che]") +
      message.slice(span.end);
  }
  return { text: message.trim(), references };
}

export function showReferences(
  text: string,
  references: Reference[],
  options: Mention[],
) {
  return text.replace(/@ref_\d{1,2}_\d{1,2}(?!\d)/g, (alias) => {
    const ref = references.find((item) => item.alias === alias);
    const option = options.find(
      (item) => item.id === ref?.id && item.kind === ref.kind,
    );
    return option ? `@${option.label}` : alias;
  });
}

export function searchMentions(options: Mention[], query: string) {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d");
  const words = normalize(query.trim()).split(/\s+/);
  return options.filter((item) => {
    const label = normalize(`${item.label} ${item.detail ?? ""}`);
    return words.every((word) => label.includes(word));
  });
}

export const privacyModeSchema = z.union([
  z.boolean(),
  z.literal("v2"),
  z.literal("v1.5"),
]);
export type PrivacyMode = z.infer<typeof privacyModeSchema>;
export const structuredInputSchema = z.strictObject({
  period: z
    .string()
    .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)
    .optional(),
  index: z
    .string()
    .regex(/^\d{1,8}$/)
    .optional(),
});
