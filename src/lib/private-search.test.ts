import { expect, it, vi } from "vitest";
import { privateSearch } from "./private-search";

it("keeps search terms out of links and expires them within a login", () => {
  const a = privateSearch("session-a", "test-key");
  const b = privateSearch("session-b", "test-key");
  const q = a.encode("Sample person");
  expect(q).not.toContain("Sample");
  expect(a.encode("Sample person")).not.toEqual(q);
  expect(a.read(q)).toEqual("Sample person");
  expect(b.read(q)).toBe("");
  expect(a.read("plaintext")).toBe("");
  expect(a.read(q.slice(0, -5))).toBe("");
  vi.useFakeTimers();
  try {
    vi.advanceTimersByTime(1800001);
    expect(a.read(q)).toBe("");
  } finally {
    vi.useRealTimers();
  }
});
