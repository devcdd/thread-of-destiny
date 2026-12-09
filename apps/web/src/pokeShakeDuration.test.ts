import { describe, expect, it } from "vitest";
import { shakeMsOf } from "./pokeShakeDuration";

describe("shakeMsOf", () => {
  it.each([
    [1, 400],
    [2, 800],
    [5, 800],
    [6, 1300],
    [19, 1300],
    [20, 1900],
    [49, 1900],
    [50, 2600],
    [200, 2600],
  ])("%i번 찌르면 %ims 흔든다", (pokes, ms) => {
    expect(shakeMsOf(pokes)).toBe(ms);
  });
});
