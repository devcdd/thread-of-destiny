import { describe, expect, it } from "vitest";
import { nextScreens, underScreenOf, type IScreenEntry } from "./screenStack";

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

  it("쌓아 두지 않은 곳으로 돌아가면 새로 만든다", () => {
    const stack = go(go(go(home, "/settings", 1), "/settings/stats", 2), "/calendar", 0);
    expect(stack.map(entry => [entry.id, entry.path])).toEqual([[4, "/calendar"]]);
  });
});
