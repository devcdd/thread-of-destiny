import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLiveShareAllowed, rememberLiveShareAllowed } from "./liveSharePermission";

describe("지도를 열 때마다 위치를 보여 주는 허용", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("허용하기 전에는 꺼져 있고, 끄면 다시 꺼진다", () => {
    expect(isLiveShareAllowed("서연")).toBe(false);
    rememberLiveShareAllowed("서연", true);
    expect(isLiveShareAllowed("서연")).toBe(true);
    rememberLiveShareAllowed("서연", false);
    expect(isLiveShareAllowed("서연")).toBe(false);
  });

  it("상대가 바뀌면 예전 상대에게 한 허용을 따르지 않는다", () => {
    rememberLiveShareAllowed("서연", true);
    expect(isLiveShareAllowed("지우")).toBe(false);
    expect(isLiveShareAllowed("서연")).toBe(true);
  });

  it("상대를 남기지 않던 때의 허용은 지금 상대에게 한 것으로 이어 받는다", () => {
    saved.set("tod.liveShareWhileMap", "true");
    expect(isLiveShareAllowed("서연")).toBe(true);
    expect(isLiveShareAllowed("서연")).toBe(true);
    expect(isLiveShareAllowed("지우")).toBe(false);
  });
});
