import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preloadWhenIdle } from "./preloadWhenIdle";

/** 가려지고 보이는 화면을 흉내 낸다 */
const fakePage = (connection?: object) => {
  const listeners = new Set<() => void>();
  const page = { visibilityState: "visible", addEventListener: (_: string, run: () => void) => listeners.add(run), removeEventListener: (_: string, run: () => void) => listeners.delete(run) };
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { connection });
  return {
    show: (isVisible: boolean) => {
      page.visibilityState = isVisible ? "visible" : "hidden";
      listeners.forEach(run => run());
    },
  };
};

const loaded = () => vi.fn(async () => undefined);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("preloadWhenIdle", () => {
  it("첫 화면이 뜰 때까지 기다렸다가 하나씩 받는다", async () => {
    fakePage();
    let finish = () => {};
    const first = vi.fn(() => new Promise<void>(resolve => (finish = resolve)));
    const second = loaded();
    preloadWhenIdle([first, second]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(first).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(second).toHaveBeenCalledOnce();
  });

  it.each([{ saveData: true }, { effectiveType: "2g" }])("데이터를 아끼거나 느린 연결이면 받지 않는다 %o", async connection => {
    fakePage(connection);
    const load = loaded();
    preloadWhenIdle([load]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).not.toHaveBeenCalled();
  });

  it("화면이 가려져 있으면 다시 보일 때 받는다", async () => {
    const page = fakePage();
    page.show(false);
    const load = loaded();
    preloadWhenIdle([load]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).not.toHaveBeenCalled();
    page.show(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).toHaveBeenCalledOnce();
  });

  it("받지 못하면 남은 것을 받지 않는다", async () => {
    fakePage();
    const second = loaded();
    preloadWhenIdle([() => Promise.reject(new Error("없는 파일")), second]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(second).not.toHaveBeenCalled();
  });

  it("그만두면 더 받지 않는다", async () => {
    const page = fakePage();
    page.show(false);
    const load = loaded();
    const stop = preloadWhenIdle([load]);
    await vi.advanceTimersByTimeAsync(5000);
    stop();
    page.show(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).not.toHaveBeenCalled();
  });
});
