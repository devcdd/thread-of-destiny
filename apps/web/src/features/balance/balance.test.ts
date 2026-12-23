import { describe, expect, it } from "vitest";
import type { IBalanceGame } from "./api";
import { hasBalanceNews, isUnseenResult, matchPercentOf, questionOf, queueOf, resultsOf, waitingOf } from "./balance";

const game = (id: string, over: Partial<IBalanceGame> = {}): IBalanceGame => ({
  id, a: "가", b: "나", mine: null, mineAt: null, partnerAnswered: false, partner: null, openedAt: null, ...over,
});
const ids = (games: IBalanceGame[]) => games.map(({ id }) => id);

describe("queueOf", () => {
  it("상대가 고른 것을 앞에, 건너뛴 것을 뒤에 두고 내가 고른 것은 뺀다", () => {
    const games = [game("1"), game("2", { mine: "a" }), game("3", { partnerAnswered: true }), game("4"), game("5")];
    expect(ids(queueOf(games, []))).toEqual(["3", "1", "4", "5"]);
    expect(ids(queueOf(games, ["4", "3"]))).toEqual(["1", "5", "4", "3"]);
  });
});

describe("resultsOf", () => {
  it("둘 다 고른 것만 최근에 열린 것부터 준다", () => {
    const games = [
      game("1", { mine: "a", mineAt: "2026-12-22T00:00:00Z", partnerAnswered: true, partner: "a", openedAt: "2026-12-22T00:00:00Z" }),
      game("2", { mine: "a", mineAt: "2026-12-20T00:00:00Z", partnerAnswered: true, partner: "b", openedAt: "2026-12-23T00:00:00Z" }),
      game("3", { mine: "a", mineAt: "2026-12-23T00:00:00Z" }),
      game("4", { partnerAnswered: true }),
    ];
    expect(ids(resultsOf(games))).toEqual(["2", "1"]);
  });
});

describe("waitingOf", () => {
  it("한 명만 고른 것을 고를 차례인 사람으로 나눈다", () => {
    const games = [
      game("1", { mine: "a", mineAt: "2026-12-20T00:00:00Z" }),
      game("2", { mine: "b", mineAt: "2026-12-21T00:00:00Z" }),
      game("3", { partnerAnswered: true }),
      game("4", { mine: "a", partnerAnswered: true, partner: "a" }),
      game("5"),
    ];
    const { mine, partner } = waitingOf(games);
    expect(ids(mine)).toEqual(["3"]);
    expect(ids(partner)).toEqual(["2", "1"]);
  });
});

describe("isUnseenResult", () => {
  const opened = game("1", { mine: "a", mineAt: "2026-12-20T00:00:00Z", partner: "a", openedAt: "2026-12-22T00:00:00Z" });

  it("마지막으로 본 뒤에 상대가 골라 열린 것만 새것이다", () => {
    expect(isUnseenResult(opened, "2026-12-21T00:00:00Z")).toBe(true);
    expect(isUnseenResult(opened, "2026-12-22T00:00:00Z")).toBe(false);
    expect(isUnseenResult(opened, "")).toBe(true);
    expect(isUnseenResult({ ...opened, mineAt: opened.openedAt }, "2026-12-21T00:00:00Z")).toBe(false);
  });

  it("처음 여는 기기에서는 쌓여 있던 결과를 새것으로 치지 않는다", () => {
    expect(isUnseenResult(opened, null)).toBe(false);
  });
});

describe("hasBalanceNews", () => {
  const turn = game("1", { partnerAnswered: true });
  const opened = game("2", { mine: "a", mineAt: "2026-12-20T00:00:00Z", partnerAnswered: true, partner: "a", openedAt: "2026-12-22T00:00:00Z" });

  it("상대가 먼저 고른 게임을 아직 모르면 새 소식이고, 밸런스게임을 연 뒤에는 아니다", () => {
    expect(hasBalanceNews([turn], { turns: [], resultAt: null })).toBe(true);
    expect(hasBalanceNews([turn], { turns: ["1"], resultAt: null })).toBe(false);
  });

  it("상대가 나중에 골라 열린 결과를 아직 안 봤으면 새 소식이다", () => {
    expect(hasBalanceNews([opened], { turns: [], resultAt: "2026-12-21T00:00:00Z" })).toBe(true);
    expect(hasBalanceNews([opened], { turns: [], resultAt: "2026-12-22T00:00:00Z" })).toBe(false);
  });

  it("상대를 기다리는 게임만 있으면 새 소식이 아니다", () => {
    expect(hasBalanceNews([game("3", { mine: "a", mineAt: "2026-12-20T00:00:00Z" })], { turns: [], resultAt: "" })).toBe(false);
  });
});

it("정하자로 옮기면 두 선택지를 채우고 내가 고른 쪽을 내 답으로 둔다", () => {
  expect(questionOf(game("1", { mine: "b", partner: "a" }))).toMatchObject({ title: "가 vs 나", type: "together", options: ["가", "나"], answer: 1 });
  expect(questionOf(game("1"))).not.toHaveProperty("answer");
});

it("같은 답의 비율은 반올림하고, 열린 것이 없으면 0이다", () => {
  const games = [game("1", { mine: "a", partner: "a" }), game("2", { mine: "a", partner: "b" }), game("3", { mine: "b", partner: "b" })];
  expect(matchPercentOf(games)).toBe(67);
  expect(matchPercentOf([])).toBe(0);
});
