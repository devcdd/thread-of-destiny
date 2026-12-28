import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeOverlay, openOverlay, type IOverlay } from "@/shared/lib/overlays";
import { handleBackButton } from "./backButton";
import { setLeaveGuard } from "./router";
import { setStackHandle } from "./screenStack";

vi.mock("./appVersion", () => ({ hasNewVersion: () => false }));

const back = vi.fn();
const replaceState = vi.fn();

const at = (path: string, depth: number) => {
  const [pathname, query] = path.split("?");
  vi.stubGlobal("location", { pathname, search: query ? `?${query}` : "" });
  vi.stubGlobal("history", { state: { depth }, back, replaceState });
  vi.stubGlobal("window", { scrollY: 0, scrollTo: vi.fn() });
};

beforeEach(() => {
  back.mockClear();
  replaceState.mockClear();
  setStackHandle(undefined);
});

afterEach(() => {
  setLeaveGuard(undefined);
  vi.unstubAllGlobals();
});

describe("handleBackButton", () => {
  it("끄적끄적 탭의 첫 화면이면 앱에 맡긴다", () => {
    at("/", 0);
    expect(handleBackButton()).toBe(false);
    expect(back).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("다른 탭의 첫 화면이면 끄적끄적 탭으로 간다", () => {
    at("/calendar", 0);
    expect(handleBackButton()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith({ depth: 0 }, "", "/");
    expect(back).not.toHaveBeenCalled();
  });

  it("앞 화면이 있으면 돌아간다", () => {
    at("/settings", 1);
    expect(handleBackButton()).toBe(true);
    expect(back).toHaveBeenCalledOnce();
  });

  it("알림으로 바로 연 화면은 그 화면이 속한 탭의 첫 화면으로 간다", () => {
    at("/gifts/foods?item=0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f", 0);
    expect(handleBackButton()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith({ depth: 0 }, "", "/gifts");
  });

  it("알림으로 바로 연 채팅이면 끄적끄적 탭으로 간다", () => {
    at("/decide", 0);
    expect(handleBackButton()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith({ depth: 0 }, "", "/");
  });

  it("링크로 연 초대 화면에서는 앱에 맡긴다", () => {
    at("/invite?code=abc", 0);
    expect(handleBackButton()).toBe(false);
  });

  it("쓰던 내용이 있으면 돌아가기 전에 묻는다", () => {
    at("/calendar/new", 1);
    const guard = vi.fn();
    setLeaveGuard(guard);
    expect(handleBackButton()).toBe(true);
    expect(guard).toHaveBeenCalledOnce();
    expect(back).not.toHaveBeenCalled();
  });

  it("닫을 수 없는 팝업이 떠 있으면 뒤로 가지 않는다", () => {
    at("/settings", 1);
    const overlay: IOverlay = { kind: "modal", order: 0 };
    openOverlay(overlay);
    expect(handleBackButton()).toBe(true);
    expect(back).not.toHaveBeenCalled();
    closeOverlay(overlay);
  });
});
