import { describe, expect, it } from "vitest";
import { matches, searchText } from "./search";

describe("matches", () => {
  it("ignores accents and case", () => {
    expect(matches("dang hoa", "Đặng Văn Hòa")).toBe(true);
    expect(matches("ĐẶNG", "đặng văn hòa")).toBe(true);
    expect(matches("binh", "Đặng Văn Hòa")).toBe(false);
  });

  it("looks for the words in all texts", () => {
    expect(matches("hoa 101", "Đặng Văn Hòa", null, "101")).toBe(true);
  });

  it("finds everything when nothing is searched for", () => {
    expect(matches("", "Phòng 1")).toBe(true);
  });
});

it("reads a search parameter", () => {
  expect(searchText(" an ")).toBe("an");
  expect(searchText(undefined)).toBe("");
  expect(searchText(["a", "b"])).toBe("");
});
