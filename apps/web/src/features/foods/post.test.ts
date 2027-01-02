import { describe, expect, it } from "vitest";
import type { IFoodItem } from "./api";
import { eatenDaysCaption, foodInputOf, foodRemovalText } from "./foods";
import { isReordered, photosOf } from "./photos";
import { formatRating, nudgeRating, parseRating, ratingAt } from "./rating";

const photo = (id: string) => ({ id, url: `/${id}.jpg`, thumbUrl: `/${id}_thumb.jpg`, width: 4, height: 3 });

const food: IFoodItem = {
  id: "a",
  authorId: "me",
  name: "마라탕",
  memo: "2단계",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: "2026-12-31",
  eatenDays: [
    { day: "2026-12-31", time: "19:30", by: null, at: null },
    { day: "2026-12-20", time: null, by: null, at: null },
    { day: "2025-11-02", by: null, at: null },
  ],
  photo: photo("p1"),
  photos: [photo("p1"), photo("p2")],
  categories: ["chinese"],
  place: null,
};

describe("별점", () => {
  it("별의 왼쪽 반은 0.5점, 오른쪽 반은 1점이고 줄 밖은 끝 값으로 본다", () => {
    expect([-0.2, 0, 0.05, 0.1, 0.11, 0.65, 0.9, 1, 1.4].map(ratingAt)).toEqual([0.5, 0.5, 0.5, 0.5, 1, 3.5, 4.5, 5, 5]);
  });
  it("0.1점 단위가 아니거나 안 매긴 값은 버린다", () => {
    expect(["", "0", "0.1", "1.1", "4.3", "5", "5.1", "4.35", "별"].map(parseRating)).toEqual([null, null, 0.1, 1.1, 4.3, 5, null, null, null]);
    for (let tenth = 1; tenth <= 50; tenth++) expect(parseRating(String(tenth / 10))).toBe(tenth / 10);
  });
  it("버튼은 0.1점씩 바꾸고 끝에서 멈춘다", () => {
    expect([nudgeRating(4.5, -1), nudgeRating(1, 1), nudgeRating(5, 1), nudgeRating(0.1, -1)]).toEqual([4.4, 1.1, 5, 0.1]);
    let rating = 0.1;
    for (let i = 0; i < 49; i++) rating = nudgeRating(rating, 1);
    expect(rating).toBe(5);
  });
  it("평균은 소수 첫째 자리까지 적는다", () => expect([4, 4.5, 4.25].map(formatRating)).toEqual(["4", "4.5", "4.3"]));
});

describe("사진", () => {
  it("예전 서버의 음식은 대표 사진 한 장으로 본다", () => {
    expect(photosOf({ photo: photo("p1") }).map(each => each.id)).toEqual(["p1"]);
    expect(photosOf({ photo: null })).toEqual([]);
  });
  it("그사이 상대가 더하거나 뺀 사진은 차례가 바뀐 것으로 보지 않는다", () => {
    expect(isReordered(["a", "b"], ["a", "x", "b"])).toBe(false);
    expect(isReordered(["a", "b", "c"], ["a", "c"])).toBe(false);
    expect(isReordered(["b", "a"], ["a", "b"])).toBe(true);
  });
});

describe("게시글", () => {
  it("먹은 날은 가장 최근 것과 나머지 수를 적는다", () => {
    expect(eatenDaysCaption(food, "2026-12-31")).toBe("12월 31일 오후 7:30 외 2번");
    expect(eatenDaysCaption({ eatenOn: "2026-12-20" }, "2027-01-02")).toBe("26년 12월 20일");
  });
  it("한 항목만 고쳐 저장해도 나머지 항목이 그대로 간다", () => {
    expect(foodInputOf(food)).toEqual({
      name: "마라탕",
      memo: "2단계",
      eatenOn: "2026-12-31",
      eatenDays: ["2026-12-31", "2026-12-20", "2025-11-02"],
      eatenTimes: { "2026-12-31": "19:30" },
      categories: ["chinese"],
      place: null,
    });
  });
  it("지우기 전에 댓글도 지워진다고 알린다", () => {
    expect(foodRemovalText({ ...food, commentCount: 2 })).toBe("먹은 날, 사진, 메모, 댓글도 함께 지워지고 되돌릴 수 없어요.");
    expect(foodRemovalText(food)).not.toContain("댓글");
  });
});
