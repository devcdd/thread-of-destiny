import { beforeEach, describe, expect, it, vi } from "vitest";
import { draftStorageKey, readDraft, saveDraft } from "./drafts";

describe("draftStorageKey", () => {
  it("사람마다 다른 키에 초안을 남긴다", () => {
    expect(draftStorageKey("u1", "entry.2026-12-01")).toBe("tod.draft.u1:entry.2026-12-01");
    expect(draftStorageKey("u2", "entry.2026-12-01")).not.toBe(draftStorageKey("u1", "entry.2026-12-01"));
  });

  it("사람을 모르면 예전 키를 쓴다", () => {
    expect(draftStorageKey(undefined, "new-question")).toBe("tod.draft.new-question");
  });
});

describe("saveDraft", () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    });
    vi.useFakeTimers({ now: 1000 });
    return () => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    };
  });

  it("내용이 바뀔 때만 쓴 때를 새로 적는다", () => {
    saveDraft("entry", "쓰던 글");
    vi.setSystemTime(2000);
    saveDraft("entry", "쓰던 글", "서버 글 시각");
    expect(readDraft("entry")).toEqual({ value: "쓰던 글", savedAt: 1000, base: "서버 글 시각" });
    saveDraft("entry", "더 쓴 글");
    expect(readDraft("entry")).toEqual({ value: "더 쓴 글", savedAt: 2000 });
  });
});
