import { describe, expect, it } from "vitest";
import { hasPremiumLevel } from "./premium";

describe("hasPremiumLevel", () => {
  it("슈퍼 프리미엄은 프리미엄 기능도 쓴다", () => {
    expect(hasPremiumLevel({ premiumLevel: "super" }, "premium")).toBe(true);
    expect(hasPremiumLevel({ premiumLevel: "super" }, "super")).toBe(true);
  });

  it("프리미엄은 슈퍼 프리미엄 기능을 쓰지 못한다", () => {
    expect(hasPremiumLevel({ premiumLevel: "premium" }, "premium")).toBe(true);
    expect(hasPremiumLevel({ premiumLevel: "premium" }, "super")).toBe(false);
  });

  it("등급을 모르면 일반으로 본다", () => {
    expect(hasPremiumLevel({ premiumLevel: "general" }, "premium")).toBe(false);
    expect(hasPremiumLevel({}, "premium")).toBe(false);
    expect(hasPremiumLevel(undefined, "super")).toBe(false);
    expect(hasPremiumLevel(undefined, "general")).toBe(true);
  });
});
