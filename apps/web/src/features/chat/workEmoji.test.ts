import { describe, expect, it } from "vitest";
import { spellEmoji } from "./workEmoji";

describe("spellEmoji", () => {
  it.each([
    ["💕", "(하트)"],
    ["사랑해❤️ 이따 봐", "사랑해(하트) 이따 봐"],
    ["좋아♥ 좋아♡", "좋아(하트) 좋아(하트)"],
    ["❤️‍🔥", "(하트)"],
    ["👍🏽", "(엄지)"],
    ["🤷‍♀️", "(으쓱)"],
    ["👨‍👩‍👧", "(사람)"],
    ["🇰🇷", "(국기)"],
    ["1️⃣ 치킨 2️⃣ 피자", "(1) 치킨 (2) 피자"],
  ])("%s를 %s로 적는다", (text, spelled) => {
    expect(spellEmoji(text)).toBe(spelled);
  });

  it("잇따라 붙은 이모지는 이름이 같으면 한 번만 적는다", () => {
    expect(spellEmoji("💕💖😘 😂🤣🎉")).toBe("(하트) (웃음)(축하)");
  });

  it("이름을 정하지 않은 이모지도 그림으로 남기지 않는다", () => {
    expect(spellEmoji("🪬🧿")).toBe("(이모지)");
  });

  it("숫자와 글자로 쓰는 기호는 그대로 둔다", () => {
    const text = "3시 #1 * ▶ ㅋㅋ ㅠㅠ ™ :)";
    expect(spellEmoji(text)).toBe(text);
  });
});
