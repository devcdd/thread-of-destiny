import { describe, expect, it } from "vitest";
import { isCollapsed, moodFaceOf, moodInfoOf } from "./mood";

describe("moodFaceOf", () => {
  // 이것저것 탭의 카드가 이 표정을 그대로 크게 그린다.
  it("게이지가 모두 0이어도 엎어진 모습을 고르지 않는다", () => {
    const empty = { fullness: 0, energy: 0, happiness: 0 };
    expect(isCollapsed(empty)).toBe(true);
    expect(moodFaceOf(empty)).not.toHaveProperty("collapsed");
  });

  it("주인이 고른 상태가 바닥난 게이지 표정보다 먼저다", () => {
    const happy = moodInfoOf("happy")!;
    expect(moodFaceOf({ fullness: 0, energy: 50, happiness: 50 }, happy)).toEqual(happy.face);
  });
});
