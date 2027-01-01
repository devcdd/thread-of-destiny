import { COUNT_MS, isPickGame, pickReactionsOf, readPicks, SHOW_MS, type IPicks } from "./pickGame";

/**
 * 미니게임. 만나기에서 같은 장소에 있는 둘이 번갈아 두거나 동시에 고르는 놀이다.
 * 판과 차례와 승패는 서버(pet/minigame.go)가 정하고, 화면은 받은 판을 그리고 둘 자리만 보낸다.
 * 상대가 만나기에 없으면 상대 캐릭터와 혼자 한다. 상대 캐릭터의 수도 서버가 고르고, 화면은 언제 둘지만 정한다
 */

/** 서버 pet/minigame_rules.go의 이름과 같다 */
export type TMinigame = "cards" | "omok" | "four" | "rps" | "same";
export type TPlayer = 1 | 2;
/** 판이 없어진 까닭. 내가 없앴으면 오지 않는다 */
export type TMinigameEnd = "declined" | "quit" | "expired" | "left";

export interface IMinigame {
  id: number;
  kind: TMinigame;
  /** invited면 아직 상대가 받지 않았다 */
  status: "invited" | "playing" | "over";
  /** 상대 캐릭터와 혼자 하는 판인지. 상대 화면에는 보이지 않는다 */
  solo: boolean;
  /** 내 번호. 1이 먼저 한다. invited일 때는 1이면 내가 하자고 한 것이다 */
  me: TPlayer;
  /** 지금 둘 사람. 동시에 고르는 게임에서는 내가 아직 고르지 않았으면 나고, 골랐으면 상대다 */
  turn: TPlayer;
  /** 칸마다 둔 사람. 카드는 가져간 사람이고, 비어 있거나 아직 가져가지 않았으면 0이다 */
  cells: number[];
  /** 카드의 그림 번호. 덮여 있으면 -1이다 */
  faces: number[];
  /** 이번 차례에 뒤집은 카드. 틀린 두 장은 다음에 뒤집을 때까지 남아 있다 */
  open: number[];
  /** 마지막으로 둔 자리. 없으면 -1이다 */
  last: number;
  line: number[];
  /** 이긴 사람. 비겼으면 0이다 */
  winner: number;
  /** 이번에 만나서 내가 이긴 수와 상대가 이긴 수 */
  wins: readonly [mine: number, theirs: number];
  /** 동시에 고르는 게임에만 있다 */
  picks?: IPicks;
}

export interface IMinigameView {
  /** 판이 바뀔 때마다 커진다 */
  rev: number;
  game: IMinigame | null;
  why?: TMinigameEnd;
}

export const MINIGAME_LABELS: Record<TMinigame, string> = { cards: "카드 뒤집기", omok: "오목", four: "사목", rps: "가위바위보", same: "이심전심" };

export const OMOK_SIZE = 15;
export const FOUR_COLS = 7;
export const FOUR_ROWS = 6;

/** 카드에 그리는 음식. 번호로 주고받아서 차례를 바꾸거나 줄이면 안 되고, 수는 서버의 cardFaces와 같다 */
export const CARD_FACES = ["onigiri", "donut", "lollipop", "icecream", "fishbread", "gimbap", "ricebowl", "burger", "pizza", "drumstick", "strawberry", "candy", "cupcake", "pudding", "icepop", "dumpling"] as const;

const ENDS: readonly TMinigameEnd[] = ["declined", "quit", "expired", "left"];
const CELL_COUNTS: Record<TMinigame, number> = { cards: 20, omok: OMOK_SIZE * OMOK_SIZE, four: FOUR_COLS * FOUR_ROWS, rps: 0, same: 0 };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const numbersOf = (value: unknown) => (Array.isArray(value) ? value.filter(isNumber) : []);
const isPlayer = (value: unknown): value is TPlayer => value === 1 || value === 2;

const readGame = (raw: unknown): IMinigame | null => {
  if (!isRecord(raw) || !isNumber(raw.id) || !isPlayer(raw.me)) return null;
  const { kind, status } = raw;
  if (typeof kind !== "string" || !Object.hasOwn(MINIGAME_LABELS, kind)) return null;
  if (status !== "invited" && status !== "playing" && status !== "over") return null;
  const cells = numbersOf(raw.cells);
  if (status !== "invited" && (cells.length !== CELL_COUNTS[kind as TMinigame] || !isPlayer(raw.turn))) return null;
  const picks = readPicks(raw.picks, raw.me);
  if (status !== "invited" && isPickGame(kind as TMinigame) && !picks) return null;
  const [mine = 0, theirs = 0] = numbersOf(raw.wins);
  return {
    id: raw.id,
    kind: kind as TMinigame,
    status,
    solo: raw.solo === true,
    me: raw.me,
    turn: isPlayer(raw.turn) ? raw.turn : 1,
    cells,
    faces: numbersOf(raw.faces),
    open: numbersOf(raw.open),
    last: isNumber(raw.last) ? raw.last : -1,
    line: numbersOf(raw.line),
    winner: isNumber(raw.winner) ? raw.winner : 0,
    wins: [mine, theirs],
    ...(picks && { picks }),
  };
};

/** 이 화면이 모르는 게임은 판이 없는 것으로 본다. 예전 서버는 판을 보내지 않아서 undefined다 */
export const readMinigame = (raw: unknown): IMinigameView | undefined => {
  if (!isRecord(raw) || !isNumber(raw.rev)) return undefined;
  const why = ENDS.find(each => each === raw.why);
  return { rev: raw.rev, game: readGame(raw.game), ...(why && { why }) };
};

/** 스트림과 요청의 답은 순서가 뒤바뀌어 올 수 있어서 번호가 큰 것만 받는다 */
export const newerMinigame = (prev: IMinigameView, next: IMinigameView | undefined) => (next && next.rev > prev.rev ? next : prev);

/** 화면에 둔 판. view는 서버가 마지막으로 알려 준 것이고, board는 판에 그릴 것이다 */
export interface ITable {
  view: IMinigameView;
  board: IMinigame | null;
}

export const EMPTY_TABLE: ITable = { view: { rev: 0, game: null }, board: null };

/**
 * 새로 온 소식을 반영한 판. 끝난 판은 한 판 더 하자고 묻고 답하는 동안에도, 거절당해도 남겨 두고 사람이 닫을 때 치운다.
 * 다시 들어왔을 때 이미 끝나 있던 판은 열지 않는다
 */
export const tableAfter = (prev: ITable, next: IMinigameView | undefined): ITable => {
  const view = newerMinigame(prev.view, next);
  if (view === prev.view) return prev;
  const { game } = view;
  if (!game || game.status === "invited") return { view, board: prev.board?.status === "over" ? prev.board : null };
  return { view, board: game.status === "over" && prev.view.game?.id !== game.id ? null : game };
};

export const isMyTurn = (game: IMinigame) => game.status === "playing" && game.turn === game.me;

/** 가져간 카드 쌍의 수 */
export const pairsOf = (game: IMinigame, player: number) => game.cells.filter(cell => cell === player).length / 2;

/** 뒤집었는데 그림이 다른 두 장. 잠깐 보여 주고 화면에서 덮는다 */
export const missedCardsOf = (game: IMinigame) => (game.open.length === 2 && game.cells[game.open[0]!] === 0 ? game.open : []);

/** 틀린 카드 두 장을 덮기 전에 보여 주는 시간(ms) */
export const MISS_MS = 1300;
/** 상대 캐릭터가 생각하는 것처럼 보이게 두기 전에 기다리는 시간(ms) */
const THINK_MS = { min: 700, max: 1400 };
/** 내가 틀린 카드가 덮이고 상대 캐릭터가 뒤집기까지 적어도 두는 사이(ms). 덮이기 전에 뒤집으면 두 장을 볼 새가 없다 */
const COVERED_MS = 200;

/** 혼자 하는 판에서 상대 캐릭터가 둘 차례면 얼마 뒤에 둘지(ms)다. askedRev는 이미 두라고 보낸 판의 번호고, roll은 0부터 1까지의 난수다 */
export const botDelayOf = ({ rev, game }: IMinigameView, askedRev: number | undefined, roll: number) => {
  if (!game?.solo || game.status !== "playing" || rev === askedRev) return undefined;
  const { picks } = game;
  // 동시에 고르는 게임에서는 내가 고르기를 기다리지 않는다.
  if (picks ? picks.isMateReady : isMyTurn(game)) return undefined;
  const isOpening = picks && picks.rounds.length > 0 && picks.mine < 0;
  const soonest = missedCardsOf(game).length > 0 ? MISS_MS + COVERED_MS : THINK_MS.min + (isOpening ? COUNT_MS + SHOW_MS : 0);
  return soonest + (THINK_MS.max - THINK_MS.min) * roll;
};

/** together는 겨루지 않는 게임이 끝난 것이다. 비긴 것과 달리 몇 개가 통했는지가 결과다 */
export type TOutcome = "win" | "lose" | "draw" | "together";
export const outcomeOf = (game: IMinigame): TOutcome | undefined => {
  if (game.status !== "over") return undefined;
  if (game.kind === "same") return "together";
  return game.winner === 0 ? "draw" : game.winner === game.me ? "win" : "lose";
};

export interface IMinigameReaction {
  who: "me" | "mate";
  act: "hop" | "cheer" | "sulk";
  /** 화면이 고른 것을 펼칠 때까지 기다리는 시간(ms) */
  afterMs?: number;
}

/** 판이 prev에서 next로 바뀌었을 때 두 캐릭터가 보일 반응 */
export const reactionsOf = (prev: IMinigame | null, next: IMinigame | null): IMinigameReaction[] => {
  if (!next || !prev || prev.id !== next.id || prev.status !== "playing") return [];
  if (next.picks) return pickReactionsOf(prev, next);
  const outcome = outcomeOf(next);
  if (outcome === "draw") return [{ who: "me", act: "hop" }, { who: "mate", act: "hop" }];
  if (outcome) return [{ who: "me", act: outcome === "win" ? "cheer" : "sulk" }, { who: "mate", act: outcome === "win" ? "sulk" : "cheer" }];
  if (next.kind !== "cards") return [];
  return ([next.me, 3 - next.me] as const).flatMap((player, index) => (pairsOf(next, player) > pairsOf(prev, player) ? [{ who: index === 0 ? ("me" as const) : ("mate" as const), act: "hop" as const }] : []));
};
