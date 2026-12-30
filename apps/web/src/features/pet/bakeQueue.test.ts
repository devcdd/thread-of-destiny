import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeElement {
  scrollTop = 0;
}

let now = 0;
let frames: (() => void)[] = [];
const listeners = new Set<(event: { target: unknown }) => void>();

/** 한 프레임(16ms)을 보낸다 */
const nextFrame = () => {
  now += 16;
  for (const frame of frames.splice(0)) frame();
};
const scroll = (target: unknown) => listeners.forEach(listener => listener({ target }));
const elementAt = (scrollTop: number) => Object.assign(new FakeElement(), { scrollTop });

const load = async () => (await import("./bakeQueue")).bakeLater;

beforeEach(() => {
  now = 0;
  frames = [];
  listeners.clear();
  vi.resetModules();
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: () => void) => frames.push(frame));
  vi.stubGlobal("document", {
    addEventListener: (_: string, listener: (event: { target: unknown }) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: { target: unknown }) => void) => listeners.delete(listener),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("bakeLater", () => {
  it("스크롤하는 동안은 밑그림만 그리고, 멎은 뒤에 굽는다", async () => {
    const bakeLater = await load();
    const done: string[] = [];
    bakeLater(() => (done.push("굽기"), false));
    bakeLater(() => (done.push("밑그림"), false), true);
    scroll(elementAt(120));
    nextFrame();
    expect(done).toEqual(["밑그림"]);
    for (let i = 0; i < 12; i++) nextFrame();
    expect(done).toEqual(["밑그림", "굽기"]);
  });

  it("옆으로 밀거나 맨 위로 되돌린 것은 기다리지 않는다", async () => {
    const bakeLater = await load();
    const bake = vi.fn(() => false);
    bakeLater(bake);
    scroll(elementAt(0));
    nextFrame();
    expect(bake).toHaveBeenCalledOnce();
  });

  it("할 일을 마치면 스크롤을 듣지 않는다", async () => {
    const bakeLater = await load();
    bakeLater(() => false);
    expect(listeners.size).toBe(1);
    nextFrame();
    expect(listeners.size).toBe(0);
    expect(frames).toHaveLength(0);
  });
});
