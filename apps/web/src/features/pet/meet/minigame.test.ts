import { describe, expect, it } from "vitest";
import { FOOD, HELD } from "@/features/pet/parts.js";
import { botDelayOf, CARD_FACES, EMPTY_TABLE, isMyTurn, MISS_MS, missedCardsOf, newerMinigame, outcomeOf, reactionsOf, readMinigame, tableAfter, type IMinigame } from "./minigame";

const cards = (over: Partial<IMinigame> = {}): IMinigame => ({
  id: 1, kind: "cards", status: "playing", solo: false, me: 1, turn: 1, cells: Array.from({ length: 20 }, () => 0), faces: Array.from({ length: 20 }, () => -1), open: [], last: -1, line: [], winner: 0, wins: [0, 0], ...over,
});
/** taken에 적은 카드를 그 사람이 가져간 판 */
const taken = (owners: Record<number, number>) => cards().cells.map((_, at) => owners[at] ?? 0);

describe("readMinigame", () => {
  it("서버가 보낸 판을 읽는다", () => {
    const raw = { rev: 5, game: { id: 3, kind: "four", status: "playing", me: 2, turn: 1, cells: Array.from({ length: 42 }, () => 0), last: -1, winner: 0, wins: [1, 2] } };
    expect(readMinigame(raw)).toEqual({ rev: 5, game: { ...raw.game, solo: false, faces: [], open: [], line: [] } });
    expect(readMinigame({ rev: 5, game: { ...raw.game, solo: true } })?.game?.solo).toBe(true);
  });

  it("모르는 게임이나 칸 수가 다른 판은 없는 것으로 본다", () => {
    expect(readMinigame({ rev: 5, game: { id: 3, kind: "chess", status: "playing", me: 1, turn: 1, cells: [] } })).toEqual({ rev: 5, game: null });
    expect(readMinigame({ rev: 5, game: { id: 3, kind: "omok", status: "playing", me: 1, turn: 1, cells: [0, 0] } })).toEqual({ rev: 5, game: null });
    expect(readMinigame({ rev: 5, game: { id: 3, kind: "omok", status: "invited", me: 1, turn: 0, cells: [] } })?.game).toMatchObject({ kind: "omok", status: "invited" });
  });

  it("동시에 고르는 게임은 1번과 2번의 것을 나와 상대의 것으로 나눠 읽는다", () => {
    const raw = { id: 3, kind: "same", status: "playing", me: 1, turn: 1, cells: [], last: -1, winner: 0, wins: [0, 0], picks: { ready: [true, false], mine: 1, rounds: [{ picks: [0, 1], winner: 0 }], questions: [["바다", "산"], ["봄", "가을"]] } };
    expect(readMinigame({ rev: 5, game: raw })?.game?.picks).toEqual({ mine: 1, isMateReady: false, rounds: [{ mine: 0, theirs: 1, winner: 0 }], questions: raw.picks.questions });
    expect(readMinigame({ rev: 5, game: { ...raw, me: 2, picks: { ...raw.picks, mine: -1 } } })?.game?.picks).toMatchObject({ mine: -1, isMateReady: true, rounds: [{ mine: 1, theirs: 0 }] });
    expect(readMinigame({ rev: 5, game: { ...raw, picks: undefined } })?.game).toBeNull();
    expect(readMinigame({ rev: 5, game: { ...raw, status: "invited", turn: 0, picks: undefined } })?.game).toMatchObject({ kind: "same", status: "invited" });
  });

  it("까닭은 아는 것만 읽고, 예전 서버의 답은 무시한다", () => {
    expect(readMinigame({ rev: 6, game: null, why: "quit" })).toEqual({ rev: 6, game: null, why: "quit" });
    expect(readMinigame({ rev: 6, game: null, why: "bored" })).toEqual({ rev: 6, game: null });
    expect(readMinigame(undefined)).toBeUndefined();
  });
});

describe("newerMinigame", () => {
  it("늦게 온 옛 판으로 되돌아가지 않는다", () => {
    const now = { rev: 10, game: cards() };
    expect(newerMinigame(now, { rev: 9, game: null })).toBe(now);
    expect(newerMinigame(now, { rev: 10, game: null })).toBe(now);
    expect(newerMinigame(now, undefined)).toBe(now);
    expect(newerMinigame(now, { rev: 11, game: null }).game).toBeNull();
  });
});

describe("tableAfter", () => {
  const playing = tableAfter(EMPTY_TABLE, { rev: 1, game: cards() });
  const over = tableAfter(playing, { rev: 2, game: cards({ status: "over", winner: 1 }) });

  it("하던 판은 다시 들어와도 이어서 보이고, 없어지면 치운다", () => {
    expect(playing.board).toMatchObject({ status: "playing" });
    expect(tableAfter(playing, { rev: 2, game: null, why: "quit" }).board).toBeNull();
  });

  it("끝난 판은 한 판 더 묻는 동안과 거절당한 뒤에도 남고, 새 판이 시작되면 바뀐다", () => {
    const asked = tableAfter(over, { rev: 3, game: cards({ id: 2, status: "invited", cells: [] }) });
    expect(asked.board).toBe(over.board);
    expect(tableAfter(asked, { rev: 4, game: null, why: "declined" }).board).toBe(over.board);
    expect(tableAfter(asked, { rev: 4, game: cards({ id: 2 }) }).board).toMatchObject({ id: 2, status: "playing" });
  });

  it("다시 들어왔을 때 이미 끝난 판은 열지 않는다", () => {
    expect(tableAfter(EMPTY_TABLE, { rev: 2, game: cards({ status: "over" }) }).board).toBeNull();
  });

  it("같은 소식을 또 받으면 그대로다", () => {
    expect(tableAfter(over, { rev: 2, game: cards() })).toBe(over);
    expect(tableAfter(over, undefined)).toBe(over);
  });
});

describe("판 읽기", () => {
  it("끝난 판에는 내 차례가 없고, 이긴 사람으로 결과를 정한다", () => {
    expect(isMyTurn(cards())).toBe(true);
    expect(isMyTurn(cards({ turn: 2 }))).toBe(false);
    expect(isMyTurn(cards({ status: "over" }))).toBe(false);
    expect(outcomeOf(cards())).toBeUndefined();
    expect(outcomeOf(cards({ status: "over", winner: 1 }))).toBe("win");
    expect(outcomeOf(cards({ status: "over", winner: 1, me: 2 }))).toBe("lose");
    expect(outcomeOf(cards({ status: "over" }))).toBe("draw");
  });

  it("틀린 두 장만 다시 덮는다", () => {
    expect(missedCardsOf(cards({ open: [3] }))).toEqual([]);
    expect(missedCardsOf(cards({ open: [3, 7] }))).toEqual([3, 7]);
    expect(missedCardsOf(cards({ open: [3, 13], cells: taken({ 3: 1, 13: 1 }) }))).toEqual([]);
  });

  it("카드 그림은 모두 캐릭터가 손에 드는 음식이고 겹치지 않는다", () => {
    expect(new Set(CARD_FACES).size).toBe(16);
    for (const face of CARD_FACES) expect(FOOD[face] ?? HELD[face], face).toBeTypeOf("function");
  });
});

describe("botDelayOf", () => {
  const waiting = (over: Partial<IMinigame> = {}) => ({ rev: 7, game: cards({ solo: true, turn: 2, ...over }) });

  it("혼자 하는 판에서 상대 캐릭터의 차례일 때만 조금 기다렸다가 둔다", () => {
    expect(botDelayOf(waiting(), undefined, 0)).toBe(700);
    expect(botDelayOf(waiting(), undefined, 1)).toBe(1400);
    expect(botDelayOf(waiting({ turn: 1 }), undefined, 0)).toBeUndefined();
    expect(botDelayOf(waiting({ solo: false }), undefined, 0)).toBeUndefined();
    expect(botDelayOf(waiting({ status: "over" }), undefined, 0)).toBeUndefined();
    expect(botDelayOf({ rev: 7, game: null }, undefined, 0)).toBeUndefined();
  });

  it("같은 번호의 판에는 다시 보내지 않고, 카드를 한 장 뒤집어 번호가 바뀌면 또 보낸다", () => {
    expect(botDelayOf(waiting(), 7, 0)).toBeUndefined();
    expect(botDelayOf({ ...waiting({ open: [3] }), rev: 8 }, 7, 0)).toBe(700);
  });

  it("내가 틀린 두 장이 덮일 때까지는 더 기다린다", () => {
    expect(botDelayOf(waiting({ open: [3, 7] }), undefined, 0)).toBeGreaterThan(MISS_MS);
  });
});

describe("reactionsOf", () => {
  it("짝을 맞힌 사람이 폴짝 뛴다", () => {
    const next = cards({ cells: taken({ 0: 2, 10: 2 }) });
    expect(reactionsOf(cards(), next)).toEqual([{ who: "mate", act: "hop" }]);
    expect(reactionsOf(cards({ me: 2 }), { ...next, me: 2 })).toEqual([{ who: "me", act: "hop" }]);
  });

  it("끝나면 이긴 쪽은 신나고 진 쪽은 삐진다", () => {
    expect(reactionsOf(cards(), cards({ status: "over", winner: 2 }))).toEqual([{ who: "me", act: "sulk" }, { who: "mate", act: "cheer" }]);
  });

  it("다시 들어와 끝난 판을 처음 받았거나 다른 판이면 반응하지 않는다", () => {
    const over = cards({ status: "over", winner: 1 });
    expect(reactionsOf(null, over)).toEqual([]);
    expect(reactionsOf(over, over)).toEqual([]);
    expect(reactionsOf(cards({ id: 9 }), over)).toEqual([]);
    expect(reactionsOf(cards(), null)).toEqual([]);
  });
});
