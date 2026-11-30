import { describe, expect, it } from "vitest";
import { formatCount } from "./count";

describe("formatCount", () => {
  it("1000 아래는 그대로 쓴다", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(999)).toBe("999");
  });

  it("1000부터 K, 100만부터 M으로 줄이고 올림하지 않는다", () => {
    expect(formatCount(1000)).toBe("1K");
    expect(formatCount(1250)).toBe("1.2K");
    expect(formatCount(9999)).toBe("9.9K");
    expect(formatCount(12_345)).toBe("12K");
    expect(formatCount(999_999)).toBe("999K");
    expect(formatCount(1_500_000)).toBe("1.5M");
  });
});
