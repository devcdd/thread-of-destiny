import { describe, expect, it } from "vitest";
import { claimableRewardOf } from "./levelReward";

describe("claimableRewardOf", () => {
  it("오른 레벨까지 받지 않은 보상만 더한다", () => {
    const rewards = [
      { level: 2, points: 100, claimed: true },
      { level: 3, points: 150, claimed: false },
      { level: 4, points: 200, claimed: false },
      { level: 5, points: 750, claimed: false },
    ];
    expect(claimableRewardOf({ level: 4, rewards })).toBe(350);
    expect(claimableRewardOf({ level: 2, rewards })).toBe(0);
  });

  it("보상을 보내지 않는 예전 서버나 아직 받지 못한 때는 0이다", () => {
    expect(claimableRewardOf({ level: 9 })).toBe(0);
    expect(claimableRewardOf(undefined)).toBe(0);
  });
});
