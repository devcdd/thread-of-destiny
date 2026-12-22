import { describe, expect, it } from "vitest";
import type { IBalanceGame } from "./api";
import { inCategories, matchOf, playedOf, queueOf } from "./balance";

const game = (id: string, over: Partial<IBalanceGame> = {}): IBalanceGame => ({
  id, category: "love", a: "가", b: "나", mine: null, mineAt: null, partnerAnswered: false, partner: null, ...over,
});
const ids = (games: IBalanceGame[]) => games.map(({ id }) => id);

describe("queueOf", () => {
  it("상대가 고른 것을 앞에, 건너뛴 것을 뒤에 두고 내가 고른 것은 뺀다", () => {
    const games = [game("1"), game("2", { mine: "a" }), game("3", { partnerAnswered: true }), game("4"), game("5")];
    expect(ids(queueOf(games, []))).toEqual(["3", "1", "4", "5"]);
    expect(ids(queueOf(games, ["4", "3"]))).toEqual(["1", "5", "4", "3"]);
  });
});

describe("matchOf", () => {
  it("둘 다 고른 것만 센다", () => {
    const games = [game("1", { mine: "a", partner: "a" }), game("2", { mine: "a", partner: "b" }), game("3", { mine: "a", partner: "a" }), game("4", { mine: "a" })];
    expect(matchOf(games)).toEqual({ opened: 3, matched: 2, percent: 67 });
    expect(matchOf([])).toEqual({ opened: 0, matched: 0, percent: 0 });
  });
});

it("고른 게임은 최근에 고른 것부터 나온다", () => {
  const games = [game("1", { mine: "a", mineAt: "2026-12-20T00:00:00Z" }), game("2"), game("3", { mine: "b", mineAt: "2026-12-21T00:00:00Z" })];
  expect(ids(playedOf(games))).toEqual(["3", "1"]);
});

it("종류를 고르지 않으면 모두 나온다", () => {
  const games = [game("1"), game("2", { category: "fun" })];
  expect(ids(inCategories(games, []))).toEqual(["1", "2"]);
  expect(ids(inCategories(games, ["fun"]))).toEqual(["2"]);
});
