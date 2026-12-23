import { describe, expect, it } from "vitest";
import { placeQueryToAsk } from "./pendingPlace";

describe("placeQueryToAsk", () => {
  it("적고 고르지 않은 장소가 있으면 앞뒤 공백을 떼고 그 말로 찾게 한다", () => {
    expect(placeQueryToAsk(" 고기리 막국수 ", undefined)).toBe("고기리 막국수");
  });

  it("적은 말이 없으면 묻지 않는다", () => {
    expect(placeQueryToAsk("  ", undefined)).toBeUndefined();
  });

  it("이미 찾아서 보여 준 말이면 다시 묻지 않고, 말을 고치면 다시 묻는다", () => {
    expect(placeQueryToAsk("고기리 막국수", "고기리 막국수")).toBeUndefined();
    expect(placeQueryToAsk("고기리막국수 본점", "고기리 막국수")).toBe("고기리막국수 본점");
  });
});
