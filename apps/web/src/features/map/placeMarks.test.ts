import { describe, expect, it } from "vitest";
import type { IFoodItem } from "@/features/foods/api";
import type { IMapFlag } from "./api";
import { hasPlaceMarks, placeMarksOf, summarizeNames } from "./placeMarks";

const flag = (id: string, lat: number, lng: number, bucket?: IMapFlag["bucket"]): IMapFlag => ({ id, name: id, address: "", lat, lng, mine: true, bucket });

const food = (id: string, place: IFoodItem["place"], bucket?: IFoodItem["bucket"]): IFoodItem => ({
  id,
  authorId: "me",
  name: id,
  memo: "",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: null,
  photo: null,
  categories: [],
  place,
  bucket,
});

const spot = (lat: number, lng: number) => ({ label: "가게", address: "", lat, lng });

describe("placeMarksOf", () => {
  it("같은 자리의 깃발과 먹도감 음식을 찾는다", () => {
    const marks = placeMarksOf({ lat: 37.5665, lng: 126.978 }, [flag("깃발", 37.5665, 126.978)], [food("스시", spot(37.5665, 126.978)), food("라멘", null)]);
    expect(marks.flag?.id).toBe("깃발");
    expect(marks.foods.map(each => each.id)).toEqual(["스시"]);
    expect(marks.buckets).toEqual([]);
    expect(hasPlaceMarks(marks)).toBe(true);
  });

  it("옆 가게만큼 떨어진 것은 뺀다", () => {
    // 위도 0.0003도는 33m쯤이다.
    const marks = placeMarksOf({ lat: 37.5665, lng: 126.978 }, [flag("깃발", 37.5668, 126.978)], [food("스시", spot(37.5668, 126.978))]);
    expect(hasPlaceMarks(marks)).toBe(false);
  });

  it("깃발이 여럿이면 가장 가까운 것을 고른다", () => {
    const marks = placeMarksOf({ lat: 37.5665, lng: 126.978 }, [flag("먼 깃발", 37.5666, 126.978), flag("가까운 깃발", 37.5665, 126.978)], []);
    expect(marks.flag?.id).toBe("가까운 깃발");
  });

  it("깃발과 음식에 이은 버킷리스트를 한 번씩만 모은다", () => {
    const sushi = { id: "b1", title: "일본에서 스시 먹기" };
    const tokyo = { id: "b2", title: "도쿄 가기" };
    const marks = placeMarksOf(
      { lat: 35.6595, lng: 139.7005 },
      [flag("시부야", 35.6595, 139.7005, tokyo)],
      [food("스시", spot(35.6595, 139.7005), sushi), food("우동", spot(35.6595, 139.7005), null)],
    );
    expect(marks.buckets).toEqual([tokyo, sushi]);
  });
});

describe("summarizeNames", () => {
  it("여럿이면 나머지 수를 붙인다", () => {
    expect(summarizeNames(["스시"])).toBe("스시");
    expect(summarizeNames(["스시", "우동", "라멘"])).toBe("스시 외 2");
    expect(summarizeNames([])).toBe("");
  });
});
