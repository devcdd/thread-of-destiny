import { describe, expect, it } from "vitest";
import { closeOverlay, isOverlayOpen, openOverlay, topOverlay, type IOverlay } from "./overlays";

describe("overlays", () => {
  it("화면이 숨었다가 다시 보여서 안쪽 팝업부터 도로 열려도 처음 연 순서를 지킨다", () => {
    const outer: IOverlay = { kind: "photo", order: 0 };
    const inner: IOverlay = { kind: "modal", order: 0 };
    openOverlay(outer);
    openOverlay(inner);
    closeOverlay(inner);
    closeOverlay(outer);
    expect(isOverlayOpen()).toBe(false);
    openOverlay(inner);
    openOverlay(outer);
    expect(topOverlay()).toBe(inner);
    closeOverlay(inner);
    expect(topOverlay()).toBe(outer);
    closeOverlay(outer);
  });
});
