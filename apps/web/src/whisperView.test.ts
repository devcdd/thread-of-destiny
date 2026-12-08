import { describe, expect, it } from "vitest";
import { whisperPathOf } from "./whisperView";

describe("whisperPathOf", () => {
  it("마지막에 버킷리스트를 봤으면 버킷리스트를 연다", () => {
    expect(whisperPathOf("bucket")).toBe("/decide/bucket");
  });

  it("저장한 값이 없거나 모르는 값이면 정하자를 연다", () => {
    expect(whisperPathOf(null)).toBe("/decide");
    expect(whisperPathOf("decide")).toBe("/decide");
    expect(whisperPathOf("gifts")).toBe("/decide");
  });
});
