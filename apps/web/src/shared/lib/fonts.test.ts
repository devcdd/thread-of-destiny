import { describe, expect, it } from "vitest";
import { findHandFont, findTextSize, HAND_FONTS } from "./fonts";

describe("findTextSize", () => {
  it("저장해 둔 글자 크기를 찾는다", () => {
    expect(findTextSize("large")).toMatchObject({ id: "large", scale: 1.1 });
  });

  it("저장한 값이 없거나 모르는 값이면 지금 크기인 보통으로 둔다", () => {
    expect(findTextSize(null)).toMatchObject({ id: "normal", scale: 1 });
    expect(findTextSize("huge")).toMatchObject({ id: "normal", scale: 1 });
  });
});

describe("findHandFont", () => {
  it("모르는 글꼴이면 첫 손글씨 글꼴을 쓴다", () => {
    expect(findHandFont("gone")).toBe(HAND_FONTS[0]);
  });
});
