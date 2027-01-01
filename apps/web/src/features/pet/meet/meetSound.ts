import { ACT_BEAT, FIVE_AT, HUG_AT, KISS_AT, PAT_FROM } from "@/features/pet/actor";
import { petSound } from "@/features/pet/sound/player";
import type { TSound } from "@/features/pet/sound/recipes";
import type { TDuo } from "./meetStage";
import { missedCardsOf, outcomeOf, pairsOf, type IMinigame } from "./minigame";
import { COUNT_MS, endDelayOf, freshRoundOf, isMatched, matchesOf, SAME_ROUNDS } from "./pickGame";
import type { IToy, TToyKind } from "./venues";

/**
 * 만나기에서 어떤 일에 어떤 소리를 낼지 정한다. 소리를 만드는 법은 sound/recipes.ts에, 내도 되는지는 sound/player.ts에 있다.
 * 걸음과 공 몰기처럼 걷는 내내 되풀이되는 일에는 내지 않는다
 */

export type TMeetCue =
  | TDuo
  | "travel"
  | "seat"
  | "open"
  | "soak"
  | "hold"
  | "letGo"
  | "say"
  | "arrive"
  | "leave"
  | "call"
  | "invite"
  | "water"
  | "harvest"
  | "start"
  | "stone"
  | "disc"
  | "flip"
  | "match"
  | "miss"
  | "ready"
  | "beat"
  | "win"
  | "lose"
  | "draw"
  | "together";

type TActorSide = "me" | "mate";

interface ICue {
  sound: TSound;
  /** 상대가 했을 때의 음량. 내가 했을 때를 1로 본다. 없으면 상대가 한 것에는 내지 않는다 */
  mate?: number;
  /** 동작이나 그림이 닿는 때에 맞춰 늦추는 시간(초) */
  delay?: number;
  gapMs?: number;
}

/** 상대가 놀 것을 쓰는 소리의 음량 */
const MATE_ACT = 0.5;
/** 버튼이나 놀 것을 연타해도 같은 소리는 이 간격으로만 낸다(ms) */
const GAP_MS = 250;

export const MEET_CUES: Record<TMeetCue, ICue> = {
  travel: { sound: "depart" },
  seat: { sound: "tap" },
  open: { sound: "tap" },
  soak: { sound: "splash" },
  // delay는 몸이나 손이 닿는 때다. 둘이 하는 동작은 ACT_BEAT만큼 서 있다가 시작한다.
  embrace: { sound: "cuddle", mate: 0.6, delay: ACT_BEAT + HUG_AT },
  kiss: { sound: "smooch", mate: 0.6, delay: ACT_BEAT + KISS_AT },
  stroke: { sound: "cuddle", mate: 0.6, delay: ACT_BEAT + PAT_FROM },
  five: { sound: "clap", mate: 0.6, delay: ACT_BEAT + FIVE_AT },
  hold: { sound: "cuddle", mate: 0.6 },
  letGo: { sound: "tap" },
  say: { sound: "speak", mate: 0.7 },
  arrive: { sound: "arrive", mate: 0.7 },
  leave: { sound: "leave", mate: 0.5 },
  call: { sound: "call" },
  // 답해야 하는 일이라 상대가 한 것 가운데 가장 크다.
  invite: { sound: "invite", mate: 0.85 },
  water: { sound: "splash", mate: 0.5 },
  harvest: { sound: "gift", mate: 0.6 },
  start: { sound: "outing" },
  stone: { sound: "clack", mate: 0.7 },
  // 판 위에서 떨어진 돌이 바닥에 닿는 때(index.css의 disc-drop)다.
  disc: { sound: "clack", mate: 0.7, delay: 0.3 },
  // 카드 두 장은 이어서 뒤집을 수 있다.
  flip: { sound: "flip", mate: 0.6, gapMs: 60 },
  match: { sound: "match", mate: 0.5, delay: 0.25 },
  miss: { sound: "miss", delay: 0.3 },
  // 내가 고른 것은 버튼이 소리를 내서 상대가 골랐을 때만 쓴다.
  ready: { sound: "tap", mate: 0.6 },
  beat: { sound: "clack" },
  // 결과 글자(Splash.tsx의 ResultSplash)가 튀어나오는 때다.
  win: { sound: "win", delay: 0.62 },
  lose: { sound: "lose", delay: 0.62 },
  draw: { sound: "save", delay: 0.62 },
  together: { sound: "save", delay: 0.62 },
};

export const playMeetSound = (cue: TMeetCue, by: TActorSide = "me") => {
  const { sound, mate, delay, gapMs = GAP_MS } = MEET_CUES[cue];
  const loudness = by === "me" ? 1 : mate;
  if (loudness) petSound.play(sound, 0, { loudness, delay, gapMs });
};

/** 놀 것의 종류마다 나는 소리. 줍고 따는 것은 곧 줍도감의 소리가 이어져서 작은 기본 소리로 둔다 */
const KIND_SOUNDS: Partial<Record<TToyKind, TSound>> = { ball: "bounce", pet: "critter", eat: "eat", look: "twinkle", build: "rustle" };

/** 종류만 봐서는 소리를 알 수 없는 놀 것. id가 같으면 어느 장소에서나 같은 물건이다 */
export const TOY_SOUNDS: Readonly<Record<string, TSound>> = {
  fountain: "splash",
  pond: "splash",
  fish: "splash",
  skip: "splash",
  bucket: "splash",
  bubbles: "splash",
  fire: "spark",
  lantern: "spark",
  light: "spark",
  photo: "twinkle",
  wish: "twinkle",
  lock: "twinkle",
  tree: "rustle",
  petals: "rustle",
  windmill: "rustle",
  kite: "rustle",
  angel: "rustle",
  mushroom: "bounce",
  cairn: "clack",
  striker: "thud",
  guitar: "strum",
  bell: "bell",
};

export const toySoundOf = ({ id, kind }: Pick<IToy, "id" | "kind">): TSound => TOY_SOUNDS[id] ?? KIND_SOUNDS[kind] ?? "pop";

/** 내가 놀 것을 썼을 때 낸다. 불을 끄거나 쌓은 것을 무너뜨린 것처럼 되돌렸으면 누르는 소리만 낸다 */
export const playToySound = (toy: Pick<IToy, "id" | "kind">, isUndo: boolean, by: TActorSide = "me") => petSound.play(isUndo ? "tap" : toySoundOf(toy), 0, { gapMs: GAP_MS, loudness: by === "me" ? 1 : MATE_ACT });

/** 안무가 손짓에 맞춰 내는 소리. 달걀을 두 번 두드리는 것처럼 잇달아 나는 것은 그대로 둔다 */
export const playRoutineSound = (sound: TSound, { loudness = 1, step = 0 }: { loudness?: number; step?: number } = {}, by: TActorSide = "me") =>
  petSound.play(sound, step, { gapMs: 60, loudness: loudness * (by === "me" ? 1 : MATE_ACT) });

/** afterMs는 화면이 고른 것을 펼치는 때에 맞춰 미루는 시간(ms)이다 */
type TMinigameCue = readonly [cue: TMeetCue, by: TActorSide, afterMs?: number];

/** 동시에 고르는 게임. 하나, 둘, 셋을 세고 펼친다 */
const pickCuesOf = (prev: IMinigame, next: IMinigame): TMinigameCue[] => {
  const round = freshRoundOf(prev, next);
  if (!round) return next.picks?.isMateReady && !prev.picks?.isMateReady ? [["ready", "mate"]] : [];
  const beats = [0, 1, 2].map(each => ["beat", "me", (each * COUNT_MS) / 3] as const);
  const outcome = outcomeOf(next);
  const isGood = next.kind === "same" ? isMatched(round) : round.winner === next.me;
  const isBad = next.kind === "rps" && round.winner !== 0 && !isGood;
  // 가위바위보의 마지막 것은 곧 결과의 소리가 이어진다.
  const found = next.kind === "rps" && outcome ? [] : isGood ? [["match", "me", COUNT_MS] as const] : isBad ? [["miss", "me", COUNT_MS] as const] : [];
  const end = outcome ? [[matchesOf(next) === SAME_ROUNDS ? "win" : outcome, "me", endDelayOf(next.kind)] as const] : [];
  return [...beats, ["flip", "me", COUNT_MS], ...found, ...end];
};

/** 미니게임의 판이 prev에서 next로 바뀌었을 때 낼 소리 */
export const minigameCuesOf = (prev: IMinigame | null, next: IMinigame | null): TMinigameCue[] => {
  if (!next) return [];
  if (next.status === "invited") return next.me === 2 && prev?.id !== next.id ? [["invite", "mate"]] : [];
  if (prev?.status !== "playing" || prev.id !== next.id) return next.status === "playing" ? [["start", "me"]] : [];
  if (next.picks) return pickCuesOf(prev, next);
  const by = prev.turn === next.me ? "me" : "mate";
  const outcome = outcomeOf(next);
  const end = outcome ? [[outcome, "me"] as const] : [];
  if (next.kind !== "cards") return next.last === prev.last ? end : [[next.kind === "four" ? "disc" : "stone", by], ...end];
  // 상대가 내 마지막 카드를 이어서 뒤집으면 last가 그대로라서, 뒤집힌 카드들이 바뀌었는지로 본다.
  if (next.open.join() === prev.open.join()) return end;
  const isMatched = pairsOf(next, prev.turn) > pairsOf(prev, prev.turn);
  // 마지막 짝은 곧 결과의 소리가 이어진다.
  const found = outcome ? [] : isMatched ? [["match", by] as const] : missedCardsOf(next).length > 0 ? [["miss", by] as const] : [];
  return [["flip", by], ...found, ...end];
};
