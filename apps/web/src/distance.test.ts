import { describe, expect, it } from "vitest";
import { formatDistance } from "./distance";

describe("formatDistance", () => {
  it("소수점 한 자리까지 km로 보여 준다", () => {
    expect(formatDistance(0.234)).toBe("0.2km");
    expect(formatDistance(328.639)).toBe("328.6km");
    expect(formatDistance(5)).toBe("5km");
  });

  it("천 단위에 쉼표를 붙인다", () => {
    expect(formatDistance(9876.54)).toBe("9,876.5km");
  });
});
