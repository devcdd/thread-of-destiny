import { describe, expect, it } from "vitest";
import type { IBucketItem } from "./api";
import { filterBucket, isLinkedFoodEaten, parseBucketFilter, toggleCategory } from "./bucket";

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
    expect(filterBucket(items, "all").map(each => each.id)).toEqual(["ramen", "jeju", "none"]);
  });

  it("여러 카테고리를 고른 것은 그 카테고리마다 보인다", () => {
    expect(filterBucket(items, "eat").map(each => each.id)).toEqual(["ramen", "jeju"]);
    expect(filterBucket(items, "go").map(each => each.id)).toEqual(["jeju"]);
    expect(filterBucket(items, "do")).toEqual([]);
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

describe("parseBucketFilter", () => {
  it("남겨 둔 카테고리를 그대로 되살린다", () => {
    expect(parseBucketFilter("go")).toBe("go");
  });

  it("없거나 모르는 값이면 전체로 연다", () => {
    expect(parseBucketFilter(null)).toBe("all");
    expect(parseBucketFilter("sleep")).toBe("all");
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
