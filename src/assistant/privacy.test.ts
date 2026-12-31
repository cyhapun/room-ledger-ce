import { describe, expect, it } from "vitest";
import {
  type Mention,
  prepareMessage,
  searchMentions,
  showReferences,
  trackEdit,
} from "./privacy";

const tenant: Mention = {
  id: "ef067a4c-067f-4750-a957-c4e63433c305",
  kind: "tenant",
  label: "Nguyễn Văn A",
  detail: "Phòng 5",
  room: 5,
};
const selected = { start: 0, end: 13, mention: tenant };

it("removes manual spans from the request, including after editing a mask", () => {
  const text = "Khách tên Thử Mẫu hỏi phòng.";
  const span = { start: 10, end: 17 };
  const changed = text.replace("Mẫu", "Khác");
  const spans = trackEdit(text, changed, [span]);
  expect(prepareMessage(changed, spans, 0)).toEqual({
    text: "Khách tên [Đã che] hỏi phòng.",
    references: [],
  });
});

describe("assistant mentions", () => {
  it("finds Vietnamese names without accents and distinguishes rooms", () => {
    expect(searchMentions([tenant], "nguyen phong 5")).toEqual([tenant]);
    expect(searchMentions([tenant], "nguyen phong 9")).toEqual([]);
  });

  it("preserves prose and sends a scoped reference without the display name", () => {
    const prepared = prepareMessage(
      "@Nguyễn Văn A còn thiếu gì?",
      [selected],
      2,
    );
    expect(prepared.text).toBe("@ref_2_1 còn thiếu gì?");
    expect(JSON.stringify(prepared)).not.toContain("Nguyễn");
    expect(showReferences(prepared.text, prepared.references, [tenant])).toBe(
      "@Nguyễn Văn A còn thiếu gì?",
    );
  });

  it("moves references after edits and discards an edited mention", () => {
    expect(
      trackEdit("@Nguyễn Văn A", "Chào @Nguyễn Văn A", [selected]),
    ).toEqual([{ ...selected, start: 5, end: 18 }]);
    expect(trackEdit("@Nguyễn Văn A", "@Nguyễn Văn B", [selected])).toEqual([]);
  });
});
