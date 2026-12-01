import { describe, expect, it } from "vitest";
import { isHardToRead, PALETTE } from "./colors";

describe("isHardToRead", () => {
  it("기본 팔레트는 모두 읽힌다", () => PALETTE.forEach(color => expect(isHardToRead(color)).toBe(false)));
  it("밝은 화면에서 노랑은 읽기 어렵다", () => expect(isHardToRead("#ffff00")).toBe(true));
  it("어두운 화면에서 검정은 읽기 어렵다", () => expect(isHardToRead("#000000")).toBe(true));
});
