import { describe, expect, it } from "vitest";
import { axisTicks } from "./scale";

describe("axisTicks", () => {
  it.each([
    [[], [0, 1]],
    [
      [0, 0],
      [0, 1],
    ],
    [[1], [0, 1]],
    [
      [3, 7],
      [0, 2, 4, 6, 8],
    ],
    [[41_000_000], [0, 20_000_000, 40_000_000, 60_000_000]],
    [
      [-5, 10],
      [-5, 0, 5, 10],
    ],
  ])("%j gives %j", (values, expected) => {
    expect(axisTicks(values)).toEqual(expected);
  });
});
