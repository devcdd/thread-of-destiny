import { beforeEach, describe, expect, it, vi } from "vitest";
import { addScanScript, clearScanScripts, readScanScripts, SCAN_SCRIPTS_MAX } from "./scanScripts";

describe("addScanScript", () => {
  it("앞뒤 빈칸을 떼고 맨 앞에 넣는다", () => {
    expect(addScanScript(["먼저"], "  나중\n")).toEqual(["나중", "먼저"]);
  });

  it("비었거나 이미 있는 글은 넣지 않는다", () => {
    expect(addScanScript(["먼저"], "  ")).toEqual(["먼저"]);
    expect(addScanScript(["가", "나"], "나 ")).toEqual(["가", "나"]);
  });

  it("자리가 없으면 예전 글을 밀어내지 않는다", () => {
    const full = Array.from({ length: SCAN_SCRIPTS_MAX }, (_, index) => `글 ${index}`);
    expect(addScanScript(full, "새 글")).toEqual(full);
  });
});

describe("readScanScripts", () => {
  const items = new Map<string, string>();
  beforeEach(() => {
    items.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => void items.delete(key),
    });
    return () => vi.unstubAllGlobals();
  });

  it("사람마다 따로 읽고 지운다", () => {
    items.set("tod.scanScripts.u1", JSON.stringify(["내 글"]));
    items.set("tod.scanScripts.u2", JSON.stringify(["다른 글"]));
    expect(readScanScripts("u1")).toEqual(["내 글"]);
    clearScanScripts("u1");
    expect(readScanScripts("u1")).toEqual([]);
    expect(readScanScripts("u2")).toEqual(["다른 글"]);
  });

  it("꼴이 다른 값은 버린다", () => {
    items.set("tod.scanScripts.u1", JSON.stringify(["글", 1, "", null]));
    expect(readScanScripts("u1")).toEqual(["글"]);
    items.set("tod.scanScripts.u1", "{깨짐");
    expect(readScanScripts("u1")).toEqual([]);
  });
});
