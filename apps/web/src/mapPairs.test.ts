import { describe, expect, it } from "vitest";
import { pairFlagsWithFoods } from "./mapPairs";

const at = (lat: number, lng: number) => ({ lat, lng });

describe("pairFlagsWithFoods", () => {
  it("같은 좌표의 깃발과 먹도감을 짝짓는다", () => {
    const pairs = pairFlagsWithFoods([{ id: "f1", ...at(37.5665, 126.978) }], [{ id: "d1", place: at(37.5665, 126.978) }]);
    expect([...pairs]).toEqual([["f1", "d1"]]);
  });

  it("옆 가게만큼 떨어지면 짝짓지 않는다", () => {
    // 위도 0.0003도는 33m쯤이다.
    const pairs = pairFlagsWithFoods([{ id: "f1", ...at(37.5665, 126.978) }], [{ id: "d1", place: at(37.5668, 126.978) }]);
    expect(pairs.size).toBe(0);
  });

  it("한 자리에 여럿이면 가까운 것끼리 하나씩만 짝짓는다", () => {
    const pairs = pairFlagsWithFoods(
      [
        { id: "f1", ...at(37.5665, 126.978) },
        { id: "f2", ...at(37.5665, 126.978) },
      ],
      [
        { id: "far", place: at(37.5666, 126.978) },
        { id: "near", place: at(37.5665, 126.978) },
      ],
    );
    expect(pairs.get("f1")).toBe("near");
    expect(pairs.get("f2")).toBe("far");
  });
});
