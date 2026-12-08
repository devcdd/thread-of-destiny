import { describe, expect, it } from "vitest";
import type { IFoodItem } from "./api";
import { cleanFoodName, countFoods, filterFoods, formatEatenDay, formatFoodNo, hasFoodNamed, numberFoods, searchFoods, sortFoods } from "./foods";

const food = (name: string, eatenOn: string | null): IFoodItem => ({
  id: name,
  authorId: "a",
  name,
  memo: "",
  createdAt: "2026-12-08T00:00:00Z",
  eatenOn,
  photo: null,
});

const foods = [food("마라탕", "2026-12-01"), food("훠궈", null), food("소금빵", "2026-12-05")];

describe("numberFoods", () => {
  it("담은 순서대로 1부터 번호를 붙인다", () => {
    expect(numberFoods(foods).map(item => [item.no, item.name])).toEqual([
      [1, "마라탕"],
      [2, "훠궈"],
      [3, "소금빵"],
    ]);
  });

  it("거른 뒤에도 번호가 그대로다", () => {
    expect(filterFoods(numberFoods(foods), "eaten").map(item => item.no)).toEqual([1, 3]);
    expect(filterFoods(numberFoods(foods), "wish").map(item => item.no)).toEqual([2]);
  });
});

describe("filterFoods", () => {
  it("전체는 그대로 돌려준다", () => {
    expect(filterFoods(foods, "all")).toBe(foods);
  });
});

describe("countFoods", () => {
  it("먹은 음식과 먹을 음식을 센다", () => {
    expect(countFoods(foods)).toEqual({ total: 3, eaten: 2, wish: 1 });
    expect(countFoods([])).toEqual({ total: 0, eaten: 0, wish: 0 });
  });
});

describe("formatFoodNo", () => {
  it("세 자리로 맞춘다", () => {
    expect(formatFoodNo(7)).toBe("No.007");
    expect(formatFoodNo(1234)).toBe("No.1234");
  });
});

describe("formatEatenDay", () => {
  it("올해가 아니면 연도를 두 자리로 붙인다", () => {
    expect(formatEatenDay("2026-12-03", "2026-12-08")).toBe("12월 3일");
    expect(formatEatenDay("2025-11-30", "2026-12-08")).toBe("25년 11월 30일");
  });
});

describe("hasFoodNamed", () => {
  const withEnglish = [...foods, food("Egg Tart", null)];

  it("공백과 영문 대소문자가 달라도 같은 이름으로 본다", () => {
    expect(hasFoodNamed(withEnglish, "  마라탕 ")).toBe(true);
    expect(hasFoodNamed(withEnglish, "egg   tart")).toBe(true);
    expect(hasFoodNamed(withEnglish, "마라")).toBe(false);
    expect(hasFoodNamed(withEnglish, "   ")).toBe(false);
  });

  it("고치는 중인 음식은 빼고 본다", () => {
    expect(hasFoodNamed(withEnglish, "마라탕", "마라탕")).toBe(false);
    expect(hasFoodNamed(withEnglish, "훠궈", "마라탕")).toBe(true);
  });
});

describe("cleanFoodName", () => {
  it("앞뒤와 사이의 공백을 한 칸으로 줄인다", () => {
    expect(cleanFoodName("  한강   라면\n")).toBe("한강 라면");
  });
});

describe("sortFoods", () => {
  const items = numberFoods([food("소금빵", null), food("마라탕", "2026-12-01"), food("떡볶이", null)]);

  it("등록순은 도감 번호 순, 최신순은 최근에 담은 것부터 둔다", () => {
    expect(sortFoods(items, "oldest").map(item => item.no)).toEqual([1, 2, 3]);
    expect(sortFoods(items, "newest").map(item => item.no)).toEqual([3, 2, 1]);
  });
});

describe("searchFoods", () => {
  const items = [food("성수 소금빵", null), { ...food("Pho", null), memo: "을지로 맛집" }];

  it("공백과 대소문자를 가리지 않고 이름과 메모에서 찾는다", () => {
    expect(searchFoods(items, "수소금").map(item => item.name)).toEqual(["성수 소금빵"]);
    expect(searchFoods(items, "pho").map(item => item.name)).toEqual(["Pho"]);
    expect(searchFoods(items, "을지로").map(item => item.name)).toEqual(["Pho"]);
  });

  it("빈 검색어면 그대로 둔다", () => {
    expect(searchFoods(items, "  ")).toHaveLength(2);
  });
});
