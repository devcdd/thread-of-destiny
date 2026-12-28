import { describe, expect, it } from "vitest";
import { captionLineOf, daysCaptionOf, DEFAULT_CAPTION, frameTextOf } from "./caption";

const names = { mine: "하루", partner: "지우" };

describe("하단 멘트", () => {
  it("고르지 않으면 Thread Of Destiny를 넣는다", () => {
    expect(captionLineOf(DEFAULT_CAPTION, "함께한 지 100일")).toBe("Thread Of Destiny");
  });

  it("프레임 기본이면 null을 넘겨 프레임이 정한 글을 쓰게 한다", () => {
    expect(captionLineOf({ ...DEFAULT_CAPTION, kind: "frame" }, "함께한 지 100일")).toBeNull();
  });

  it("빼기는 빈 문자열이라 프레임이 그 줄을 지운다", () => {
    expect(captionLineOf({ ...DEFAULT_CAPTION, kind: "none" }, undefined)).toBe("");
  });

  it("직접 쓰기를 비워 두면 기본 멘트를 넣는다", () => {
    expect(captionLineOf({ ...DEFAULT_CAPTION, kind: "custom", custom: "  " }, undefined)).toBe("Thread Of Destiny");
    expect(captionLineOf({ ...DEFAULT_CAPTION, kind: "custom", custom: " 첫 여행 " }, undefined)).toBe("첫 여행");
  });

  it("함께한 날은 사귄 날을 1일째로 센다", () => {
    expect(daysCaptionOf("2026-12-01", "2026-12-27")).toBe("함께한 지 27일");
    expect(daysCaptionOf("2024-01-01", "2026-12-27")).toBe("함께한 지 1,092일");
    expect(daysCaptionOf(undefined, "2026-12-27")).toBeUndefined();
  });

  it("날짜를 끄면 날짜 줄만 비운다", () => {
    const text = frameTextOf(names, "2026-12-27", { ...DEFAULT_CAPTION, kind: "phrase", phrase: "또 만나자", date: false }, undefined);
    expect(text).toEqual({ a: "하루", b: "지우", date: "2026.12.27", line: "또 만나자", sub: "" });
  });
});
