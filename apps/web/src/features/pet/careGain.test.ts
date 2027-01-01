import { describe, expect, it } from "vitest";
import { heldStats, raiseOf, withGain, withOwed, type ICareGain, type TOwed } from "./careGain";

const stats = { fullness: 40, energy: 100, happiness: 50 };

describe("raiseOf", () => {
  it("게이지가 가득 차 있으면 오르지 않는다", () => {
    expect(raiseOf("sleep", stats, {})).toBe(0);
  });

  it("거의 찬 게이지는 남은 만큼만 오른다", () => {
    expect(raiseOf("feed", stats, {})).toBe(60);
  });

  it("연타를 모으는 동안에도 앞서 누른 것까지 쳐서 100에서 멈춘다", () => {
    let owed: TOwed = {};
    const raised = [1, 2, 3, 4].map(() => {
      const amount = raiseOf("hug", stats, owed);
      owed = withOwed(owed, "hug", amount);
      return amount;
    });
    expect(raised).toEqual([20, 20, 10, 0]);
  });

  it("다른 게이지에 모은 것은 치지 않는다", () => {
    expect(raiseOf("snack", stats, { happiness: 50 })).toBe(12);
  });
});

describe("withGain", () => {
  const first = withGain(undefined, "hug", { amount: 20 }, 1)!;

  it("같은 돌보기를 이으면 쌓고 처음부터 다시 띄우지 않는다", () => {
    expect(withGain(first, "hug", { amount: 20 }, 2)).toMatchObject({ key: 1, amount: 40, xp: 0 });
  });

  it("서버가 답한 애정을 떠 있는 것에 붙인다", () => {
    expect(withGain(first, "hug", { xp: 30 }, 2)).toMatchObject({ key: 1, amount: 20, xp: 30 });
  });

  it("오른 것이 없으면 새로 띄우지 않는다", () => {
    expect(withGain(undefined, "pat", { amount: 0 }, 2)).toBeUndefined();
    expect(withGain(first, "hug", { amount: 0 }, 2)).toBe(first);
  });

  it("다른 돌보기나 사라지는 중인 것에는 쌓지 않는다", () => {
    const leaving: ICareGain = { ...first, isLeaving: true };
    expect(withGain(first, "pat", { amount: 1 }, 2)).toMatchObject({ key: 2, amount: 1, gauge: "happiness" });
    expect(withGain(leaving, "hug", { amount: 20 }, 3)).toMatchObject({ key: 3, amount: 20, isLeaving: false });
  });
});

describe("heldStats", () => {
  const before = { fullness: 46, energy: 100, happiness: 50 };

  it("서버 답이 먼저 와도 붙든 게이지만 돌보기 전 값으로 보인다", () => {
    expect(heldStats({ fullness: 100, energy: 100, happiness: 70 }, { gauge: "fullness", value: 46 })).toEqual({ ...before, happiness: 70 });
  });

  it("붙든 사이에 줄어든 게이지는 올려 그리지 않고, 놓으면 실제 값이다", () => {
    expect(heldStats({ ...before, fullness: 40 }, { gauge: "fullness", value: 46 }).fullness).toBe(40);
    expect(heldStats(before, undefined)).toBe(before);
  });
});
