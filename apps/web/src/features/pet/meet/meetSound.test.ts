import { afterEach, describe, expect, it, vi } from "vitest";
import { petSound } from "@/features/pet/sound/player";
import { SOUNDS } from "@/features/pet/sound/recipes";
import { MEET_CUES, minigameCuesOf, playMeetSound, playToySound, TOY_SOUNDS, toySoundOf, type TMeetCue } from "./meetSound";
import type { IMinigame, TMinigame } from "./minigame";
import { COUNT_MS, SHOW_MS, type IPickRound, type TPickGame } from "./pickGame";
import { OUTDOORS } from "./venuePlans";

const play = vi.spyOn(petSound, "play").mockImplementation(() => undefined);
afterEach(() => void play.mockClear());

const toys = Object.values(OUTDOORS).flatMap(({ toys }) => toys);

describe("놀 것의 소리", () => {
  it("따로 적은 놀 것이 모두 어느 장소에 있다", () => {
    expect(toys.map(({ id }) => id)).toEqual(expect.arrayContaining(Object.keys(TOY_SOUNDS)));
  });

  it("모든 놀 것에 만들 수 있는 소리가 있다", () => {
    for (const toy of toys) expect(SOUNDS).toContain(toySoundOf(toy));
  });

  it("따로 적지 않으면 종류를 따르고, 종류로도 모르면 기본 소리다", () => {
    expect(toySoundOf({ id: "cat", kind: "pet" })).toBe("critter");
    expect(toySoundOf({ id: "sprout", kind: "build" })).toBe("splash");
    expect(toySoundOf({ id: "shellA", kind: "pick" })).toBe("pop");
    expect(toySoundOf({ id: "later", kind: "touch" })).toBe("pop");
  });

  it("되돌리는 것은 누르는 소리만 낸다", () => {
    playToySound({ id: "fire", kind: "touch" }, false);
    playToySound({ id: "fire", kind: "touch" }, true);
    expect(play.mock.calls.map(([sound]) => sound)).toEqual(["spark", "tap"]);
  });
});

describe("playMeetSound", () => {
  it("상대가 한 것은 내가 한 것보다 작게 내거나 내지 않는다", () => {
    for (const cue of Object.keys(MEET_CUES) as TMeetCue[]) {
      play.mockClear();
      playMeetSound(cue);
      expect(play.mock.lastCall?.[2]?.loudness).toBe(1);
      play.mockClear();
      playMeetSound(cue, "mate");
      expect(play.mock.lastCall?.[2]?.loudness ?? 0).toBeLessThan(1);
    }
  });
});

describe("minigameCuesOf", () => {
  const board = (kind: TMinigame, over: Partial<IMinigame> = {}): IMinigame => ({
    id: 1, kind, status: "playing", solo: false, me: 1, turn: 1, cells: Array.from({ length: kind === "cards" ? 20 : 42 }, () => 0), faces: [], open: [], last: -1, line: [], winner: 0, wins: [0, 0], ...over,
  });
  /** at의 카드를 who가 가져간 판 */
  const taken = (who: number, ...at: number[]) => Array.from({ length: 20 }, (_, each) => (at.includes(each) ? who : 0));

  it("상대가 하자고 한 초대만 한 번 알린다", () => {
    const invited = board("omok", { status: "invited", me: 2, cells: [] });
    expect(minigameCuesOf(null, invited)).toEqual([["invite", "mate"]]);
    expect(minigameCuesOf(invited, { ...invited })).toEqual([]);
    expect(minigameCuesOf(null, { ...invited, me: 1 })).toEqual([]);
  });

  it("초대를 받거나 한 판 더 하면 시작하는 소리를 낸다", () => {
    expect(minigameCuesOf(board("omok", { status: "invited" }), board("omok"))).toEqual([["start", "me"]]);
    expect(minigameCuesOf(board("omok", { status: "over" }), board("omok", { id: 2 }))).toEqual([["start", "me"]]);
    expect(minigameCuesOf(board("omok"), null)).toEqual([]);
  });

  it("돌은 둔 사람을 가리고, 사목은 떨어져서 닿는 소리다", () => {
    expect(minigameCuesOf(board("omok"), board("omok", { last: 5, turn: 2 }))).toEqual([["stone", "me"]]);
    expect(minigameCuesOf(board("four", { last: 5, turn: 2 }), board("four", { last: 12 }))).toEqual([["disc", "mate"]]);
    expect(minigameCuesOf(board("omok", { last: 5 }), board("omok", { last: 5 }))).toEqual([]);
  });

  it("카드는 뒤집을 때마다 내고, 둘째 장이면 맞혔는지도 알린다", () => {
    const first = board("cards", { open: [3], last: 3 });
    expect(minigameCuesOf(board("cards"), first)).toEqual([["flip", "me"]]);
    expect(minigameCuesOf(first, board("cards", { open: [3, 7], last: 7, cells: taken(1, 3, 7) }))).toEqual([["flip", "me"], ["match", "me"]]);
    expect(minigameCuesOf(first, board("cards", { open: [3, 7], last: 7, turn: 2 }))).toEqual([["flip", "me"], ["miss", "me"]]);
  });

  it("내가 틀린 둘째 카드를 상대가 이어서 뒤집어도 소리를 낸다", () => {
    const missed = board("cards", { open: [3, 7], last: 7, turn: 2 });
    expect(minigameCuesOf(missed, board("cards", { open: [7], last: 7, turn: 2 }))).toEqual([["flip", "mate"]]);
  });

  it("끝나면 마지막 수 다음에 결과를 낸다", () => {
    const over = { status: "over", last: 9 } as const;
    expect(minigameCuesOf(board("omok"), board("omok", { ...over, winner: 1 }))).toEqual([["stone", "me"], ["win", "me"]]);
    expect(minigameCuesOf(board("four", { turn: 2 }), board("four", { ...over, winner: 2 }))).toEqual([["disc", "mate"], ["lose", "me"]]);
    expect(minigameCuesOf(board("cards", { open: [1] }), board("cards", { ...over, open: [1, 9], cells: taken(1, 1, 9) }))).toEqual([["flip", "me"], ["draw", "me"]]);
  });

  describe("동시에 고르는 게임", () => {
    const pick = (kind: TPickGame, rounds: readonly (readonly [number, number, number])[], over: Partial<IMinigame> = {}, isMateReady = false) =>
      board(kind, { cells: [], picks: { mine: -1, isMateReady, rounds: rounds.map(([mine, theirs, winner]): IPickRound => ({ mine, theirs, winner })), questions: [] }, ...over });
    const beats = [["beat", "me", 0], ["beat", "me", COUNT_MS / 3], ["beat", "me", (COUNT_MS * 2) / 3], ["flip", "me", COUNT_MS]];

    it("상대가 골랐을 때만 한 번 알린다", () => {
      const ready = pick("rps", [], {}, true);
      expect(minigameCuesOf(pick("rps", []), ready)).toEqual([["ready", "mate"]]);
      expect(minigameCuesOf(ready, { ...ready, turn: 2 })).toEqual([]);
      expect(minigameCuesOf(pick("rps", []), pick("rps", [], { turn: 2 }))).toEqual([]);
    });

    it("가위바위보는 셋을 세고 펼친 뒤에 이기고 진 것을 알린다", () => {
      expect(minigameCuesOf(pick("rps", []), pick("rps", [[1, 0, 1]]))).toEqual([...beats, ["match", "me", COUNT_MS]]);
      expect(minigameCuesOf(pick("rps", []), pick("rps", [[0, 1, 2]]))).toEqual([...beats, ["miss", "me", COUNT_MS]]);
      expect(minigameCuesOf(pick("rps", []), pick("rps", [[1, 1, 0]]))).toEqual(beats);
      expect(minigameCuesOf(pick("rps", []), pick("rps", [[0, 1, 2]], { status: "over", winner: 2 }))).toEqual([...beats, ["lose", "me", COUNT_MS]]);
    });

    it("이심전심은 달라도 틀린 소리를 내지 않고, 다 통했을 때만 이긴 소리로 끝난다", () => {
      const same = [0, 0, 0] as const;
      const other = [0, 1, 0] as const;
      expect(minigameCuesOf(pick("same", []), pick("same", [same]))).toEqual([...beats, ["match", "me", COUNT_MS]]);
      expect(minigameCuesOf(pick("same", []), pick("same", [other]))).toEqual(beats);
      const four = [same, same, same, same];
      expect(minigameCuesOf(pick("same", four), pick("same", [...four, same], { status: "over" }))).toEqual([...beats, ["match", "me", COUNT_MS], ["win", "me", COUNT_MS + SHOW_MS]]);
      expect(minigameCuesOf(pick("same", four), pick("same", [...four, other], { status: "over" }))).toEqual([...beats, ["together", "me", COUNT_MS + SHOW_MS]]);
    });
  });
});
