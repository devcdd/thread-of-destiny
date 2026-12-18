import { describe, expect, it } from "vitest";
import type { IOverlay } from "@/shared/lib/overlays";
import { pickEscapeTarget } from "./useEscapeKey";

const overlay = (order: number): IOverlay => ({ kind: "modal", order });

describe("pickEscapeTarget", () => {
  it("겹친 팝업은 맨 위 팝업만 Esc를 받는다", () => {
    const below = overlay(1);
    const top = overlay(3);
    const targets = [
      { name: "아래 팝업", order: 2, owner: below },
      { name: "위 팝업", order: 4, owner: top },
    ];
    expect(pickEscapeTarget(targets, top)?.name).toBe("위 팝업");
  });

  it("맨 위 팝업이 Esc로 닫히지 않으면 아래 팝업도 닫지 않는다", () => {
    const below = overlay(1);
    const top = overlay(3);
    expect(pickEscapeTarget([{ name: "아래 팝업", order: 2, owner: below }], top)).toBeUndefined();
  });

  it("아래 팝업이 나중에 Esc를 다시 걸어도 맨 위 팝업이 받는다", () => {
    const below = overlay(1);
    const top = overlay(2);
    const targets = [
      { name: "위 팝업", order: 3, owner: top },
      { name: "아래 팝업", order: 4, owner: below },
    ];
    expect(pickEscapeTarget(targets, top)?.name).toBe("위 팝업");
  });

  it("맨 위 팝업 안에서 연 펼침 목록이 팝업보다 먼저 닫힌다", () => {
    const top = overlay(1);
    const targets = [
      { name: "팝업", order: 2, owner: top },
      { name: "펼침 목록", order: 5 },
    ];
    expect(pickEscapeTarget(targets, top)?.name).toBe("펼침 목록");
  });

  it("팝업이 열리기 전에 걸어 둔 곳은 팝업이 떠 있는 동안 받지 않는다", () => {
    const top = overlay(3);
    expect(pickEscapeTarget([{ name: "뒤 화면 글쓰기 창", order: 2 }], top)).toBeUndefined();
  });

  it("팝업이 없으면 팝업에 딸리지 않은 곳 가운데 가장 나중 것이 받는다", () => {
    const targets = [
      { name: "먼저", order: 1 },
      { name: "나중", order: 2 },
    ];
    expect(pickEscapeTarget(targets, undefined)?.name).toBe("나중");
  });
});
