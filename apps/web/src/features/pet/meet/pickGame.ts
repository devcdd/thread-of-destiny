import type { IMinigame, IMinigameReaction, TMinigame, TPlayer } from "./minigame";

/**
 * 미니게임 가운데 차례 없이 둘이 동시에 고르고 함께 공개하는 가위바위보와 이심전심.
 * 상대가 무엇을 골랐는지는 둘 다 고른 뒤에야 서버가 보내서, 그 전에는 골랐다는 것만 안다
 */

export type TPickGame = Extract<TMinigame, "rps" | "same">;
export const isPickGame = (kind: TMinigame): kind is TPickGame => kind === "rps" || kind === "same";

/** 둘 다 골라서 공개된 한 번 */
export interface IPickRound {
  mine: number;
  theirs: number;
  /** 이번에 이긴 사람. 비겼거나 이심전심이면 0이다 */
  winner: number;
}

export interface IPicks {
  /** 이번에 내가 고른 것. 아직이면 -1이다 */
  mine: number;
  /** 상대가 이번 것을 골랐는지 */
  isMateReady: boolean;
  rounds: IPickRound[];
  /** 이심전심에서 지금까지 나온 문제의 두 보기. 마지막이 지금 고를 문제다 */
  questions: (readonly [string, string])[];
}

/** 서버 minigame_rules.go의 rpsWins, sameRounds와 같다 */
export const RPS_WINS = 3;
export const SAME_ROUNDS = 5;
/** 번호로 주고받아서 차례를 바꾸면 안 된다 */
export const HANDS = ["가위", "바위", "보"] as const;

/** 하나, 둘, 셋을 세고 펼칠 때까지의 시간(ms). index.css의 fist-shake와 beat-word를 세 번 하는 시간이다 */
export const COUNT_MS = 900;
/** 펼친 것을 보여 주고 다음으로 넘어가기까지의 시간(ms) */
export const SHOW_MS = 1400;

/** 고르는 중, 둘 다 골라서 세는 중, 펼친 것을 보여 주는 중 */
export type TPickPhase = "pick" | "count" | "show";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isPair = <T>(value: unknown, isItem: (item: unknown) => item is T): value is [T, T] => Array.isArray(value) && value.length === 2 && value.every(isItem);
const isPick = (value: unknown): value is number => Number.isInteger(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isFlag = (value: unknown): value is boolean => typeof value === "boolean";

/** 서버는 1번과 2번의 차례로 보낸다. 화면에서는 나와 상대로 나눠 쓴다 */
export const readPicks = (raw: unknown, me: TPlayer): IPicks | undefined => {
  if (!isRecord(raw) || !isPair(raw.ready, isFlag) || !isPick(raw.mine) || !Array.isArray(raw.rounds)) return undefined;
  const mate = 2 - me;
  return {
    mine: raw.mine,
    isMateReady: raw.ready[mate] === true,
    rounds: raw.rounds.flatMap(round => (isRecord(round) && isPair(round.picks, isPick) && isPick(round.winner) ? [{ mine: round.picks[me - 1]!, theirs: round.picks[mate]!, winner: round.winner }] : [])),
    questions: Array.isArray(raw.questions) ? raw.questions.filter(question => isPair(question, isText)) : [],
  };
};

export const isMatched = ({ mine, theirs }: IPickRound) => mine === theirs;
/** 이심전심에서 통한 수. 다른 게임에서는 0이다 */
export const matchesOf = ({ kind, picks }: IMinigame) => (kind === "same" ? (picks?.rounds.filter(isMatched).length ?? 0) : 0);
/** 가위바위보에서 player가 이긴 수 */
export const roundWinsOf = ({ picks }: IMinigame, player: number) => picks?.rounds.filter(({ winner }) => winner === player).length ?? 0;

/** 판이 prev에서 next로 바뀌면서 공개된 것. 없으면 undefined다 */
export const freshRoundOf = (prev: IMinigame | null, next: IMinigame | null) =>
  prev?.picks && next?.picks && prev.id === next.id && next.picks.rounds.length > prev.picks.rounds.length ? next.picks.rounds.at(-1) : undefined;

/** 마지막 것이 공개된 소식을 받고 결과를 알리기까지의 시간(ms). 이심전심은 마지막 문제가 통했는지 먼저 보여 준다 */
export const endDelayOf = (kind: TMinigame) => (kind === "rps" ? COUNT_MS : kind === "same" ? COUNT_MS + SHOW_MS : 0);

/** 화면에 그릴 판. 세는 동안에는 공개된 것과 그것으로 바뀐 승패를, 이심전심의 마지막 문제를 보여 주는 동안에는 끝난 것을 아직 모르는 것처럼 되돌린다 */
export const shownGameOf = (game: IMinigame, phase: TPickPhase): IMinigame => {
  const { picks, winner, me } = game;
  const last = picks?.rounds.at(-1);
  if (phase === "pick" || !last) return game;
  if (phase === "show") return game.kind === "same" ? { ...game, status: "playing" } : game;
  const [mine, theirs] = game.wins;
  return {
    ...game,
    status: "playing",
    winner: 0,
    wins: winner === 0 ? game.wins : winner === me ? [mine - 1, theirs] : [mine, theirs - 1],
    picks: { mine: last.mine, isMateReady: true, rounds: picks!.rounds.slice(0, -1), questions: picks!.questions.slice(0, picks!.rounds.length) },
  };
};

/** 이심전심이 끝났을 때의 말. word는 판 위에 크게 뜨고 line은 고른 것을 모은 목록 위에 남는다. 적게 통했어도 서운하지 않게 쓴다 */
export const sameEndingOf = (matches: number): { word: string; line: string } => {
  if (matches >= SAME_ROUNDS) return { word: "천생연분!", line: "눈빛만 봐도 아는 사이예요" };
  if (matches === SAME_ROUNDS - 1) return { word: "척하면 척!", line: "하나만 빼고 다 같아요" };
  if (matches >= 2) return { word: "반은 통했어요", line: "닮은 점도 있고 다른 점도 있어요" };
  return { word: "알아 가는 중", line: "서로 몰랐던 점을 알게 됐어요" };
};

/** 고른 것이 공개됐을 때 두 캐릭터가 보일 반응. 이심전심에는 진 사람이 없어서 아무도 삐지지 않는다 */
export const pickReactionsOf = (prev: IMinigame, next: IMinigame): IMinigameReaction[] => {
  const round = freshRoundOf(prev, next);
  if (!round) return [];
  const isOver = next.status === "over";
  const both = (act: IMinigameReaction["act"], afterMs: number): IMinigameReaction[] => [{ who: "me", act, afterMs }, { who: "mate", act, afterMs }];
  if (next.kind === "same") return [...(isMatched(round) ? both("hop", COUNT_MS) : []), ...(isOver ? both(matchesOf(next) >= SAME_ROUNDS - 1 ? "cheer" : "hop", endDelayOf("same")) : [])];
  if (round.winner === 0) return [];
  const isMine = round.winner === next.me;
  if (!isOver) return [{ who: isMine ? "me" : "mate", act: "hop", afterMs: COUNT_MS }];
  return [{ who: "me", act: isMine ? "cheer" : "sulk", afterMs: COUNT_MS }, { who: "mate", act: isMine ? "sulk" : "cheer", afterMs: COUNT_MS }];
};
