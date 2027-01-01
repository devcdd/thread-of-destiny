import { describe, expect, it } from "vitest";
import { botDelayOf, outcomeOf, reactionsOf, type IMinigame } from "./minigame";
import { COUNT_MS, endDelayOf, matchesOf, roundWinsOf, SAME_ROUNDS, sameEndingOf, SHOW_MS, shownGameOf, type IPicks, type TPickGame } from "./pickGame";

type TRound = readonly [mine: number, theirs: number, winner: number];
const game = (kind: TPickGame, rounds: readonly TRound[], over: Partial<IMinigame> = {}, picks: Partial<IPicks> = {}): IMinigame => ({
  id: 1, kind, status: "playing", solo: false, me: 1, turn: 1, cells: [], faces: [], open: [], last: -1, line: [], winner: 0, wins: [0, 0],
  picks: { mine: -1, isMateReady: false, rounds: rounds.map(([mine, theirs, winner]) => ({ mine, theirs, winner })), questions: [], ...picks }, ...over,
});
const WON: TRound = [1, 0, 1];
const LOST: TRound = [0, 1, 2];
const SAME: TRound = [0, 0, 0];
const OTHER: TRound = [0, 1, 0];
const QUESTIONS = Array.from({ length: SAME_ROUNDS }, (_, at) => [`왼쪽${at}`, `오른쪽${at}`] as const);

describe("결과", () => {
  it("이심전심은 비긴 것이 아니라 함께 끝난 것이다", () => {
    expect(outcomeOf(game("same", [SAME], { status: "over" }))).toBe("together");
    expect(outcomeOf(game("rps", [WON], { status: "over", winner: 1 }))).toBe("win");
    expect(matchesOf(game("same", [SAME, OTHER, SAME]))).toBe(2);
    expect(matchesOf(game("rps", [[1, 1, 0]]))).toBe(0);
    expect(roundWinsOf(game("rps", [WON, LOST, WON]), 1)).toBe(2);
  });

  it("끝난 말은 통한 수마다 있고 많이 통할 때와 적게 통할 때가 다르다", () => {
    const words = Array.from({ length: SAME_ROUNDS + 1 }, (_, matches) => sameEndingOf(matches).word);
    expect(new Set(words).size).toBe(4);
    expect(words[0]).toBe(words[1]);
    expect(words[2]).toBe(words[3]);
  });
});

describe("shownGameOf", () => {
  it("세는 동안에는 공개된 것과 바뀐 승패를 감춘다", () => {
    const over = game("rps", [WON, WON, WON], { status: "over", winner: 1, wins: [2, 1] });
    const shown = shownGameOf(over, "count");
    expect(shown).toMatchObject({ status: "playing", winner: 0, wins: [1, 1], picks: { mine: 1, isMateReady: true } });
    expect(shown.picks?.rounds).toHaveLength(2);
    expect(shownGameOf({ ...over, winner: 2 }, "count").wins).toEqual([2, 0]);
    expect(shownGameOf(over, "show")).toBe(over);
    expect(shownGameOf(over, "pick")).toBe(over);
  });

  it("이심전심은 세는 동안 다음 문제를 보이지 않고, 마지막 문제를 보여 준 뒤에 끝난다", () => {
    const next = game("same", [SAME], {}, { questions: QUESTIONS.slice(0, 2) });
    expect(shownGameOf(next, "count").picks?.questions).toEqual(QUESTIONS.slice(0, 1));
    const over = game("same", [SAME, SAME, SAME, SAME, OTHER], { status: "over" }, { questions: QUESTIONS });
    expect(shownGameOf(over, "count").picks?.questions).toHaveLength(SAME_ROUNDS);
    expect(shownGameOf(over, "show").status).toBe("playing");
    expect(shownGameOf(over, "pick").status).toBe("over");
  });
});

describe("botDelayOf", () => {
  const view = (rounds: readonly TRound[], picks: Partial<IPicks> = {}, over: Partial<IMinigame> = {}) => ({ rev: 7, game: game("rps", rounds, { solo: true, ...over }, picks) });

  it("상대 캐릭터는 내가 골랐든 아니든 아직 고르지 않았으면 고른다", () => {
    expect(botDelayOf(view([]), undefined, 0)).toBe(700);
    expect(botDelayOf(view([], { mine: 1 }, { turn: 2 }), undefined, 0)).toBe(700);
    expect(botDelayOf(view([], { isMateReady: true }), undefined, 0)).toBeUndefined();
    expect(botDelayOf(view([], {}, { status: "over" }), undefined, 0)).toBeUndefined();
    expect(botDelayOf(view([]), 7, 0)).toBeUndefined();
  });

  it("펼친 것을 보여 주는 동안에는 고르지 않는다", () => {
    expect(botDelayOf(view([WON]), undefined, 0)).toBe(700 + COUNT_MS + SHOW_MS);
    expect(botDelayOf(view([WON], { mine: 1 }, { turn: 2 }), undefined, 0)).toBe(700);
  });
});

describe("reactionsOf", () => {
  it("가위바위보는 펼치는 때에 이긴 쪽이 뛰고, 끝나면 진 쪽이 삐진다", () => {
    expect(reactionsOf(game("rps", []), game("rps", [LOST]))).toEqual([{ who: "mate", act: "hop", afterMs: COUNT_MS }]);
    expect(reactionsOf(game("rps", []), game("rps", [[1, 1, 0]]))).toEqual([]);
    expect(reactionsOf(game("rps", []), game("rps", [LOST], { status: "over", winner: 2 }))).toEqual([{ who: "me", act: "sulk", afterMs: COUNT_MS }, { who: "mate", act: "cheer", afterMs: COUNT_MS }]);
  });

  it("이심전심은 몇 개가 통했든 아무도 삐지지 않는다", () => {
    for (let matches = 0; matches <= SAME_ROUNDS; matches++) {
      const rounds = Array.from({ length: SAME_ROUNDS }, (_, at) => (at < matches ? SAME : OTHER));
      const reactions = reactionsOf(game("same", rounds.slice(0, -1)), game("same", rounds, { status: "over" }));
      expect(reactions.map(({ act }) => act)).not.toContain("sulk");
      expect(reactions.at(-1)).toEqual({ who: "mate", act: matches >= 4 ? "cheer" : "hop", afterMs: endDelayOf("same") });
    }
  });

  it("고르기만 하고 아직 공개되지 않았으면 반응하지 않는다", () => {
    expect(reactionsOf(game("same", []), game("same", [], {}, { isMateReady: true }))).toEqual([]);
  });
});
