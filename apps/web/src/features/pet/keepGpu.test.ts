import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepGpu, NoWebGlError } from "./keepGpu";

/** 다시 켜기까지 기다리는 시간보다 조금 길다 */
const RETRY = 1_000;
const MINUTE = 60_000;

const page = { visibilityState: "visible", addEventListener: vi.fn(), removeEventListener: vi.fn() };
const onGiveUp = vi.fn();
const stop = vi.fn();
let lose: () => void;

/** 켤 때마다 바로 켜지고, lose로 GPU를 잃게 한다 */
const startWell = () =>
  vi.fn(async (onLost: () => void) => {
    lose = onLost;
    return stop;
  });
const loseAfter = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  lose();
  await vi.advanceTimersByTimeAsync(RETRY);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  page.visibilityState = "visible";
  vi.stubGlobal("document", page);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("keepGpu", () => {
  it("GPU를 잃으면 다시 켜고, 잇달아 세 번 잃으면 그만둔다", async () => {
    const start = startWell();
    keepGpu(start, onGiveUp);
    await loseAfter(0);
    await loseAfter(0);
    expect(start).toHaveBeenCalledTimes(3);
    expect(onGiveUp).not.toHaveBeenCalled();
    await loseAfter(0);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(start).toHaveBeenCalledTimes(3);
    expect(stop).toHaveBeenCalledTimes(3);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("오래 버틴 뒤에 잃으면 앞서 잃은 횟수를 잊는다", async () => {
    const start = startWell();
    keepGpu(start, onGiveUp);
    await loseAfter(0);
    await loseAfter(0);
    await loseAfter(MINUTE);
    await loseAfter(0);
    expect(start).toHaveBeenCalledTimes(5);
    expect(onGiveUp).not.toHaveBeenCalled();
    await loseAfter(0);
    expect(start).toHaveBeenCalledTimes(5);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("화면이 가려져 있으면 다시 보일 때까지 켜지 않는다", async () => {
    const start = startWell();
    keepGpu(start, onGiveUp);
    await vi.advanceTimersByTimeAsync(0);
    page.visibilityState = "hidden";
    await loseAfter(0);
    expect(start).toHaveBeenCalledTimes(1);
    page.visibilityState = "visible";
    page.addEventListener.mock.lastCall![1]();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("켜지 못하면 한 번 더 해 보고 그만둔다", async () => {
    const start = vi.fn(async () => {
      throw new Error("코드를 받지 못했다");
    });
    keepGpu(start, onGiveUp);
    await vi.advanceTimersByTimeAsync(0);
    expect(onGiveUp).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(start).toHaveBeenCalledTimes(2);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("한 번 더 해 봐서 켜지면 그대로 쓴다", async () => {
    const start = startWell().mockRejectedValueOnce(new Error("코드를 받지 못했다"));
    keepGpu(start, onGiveUp);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(start).toHaveBeenCalledTimes(2);
    expect(onGiveUp).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });

  it("WebGL2가 없으면 바로 그만둔다", async () => {
    const start = vi.fn(async () => {
      throw new NoWebGlError();
    });
    keepGpu(start, onGiveUp);
    await vi.advanceTimersByTimeAsync(0);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("끈 뒤에 늦게 켜진 것은 바로 버린다", async () => {
    let finish!: (made: () => void) => void;
    let isStale!: () => boolean;
    const quit = keepGpu((_, stale) => {
      isStale = stale;
      return new Promise(resolve => {
        finish = resolve;
      });
    }, onGiveUp);
    expect(isStale()).toBe(false);
    quit();
    expect(isStale()).toBe(true);
    finish(stop);
    await vi.advanceTimersByTimeAsync(0);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("끈 뒤에는 잃거나 켜지 못해도 다시 켜지 않는다", async () => {
    const start = startWell();
    keepGpu(start, onGiveUp)();
    await loseAfter(0);
    const fail = vi.fn(async () => {
      throw new Error("코드를 받지 못했다");
    });
    keepGpu(fail, onGiveUp)();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(start).toHaveBeenCalledTimes(1);
    expect(fail).toHaveBeenCalledTimes(1);
    expect(onGiveUp).not.toHaveBeenCalled();
  });
});
