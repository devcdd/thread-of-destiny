import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reload = vi.fn();
let latest: string | undefined;

beforeEach(() => {
  vi.stubEnv("VITE_APP_VERSION", "old");
  vi.resetModules();
  const saved = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("fetch", async () => {
    if (!latest) throw new TypeError("Failed to fetch");
    return Response.json({ version: latest });
  });
});
afterEach(() => {
  reload.mockClear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const fail = async (isAsked = false, canReload = () => true) => (await import("./appVersion")).reloadForMissingFile({ isAsked, canReload });

describe("reloadForMissingFile", () => {
  it("새로 배포해서 사라진 파일이면 배포마다 한 번만 새로 불러온다", async () => {
    latest = "new";
    expect(await fail()).toBe(true);
    expect(await fail()).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
    latest = "newer";
    expect(await fail()).toBe(true);
  });

  it("배포가 그대로면 저절로 새로 불러오지 않고, 사용자가 다시 시도하면 새로 불러온다", async () => {
    latest = "old";
    expect(await fail()).toBe(false);
    expect(await fail(true)).toBe(true);
  });

  it("버전을 받는 사이에 새로 불러오면 안 되게 바뀌었으면 그대로 두고, 그 배포의 한 번을 쓰지 않는다", async () => {
    latest = "new";
    expect(await fail(false, () => false)).toBe(false);
    expect(await fail(true, () => false)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(await fail()).toBe(true);
  });

  it("서버에 닿지 않으면 다시 시도해도 새로 불러오지 않는다", async () => {
    latest = undefined;
    expect(await fail(true)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("저장소를 못 쓰면 저절로 새로 불러오지 않는다", async () => {
    latest = "new";
    vi.stubGlobal("sessionStorage", undefined);
    expect(await fail()).toBe(false);
  });
});
