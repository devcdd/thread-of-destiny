import { describe, expect, it } from "vitest";
import { isPremium, isSuperPremium } from "./premium";

describe("premium", () => {
  it("슈퍼 프리미엄은 프리미엄 기능도 쓴다", () => {
    expect(isPremium({ premiumTier: "super" })).toBe(true);
    expect(isSuperPremium({ premiumTier: "super" })).toBe(true);
  });

  it("프리미엄은 슈퍼 프리미엄 기능을 쓰지 못한다", () => {
    expect(isPremium({ premiumTier: "premium" })).toBe(true);
    expect(isSuperPremium({ premiumTier: "premium" })).toBe(false);
  });

  it("등급이 없거나 예전 서버면 프리미엄이 아니다", () => {
    expect(isPremium({ premiumTier: null })).toBe(false);
    expect(isPremium({})).toBe(false);
    expect(isPremium(undefined)).toBe(false);
  });
});
