import { describe, expect, it } from "vitest";
import { threadStops } from "./threadColors";

describe("threadStops", () => {
  it("쓴 사람에 따라 실을 칠한다", () => {
    expect(threadStops("blue", "pink", { left: true, right: true })).toEqual(["blue", "pink"]);
    expect(threadStops("blue", "pink", { left: true, right: false })).toEqual(["blue", "blue"]);
    expect(threadStops("blue", "pink", { left: false, right: true })).toEqual(["pink", "pink"]);
    expect(threadStops("blue", "pink", { left: false, right: false })).toEqual(["var(--color-line)", "var(--color-line)"]);
  });
});
