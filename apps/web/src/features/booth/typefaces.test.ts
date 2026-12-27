import { describe, expect, it } from "vitest";
import { DEFAULT_CAPTION, frameTextOf } from "./caption";
import { EN_TYPEFACES, fontChoiceOf, frameFontOf, KO_TYPEFACES } from "./typefaces";

describe("글꼴 고르기", () => {
  it("id가 겹치지 않는다", () => {
    const ids = [...KO_TYPEFACES, ...EN_TYPEFACES].map(face => face.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("앱에서 빠진 글꼴은 고르지 않은 것으로 돌린다", () => {
    expect(fontChoiceOf({ ko: "gone", en: "playfair" })).toEqual({ ko: null, en: "playfair" });
    expect(fontChoiceOf(undefined)).toEqual({ ko: null, en: null });
  });

  it("아무것도 고르지 않으면 프레임에 글꼴을 넘기지 않는다", () => {
    expect(frameFontOf({ ko: null, en: null })).toBeUndefined();
    expect(frameTextOf({ mine: "하루", partner: "지우" }, "2026-12-28", DEFAULT_CAPTION, undefined).font).toBeUndefined();
  });

  it("고른 글꼴의 이름과 굵기를 프레임에 넘긴다", () => {
    const text = frameTextOf({ mine: "하루", partner: "지우" }, "2026-12-28", { ...DEFAULT_CAPTION, font: { ko: "pretendard", en: "courier" } }, undefined);
    expect(text.font).toEqual({ ko: { family: "Pretendard Variable", weights: [400, 500, 600, 700, 800] }, en: { family: "Courier Prime", weights: [400, 700] } });
  });
});
