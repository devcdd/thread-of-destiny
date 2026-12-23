import { describe, expect, it } from "vitest";
import type { IMapFlag } from "./api";
import { flagColorRuleOf, flagColorsOf } from "./flagColors";
import type { IMapPlace, TPlacedFood } from "./mapPlaces";

const people = { mine: "#5b7fa6", partner: "#c4697c" };

describe("flagColorsOf", () => {
  it("고르지 않은 규칙은 꽂은 사람의 색, 초록, 노랑으로 칠한다", () => {
    const defaults = { ...people, visited: "#6f9a74", revisited: "#e6b93e" };
    expect(flagColorsOf(undefined, people)).toEqual(defaults);
    expect(flagColorsOf({ mine: "", partner: "#8a6fb0", visited: "", revisited: "" }, people)).toEqual({ ...defaults, partner: "#8a6fb0" });
  });
});

describe("flagColorRuleOf", () => {
  const today = "2026-12-22";
  const at = { lat: 37.5665, lng: 126.978 };
  const flag = (extra: Partial<IMapFlag>): IMapFlag => ({ id: "f1", name: "남산", address: "", ...at, mine: true, ...extra });
  const food = (authorId: string, eatenOn: string | null) => ({ authorId, eatenOn }) as TPlacedFood;
  const ruleOf = (place: Partial<IMapPlace>) => flagColorRuleOf({ key: "p", ...at, foods: [], plays: [], schedules: [], buckets: [], ...place }, "me", today);

  it("아직 안 간 자리는 꽂은 사람으로 나눈다", () => {
    expect(ruleOf({ flag: flag({}) })).toBe("mine");
    expect(ruleOf({ flag: flag({ mine: false, marks: ["star"] }) })).toBe("partner");
    expect(ruleOf({ foods: [food("me", null)] })).toBe("mine");
    expect(ruleOf({ foods: [food("partner", null)] })).toBe("partner");
  });

  it("다녀온 자리는 누가 꽂았든 갔던 곳으로, 두 번 이상 갔으면 여러 번 간 곳으로 본다", () => {
    expect(ruleOf({ flag: flag({ mine: false, marks: ["visited"] }) })).toBe("visited");
    expect(ruleOf({ flag: flag({}), foods: [food("me", "2026-12-01")] })).toBe("visited");
    expect(ruleOf({ flag: flag({}), foods: [food("me", "2026-12-01"), food("me", "2026-12-08")] })).toBe("revisited");
  });
});
