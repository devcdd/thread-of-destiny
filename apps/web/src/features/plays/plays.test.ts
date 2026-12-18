import { describe, expect, it } from "vitest";
import type { IPlayItem, TPlayCategory } from "./api";
import { cleanPlayTitle, countPlays, countThisYear, filterPlays, numberPlays, searchPlays, sortPlays } from "./plays";

const play = (title: string, category: TPlayCategory, seenOn: string, memo = ""): IPlayItem => ({
  id: title,
  authorId: "a",
  title,
  category,
  memo,
  seenOn,
  createdAt: "2026-12-18T00:00:00Z",
  poster: null,
});

const items = numberPlays([
  play("호프", "movie", "2026-07-20"),
  play("레미제라블", "show", "2025-11-02", "샤롯데씨어터"),
  play("어벤져스: 둠스데이", "movie", "2026-12-18"),
  play("모네 전", "exhibition", "2026-07-20"),
]);

describe("놀도감", () => {
  it("거르기 전 순서로 번호를 붙여서 태그로 걸러도 번호가 그대로다", () => {
    expect(filterPlays(items, "movie").map(item => [item.title, item.no])).toEqual([
      ["호프", 1],
      ["어벤져스: 둠스데이", 3],
    ]);
    expect(filterPlays(items, "all")).toHaveLength(4);
  });

  it("최근에 본 것부터 두고, 같은 날이면 나중에 남긴 것이 앞이다", () => {
    expect(sortPlays(items).map(item => item.title)).toEqual(["어벤져스: 둠스데이", "모네 전", "호프", "레미제라블"]);
  });

  it("태그마다 개수를 센다", () => {
    expect(countPlays(items)).toEqual({ all: 4, movie: 2, show: 1, exhibition: 1 });
  });

  it("올해 본 것만 센다", () => {
    expect(countThisYear(items, "2026-12-18")).toBe(3);
  });

  it("제목과 메모에서 공백과 대소문자를 가리지 않고 찾는다", () => {
    expect(searchPlays(items, "둠스 데이").map(item => item.title)).toEqual(["어벤져스: 둠스데이"]);
    expect(searchPlays(items, "샤롯데").map(item => item.title)).toEqual(["레미제라블"]);
    expect(searchPlays(items, " ")).toHaveLength(4);
  });

  it("제목의 공백을 서버처럼 한 칸으로 줄인다", () => {
    expect(cleanPlayTitle("  어벤져스:   둠스데이 ")).toBe("어벤져스: 둠스데이");
  });
});
