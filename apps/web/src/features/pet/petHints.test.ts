import { describe, expect, it } from "vitest";
import { nextHintOf, PET_HINTS } from "./petHints";

describe("nextHintOf", () => {
  it("처음에는 첫 손짓부터 알려 준다", () => {
    expect(nextHintOf(null, "2026-12-23")).toBe(0);
    expect(nextHintOf("깨진 값", "2026-12-23")).toBe(0);
  });

  it("같은 날에는 같은 것을, 날이 바뀌면 며칠이 지났든 다음 것을 알려 준다", () => {
    expect(nextHintOf("2026-12-23 2", "2026-12-23")).toBe(2);
    expect(nextHintOf("2026-12-23 2", "2026-12-24")).toBe(3);
    expect(nextHintOf("2026-12-23 2", "2027-01-05")).toBe(3);
  });

  it("마지막 손짓까지 알려 준 뒤에는 남은 것이 없다", () => {
    expect(PET_HINTS[nextHintOf(`2026-12-23 ${PET_HINTS.length - 1}`, "2026-12-24")]).toBeUndefined();
    // 홍보 이미지를 찍는 scripts/promo/webserver.mjs가 이 값으로 끈다.
    expect(PET_HINTS[nextHintOf("2000-01-01 99", "2026-12-24")]).toBeUndefined();
  });
});
