import { describe, expect, it } from "vitest";
import { isChangedSince } from "./updatedAt";

describe("isChangedSince", () => {
  it("창을 연 뒤에 고친 때만 바뀐 것으로 본다", () => {
    expect(isChangedSince("2026-12-23T12:00:00.1+09:00", "2026-12-23T12:00:05+09:00")).toBe(true);
    expect(isChangedSince("2026-12-23T12:00:00.1+09:00", "2026-12-23T12:00:00.1+09:00")).toBe(false);
  });

  it("내가 저장한 뒤 목록을 아직 다시 받지 못해 옛 값이 남아 있으면 바뀐 것으로 보지 않는다", () => {
    expect(isChangedSince("2026-12-23T12:00:05+09:00", "2026-12-23T12:00:00+09:00")).toBe(false);
  });

  it("예전 서버라 고친 때를 모르면 바뀌지 않은 것으로 본다", () => {
    expect(isChangedSince(undefined, "2026-12-23T12:00:05+09:00")).toBe(false);
    expect(isChangedSince("2026-12-23T12:00:05+09:00", undefined)).toBe(false);
  });
});
