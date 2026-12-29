import { describe, expect, it } from "vitest";
import { findLabelSize } from "./labelSize";

describe("findLabelSize", () => {
  it("저장해 둔 단계를 찾는다", () => {
    expect(findLabelSize("4").id).toBe("4");
  });

  it("고른 적이 없거나 모르는 값이면 2단계로 본다", () => {
    expect(findLabelSize(null)).toMatchObject({ id: "2", scale: 0.92 });
    expect(findLabelSize("9").id).toBe("2");
  });
});
