import { afterEach, describe, expect, it, vi } from "vitest";
import { lockBody, pageScrollY, scrollPageTo } from "./bodyLock";

/** 창 스크롤과 body 스타일만 흉내 낸다. body가 fixed인 동안 창은 움직이지 않고 스크롤이 0으로 읽힌다 */
const fakePage = (initialY: number) => {
  const style: Record<string, string> = {};
  let y = initialY;
  vi.stubGlobal("document", { body: { style } });
  vi.stubGlobal("window", {
    get scrollY() {
      return style.position === "fixed" ? 0 : y;
    },
    scrollTo: (_x: number, next: number) => {
      if (style.position !== "fixed") y = next;
    },
  });
  return style;
};

afterEach(() => vi.unstubAllGlobals());

describe("bodyLock", () => {
  it("붙잡은 동안에도 붙잡기 전 스크롤을 읽고, 풀면 그 자리로 돌아간다", () => {
    fakePage(2800);
    const unlock = lockBody();
    expect(window.scrollY).toBe(0);
    expect(pageScrollY()).toBe(2800);
    unlock();
    expect(window.scrollY).toBe(2800);
    expect(pageScrollY()).toBe(2800);
  });

  it("붙잡은 동안 옮긴 스크롤은 뒤에 비치는 화면과 풀 때 돌아갈 자리에 들어간다", () => {
    const style = fakePage(300);
    const unlock = lockBody();
    scrollPageTo(2800);
    expect(style.top).toBe("-2800px");
    expect(pageScrollY()).toBe(2800);
    unlock();
    expect(window.scrollY).toBe(2800);
  });

  it("붙잡지 않았으면 창을 바로 옮긴다", () => {
    fakePage(0);
    scrollPageTo(640);
    expect(window.scrollY).toBe(640);
  });

  it("여러 곳이 붙잡으면 마지막 것이 풀 때 푼다", () => {
    const style = fakePage(500);
    const unlockOuter = lockBody();
    const unlockInner = lockBody();
    unlockOuter();
    expect(style.position).toBe("fixed");
    unlockInner();
    expect(style.position).toBe("");
    expect(window.scrollY).toBe(500);
  });
});
