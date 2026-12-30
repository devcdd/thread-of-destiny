import { describe, expect, it } from "vitest";
import { bubbleLinesOf } from "./bubbleLines";

/** 한 글자를 10으로 잰다 */
const widthOf = (text: string) => [...text].length * 10;

describe("bubbleLinesOf", () => {
  it("폭에 들어가면 한 줄이다", () => {
    expect(bubbleLinesOf("보고 싶었어", widthOf, 100)).toEqual(["보고 싶었어"]);
  });

  it("띄어쓴 곳에서 나누고 줄 길이를 고르게 한다", () => {
    expect(bubbleLinesOf("오늘 저녁에 바닷가에서 같이 놀자", widthOf, 140)).toEqual(["오늘 저녁에", "바닷가에서 같이 놀자"]);
  });

  it("폭보다 긴 낱말은 글자에서 나누고 한 글자도 잃지 않는다", () => {
    const long = "ㅋ".repeat(30);
    const lines = bubbleLinesOf(long, widthOf, 140);
    expect(lines.join("")).toBe(long);
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(widthOf(line)).toBeLessThanOrEqual(140);
  });

  it("이모지를 반으로 자르지 않는다", () => {
    expect(bubbleLinesOf("💕💕💕💕", widthOf, 20)).toEqual(["💕💕", "💕💕"]);
  });
});
