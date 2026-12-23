import { describe, expect, it } from "vitest";
import { removalText } from "./removalText";

describe("removalText", () => {
  it("함께 지워지는 것만 적는다", () => {
    expect(removalText(["먹은 날", false, "메모"])).toBe("먹은 날, 메모도 함께 지워지고 되돌릴 수 없어요.");
    expect(removalText([false, false])).toBe("지우면 되돌릴 수 없어요.");
  });
});
