import { describe, expect, it } from "vitest";
import { isSoloEmoji } from "./soloEmoji";

describe("isSoloEmoji", () => {
  it.each(["😀", "❤️", "❤", "👍🏽", "👨‍👩‍👧", "❤️‍🔥", "🇰🇷", "1️⃣", " 🥰 "])("%s는 이모지 하나다", body => {
    expect(isSoloEmoji(body)).toBe(true);
  });
  it.each(["", "1", "#", "ㅋ", "™", "😀😀", "😀 안녕", "🇰🇷🇰🇷", "🇰"])("%s는 이모지 하나가 아니다", body => {
    expect(isSoloEmoji(body)).toBe(false);
  });
});
