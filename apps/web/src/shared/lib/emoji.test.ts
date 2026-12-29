import { describe, expect, it } from "vitest";
import { splitEmoji } from "./emoji";

describe("splitEmoji", () => {
  it("이모지와 글자를 순서대로 나눈다", () => {
    expect(splitEmoji("🎂생일 2차🎉")).toEqual([
      { text: "🎂", isEmoji: true },
      { text: "생일 2차", isEmoji: false },
      { text: "🎉", isEmoji: true },
    ]);
  });

  it("국기와 가족처럼 여러 글자로 된 이모지를 쪼개지 않는다", () => {
    expect(splitEmoji("🇰🇷👨‍👩‍👧❤️").map(({ text }) => text)).toEqual(["🇰🇷", "👨‍👩‍👧", "❤️"]);
  });

  it("이모지가 없으면 그대로 둔다", () => {
    expect(splitEmoji("치과 3시")).toEqual([{ text: "치과 3시", isEmoji: false }]);
    expect(splitEmoji("")).toEqual([]);
  });
});
