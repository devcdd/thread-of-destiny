import { describe, expect, it } from "vitest";
import { draftStorageKey } from "./drafts";

describe("draftStorageKey", () => {
  it("사람마다 다른 키에 초안을 남긴다", () => {
    expect(draftStorageKey("u1", "entry.2026-12-01")).toBe("tod.draft.u1:entry.2026-12-01");
    expect(draftStorageKey("u2", "entry.2026-12-01")).not.toBe(draftStorageKey("u1", "entry.2026-12-01"));
  });

  it("사람을 모르면 예전 키를 쓴다", () => {
    expect(draftStorageKey(undefined, "new-question")).toBe("tod.draft.new-question");
  });
});
