import { afterEach, describe, expect, it, vi } from "vitest";

const open = async (search: string, saved: Record<string, string> = {}) => {
  const items = new Map(Object.entries(saved));
  vi.resetModules();
  vi.stubGlobal("location", { search });
  vi.stubGlobal("localStorage", { getItem: (key: string) => items.get(key) ?? null, removeItem: (key: string) => items.delete(key) });
  const { isForced2d } = await import("./forced2d");
  return { isForced2d, keys: [...items.keys()] };
};

afterEach(() => vi.unstubAllGlobals());

describe("isForced2d", () => {
  it("주소에 painter=2d가 있을 때만 canvas 2D로 그린다", async () => {
    expect((await open("?tab=look&painter=2d")).isForced2d).toBe(true);
    expect((await open("?painter=gpu")).isForced2d).toBe(false);
    expect((await open("")).isForced2d).toBe(false);
  });

  it("설정에서 GPU 모드를 꺼 두었던 값은 따르지 않고 지운다", async () => {
    expect(await open("", { "tod.gpuMode": "false", "tod.theme": "light" })).toEqual({ isForced2d: false, keys: ["tod.theme"] });
  });
});
