import { describe, expect, it } from "vitest";
import type { IBucketItem } from "./api";
import { bucketKeptText, countBucket, doneByLabel, filterBucket, foodToEatWith, isLinkedFoodEaten, toggleCategory } from "./bucket";

const item = (id: string, categories: IBucketItem["categories"]): IBucketItem => ({
  id,
  authorId: "a",
  title: id,
  categories,
  createdAt: "2026-12-08T00:00:00Z",
  doneAt: null,
  doneBy: null,
});

describe("filterBucket", () => {
  const items = [item("ramen", ["eat"]), item("jeju", ["go", "eat"]), item("none", [])];

  it("전체는 카테고리가 없는 것까지 모두 보여 준다", () => {
    expect(filterBucket(items, []).map(each => each.id)).toEqual(["ramen", "jeju", "none"]);
  });

  it("여러 카테고리를 고른 것은 그 카테고리마다 보인다", () => {
    expect(filterBucket(items, ["eat"]).map(each => each.id)).toEqual(["ramen", "jeju"]);
    expect(filterBucket(items, ["go"]).map(each => each.id)).toEqual(["jeju"]);
    expect(filterBucket(items, ["do"])).toEqual([]);
  });

  it("태그를 여러 개 켜면 그 가운데 하나라도 고른 것을 보여 준다", () => {
    expect(filterBucket(items, ["go", "do"]).map(each => each.id)).toEqual(["jeju"]);
    expect(filterBucket(items, ["eat", "do"]).map(each => each.id)).toEqual(["ramen", "jeju"]);
  });

  it("태그의 개수는 여러 개를 고른 것을 그 카테고리마다 센다", () => {
    expect(countBucket(items)).toEqual({ eat: 2, go: 1, do: 0 });
  });
});

describe("toggleCategory", () => {
  it("누른 순서와 상관없이 정한 순서로 둔다", () => {
    expect(toggleCategory(["do"], "eat")).toEqual(["eat", "do"]);
  });

  it("이미 고른 것을 누르면 뺀다", () => {
    expect(toggleCategory(["eat", "go"], "eat")).toEqual(["go"]);
  });
});

describe("doneByLabel", () => {
  it("체크한 사람을 부르고, 탈퇴해서 비었으면 아무 말도 하지 않는다", () => {
    expect(doneByLabel("me", "me", "도윤")).toBe("내가 체크");
    expect(doneByLabel("you", "me", "도윤")).toBe("도윤이 체크");
    expect(doneByLabel(null, "me", "도윤")).toBeUndefined();
  });
});

describe("bucketKeptText", () => {
  const food = { id: "f", name: "소금빵", eatenOn: null };
  const place = { flagId: "g", label: "성수동", address: "", lat: 37.5, lng: 127 };

  it("지워도 남는 음식과 깃발을 적는다", () => {
    expect(bucketKeptText({ food, place })).toBe("먹도감의 “소금빵”과 지도의 깃발은 남아요.");
    expect(bucketKeptText({ food: { ...food, name: "두쫀쿠" }, place: null })).toBe("먹도감의 “두쫀쿠”는 남아요.");
    expect(bucketKeptText({ food: null, place })).toBe("지도의 깃발은 남아요.");
    expect(bucketKeptText({})).toBe("");
  });

  it("뽑아 둔 깃발은 지도에 없어서 말하지 않는다", () => {
    expect(bucketKeptText({ food: null, place: { ...place, hidden: true } })).toBe("");
  });
});

describe("isLinkedFoodEaten", () => {
  it("먹은 날이 있으면 먹은 음식이다", () => {
    expect(isLinkedFoodEaten({ id: "f", name: "소금빵", eatenOn: "2026-12-03" })).toBe(true);
    expect(isLinkedFoodEaten({ id: "f", name: "소금빵", eatenOn: null })).toBe(false);
  });

  it("먹은 날을 보내지 않는 예전 서버면 알 수 없다", () => {
    expect(isLinkedFoodEaten({ id: "f", name: "소금빵" })).toBeUndefined();
  });
});

describe("foodToEatWith", () => {
  it("이은 음식이 아직 먹을 음식이면 그 음식을 묻는다", () => {
    const food = { id: "f", name: "소금빵", eatenOn: null };
    expect(foodToEatWith({ food })).toBe(food);
  });

  it("이은 음식이 없거나 이미 먹은 음식이면 묻지 않는다", () => {
    expect(foodToEatWith({ food: null })).toBeUndefined();
    expect(foodToEatWith({})).toBeUndefined();
    expect(foodToEatWith({ food: { id: "f", name: "소금빵", eatenOn: "2026-12-03" } })).toBeUndefined();
  });

  it("먹은 날을 보내지 않는 예전 서버면 묻지 않는다", () => {
    expect(foodToEatWith({ food: { id: "f", name: "소금빵" } })).toBeUndefined();
  });
});
