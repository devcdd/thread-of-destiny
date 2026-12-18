import { describe, expect, it } from "vitest";
import {
  decidesBack,
  isUpward,
  markUpward,
  nextScreens,
  settleMs,
  swipeVelocity,
  takeUpward,
  underScreenOf,
  upwardMoveOf,
  type IScreenEntry,
} from "./screenStack";

const keepAll = (_path: string) => true;
const go = (stack: IScreenEntry[], path: string, depth: number, { leavingScrollY = 0, keep = keepAll } = {}) =>
  nextScreens(stack, { path, depth, leavingScrollY, newId: Math.max(...stack.map(entry => entry.id)) + 1, keep });

const home: IScreenEntry[] = [{ id: 1, path: "/", depth: 0, scrollY: 0 }];

describe("화면 스택", () => {
  it("앞으로 가면 지금 화면을 떠날 때의 스크롤과 함께 숨겨 쌓는다", () => {
    const stack = go(home, "/settings", 1, { leavingScrollY: 420 });
    expect(stack).toEqual([
      { id: 1, path: "/", depth: 0, scrollY: 420 },
      { id: 2, path: "/settings", depth: 1, scrollY: 0 },
    ]);
    expect(underScreenOf(stack)?.id).toBe(1);
  });

  it("뒤로 가면 쌓아 둔 화면을 그대로 꺼낸다", () => {
    const stack = go(go(go(home, "/settings", 1, { leavingScrollY: 420 }), "/settings/stats", 2), "/settings", 1);
    expect(stack.map(entry => entry.id)).toEqual([1, 2]);
  });

  it("같은 화면에서 쿼리스트링만 바뀌면 화면을 새로 만들지 않는다", () => {
    const stack = go(home, "/?day=2026-12-01", 0);
    expect(stack).toEqual([{ id: 1, path: "/?day=2026-12-01", depth: 0, scrollY: 0 }]);
  });

  it("주소를 바꿔치기하면 지금 화면만 바꾸고 아래는 남긴다", () => {
    const stack = go(go(home, "/settings", 1), "/gifts/box", 1);
    expect(stack.map(entry => [entry.id, entry.path])).toEqual([
      [1, "/"],
      [3, "/gifts/box"],
    ]);
  });

  it("남겨 두지 않는 화면은 떠날 때 버려서 밀어 돌아갈 화면이 없다", () => {
    const stack = go(go(home, "/gifts/pet", 1), "/gifts/shop", 2, { keep: path => path !== "/gifts/pet" });
    expect(stack.map(entry => entry.path)).toEqual(["/", "/gifts/shop"]);
    expect(underScreenOf(stack)).toBeUndefined();
  });

  it("윗 단계로 바꿔치기하면 새 화면 밑에는 원래 앞 화면이 남는다", () => {
    const stack = go(go(home, "/decide/abc/chat", 1), "/decide/abc", 1);
    expect(stack.map(entry => [entry.id, entry.path])).toEqual([
      [1, "/"],
      [3, "/decide/abc"],
    ]);
    expect(underScreenOf(stack)?.path).toBe("/");
  });

  it("쌓아 두지 않은 곳으로 돌아가면 새로 만든다", () => {
    const stack = go(go(go(home, "/settings", 1), "/settings/stats", 2), "/calendar", 0);
    expect(stack.map(entry => [entry.id, entry.path])).toEqual([[4, "/calendar"]]);
  });
});

describe("밀어서 뒤로 가기", () => {
  it("떼기 직전의 움직임으로 속도를 잰다", () => {
    const samples = [
      { x: 0, t: 0 },
      { x: 10, t: 300 },
      { x: 60, t: 350 },
      { x: 110, t: 400 },
    ];
    expect(swipeVelocity(samples, 400)).toBeCloseTo(1);
  });

  it("멈췄다가 떼면 속도가 없다", () => {
    const samples = [
      { x: 0, t: 0 },
      { x: 200, t: 100 },
    ];
    expect(swipeVelocity(samples, 400)).toBe(0);
    expect(swipeVelocity([{ x: 200, t: 390 }], 400)).toBe(0);
  });

  it("빠르게 튕기면 조금만 밀어도 뒤로 가고, 천천히 밀면 폭의 35%를 넘겨야 간다", () => {
    expect(decidesBack(40, 0.8, 393)).toBe(true);
    expect(decidesBack(10, 0.8, 393)).toBe(false);
    expect(decidesBack(130, 0, 393)).toBe(false);
    expect(decidesBack(150, 0, 393)).toBe(true);
  });

  it("많이 밀었어도 왼쪽으로 되돌려 튕기면 제자리로 돌아간다", () => {
    expect(decidesBack(300, -0.6, 393)).toBe(false);
  });

  it("빠르게 튕길수록 남은 거리를 빨리 가고, 너무 짧거나 길지 않게 자른다", () => {
    expect(settleMs(200, 2, 393)).toBe(225);
    expect(settleMs(200, 10, 393)).toBe(160);
    expect(settleMs(393, 0, 393)).toBe(420);
    expect(settleMs(393, 0.1, 393)).toBe(420);
    expect(settleMs(40, -1, 393)).toBeLessThan(230);
  });
});

describe("윗 단계로 올라가기", () => {
  it("바로 앞 화면이 그 주소일 때만 뒤로 간다", () => {
    expect(upwardMoveOf("/decide/abc", "/decide/abc")).toBe("back");
    expect(upwardMoveOf("/decide/abc", "/")).toBe("replace");
    expect(upwardMoveOf("/decide", "/decide?view=archived")).toBe("replace");
    expect(upwardMoveOf("/settings", undefined)).toBe("replace");
  });

  it("올라간다는 알림은 그 주소에 한 번만 쓰이고 지워진다", () => {
    markUpward("/decide/abc");
    expect(takeUpward("/settings")).toBe(false);
    expect(takeUpward("/decide/abc")).toBe(false);
    markUpward("/decide/abc");
    expect(takeUpward("/decide/abc")).toBe(true);
    expect(takeUpward("/decide/abc")).toBe(false);
  });
});

describe("윗 단계 주소", () => {
  it("주소가 한 단계 위면 윗 단계다", () => {
    expect(isUpward("/decide/abc/chat", "/decide/abc")).toBe(true);
    expect(isUpward("/settings/stats/photos?who=mine", "/settings/stats")).toBe(true);
    expect(isUpward("/decide/abc", "/decide?view=archived")).toBe(true);
  });

  it("더 들어가거나 옆으로 가는 주소는 윗 단계가 아니다", () => {
    expect(isUpward("/settings", "/settings/stats")).toBe(false);
    expect(isUpward("/settings", "/gifts")).toBe(false);
    expect(isUpward("/settings/stats", "/settings/stats?who=mine")).toBe(false);
    expect(isUpward("/decided", "/decide")).toBe(false);
  });
});
