import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCollapsed, MOOD_REPLIES, moodFaceOf, moodInfoOf, MOODS } from "./mood";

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

// 알림은 서버가, 화면은 웹이 같은 말을 따로 적어 둔다.
describe("서버와 같은 이름", () => {
  const source = readFileSync(new URL("../../../../../server/internal/pet/pet_mood.go", import.meta.url), "utf8");
  const mapOf = (name: string) => {
    const [, body = ""] = new RegExp(`var ${name} = map\\[string\\]string\\{([\\s\\S]*?)\\n\\}`).exec(source) ?? [];
    return Object.fromEntries([...body.matchAll(/"(\w+)":\s*"([^"]+)"/g)].map(([, key, value]) => [key, value]));
  };

  it("고르는 상태", () => {
    expect(mapOf("petMoods")).toEqual(Object.fromEntries(MOODS.map(({ mood, label }) => [mood, label])));
  });

  it("상태에 하는 답", () => {
    expect(mapOf("petMoodReplies")).toEqual(Object.fromEntries(MOOD_REPLIES.map(({ reply, text }) => [reply, text])));
  });
});
