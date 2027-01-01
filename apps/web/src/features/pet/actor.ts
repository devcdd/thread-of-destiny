import { CHEEK, CROWN, GROUND, HANDS, HEAD_CENTER, KNEEL_DROP, M, MOUTH_Y, SEAT_DROP, SHOULDER } from "./body.js";
import { createPerformance, FOOT, type IRoutine, type IScenery, type TPerformance } from "./routine";
import { createGait, type IFoot } from "./gait";
import { CLAP_GAP, onlookAt, type TOnlook } from "./onlook";
import { forearmOf } from "./armPose";
import { ARM_REACH, armTo, bendTo, CENTER, GROUND_Y, handTo, palmOf, restPose, toRest, toStage, trailOf, type IArmTrail, type IPlace, type IPose, type IPull, type TArmLayer } from "./rig";
import { careRoutineOf, type ICareBody, type TCareRoutine } from "./careRoutines";
import type { IPoint } from "./ink";
import { clamp, ease, easeBack, easeIn, easeOut, pulse, springTo, track, type ISpring, type TEase } from "./timing";
import { faceOfAct } from "./actFaces";
import { createExpression, type TFace } from "./expression";
import { armHang, footShift } from "./turn";
import type { ISeatPose } from "./seatPose";

export { springTo, type ISpring };
export { strideSeconds } from "./gait";

/**
 * 방 안의 캐릭터 한 명이 움직이는 규칙. 혼자 서성이고, 손에 잡히면 늘어나다 들리고, 놓으면 떨어진다.
 * 그림은 모르고 자세(IPose)와 자리(IPlace)만 계산해서 canvas 없이 시험할 수 있다. 길이는 방 그림(360 x 330) 단위다.
 */

const GRAVITY = 2300;
/** 이만큼 잡아당기기 전에는 발이 바닥에 붙은 채 몸만 늘어난다. 캐릭터 그림판 단위다. 볼을 옆으로 당기며 놀 수 있게 옆으로는 더 당겨야 들린다 */
const LIFT_AT = { up: 34, aside: 50 };
const MAX_THROW = 1500;
/** 손가락에 끌려 나오는 살의 가장 긴 폭과, 같이 끌려가는 둘레의 크기. 얼굴 너비의 반보다 많이 늘이면 머리가 통째로 끌려 나온다 */
const MAX_PULL = 20;
const PULL_REACH = 12;
/** 몸이 바닥에 닿는지 볼 때 쓰는 왼쪽 둘레 점. 오른쪽은 뒤집어 쓴다 */
const HULL: readonly IPoint[] = (
  [
    [100 - M.ax - 5, GROUND - 1],
    [HANDS.down[0], HANDS.down[1] + M.hl / 2],
    [100 - M.sw, M.ys],
    [100 - M.a, HEAD_CENTER[1]],
    [100, CROWN],
  ] as const
).flatMap(([x, y]) => [
  { x, y },
  { x: 200 - x, y },
]);
/** 몸 가운데에서 팔까지의 폭 */
export const BODY_HALF = 28;

const spring = (p = 0): ISpring => ({ p, v: 0 });

const wrap = (angle: number) => {
  const turn = (angle + Math.PI) % (Math.PI * 2);
  return (turn < 0 ? turn + Math.PI * 2 : turn) - Math.PI;
};

export type TMark = "heart" | "note" | "sparkle" | "star" | "flower" | "sleep" | "crumb" | "dust" | "sweat" | "bubble" | "question" | "surprise" | "leaf" | "pop";

export interface IWorld {
  /** 캐릭터가 설 수 있는 바닥 범위. back이 벽 쪽, front가 화면 쪽이다 */
  left: number;
  right: number;
  back: number;
  front: number;
  top: number;
  /** 들고 있는 동안 몸이 내려갈 수 있는 끝. 없으면 막지 않는다 */
  floor?: number;
  /** 멀리 설수록 작아지는 배율 */
  scaleAt: (ground: number) => number;
  emit: (mark: TMark, x: number, y: number, options?: { vx?: number; vy?: number; color?: string; size?: number }) => void;
  say: (line: string) => void;
  haptic: (kind: "light" | "medium" | "heavy" | "soft" | "rigid" | "selection") => void;
  /** 둘이 하는 동작에서 몸이나 손이 닿을 때 낸다. 청한 쪽만 부르고, 없으면 조용하다 */
  sound?: IScenery["sound"];
  /** 혼자 있을 때 할 일을 골라 준다. 없으면 거닐거나 둘러보기만 한다 */
  life?: ILife;
  /** 음악이 나오면 춤춘다 */
  hasMusic: boolean;
  /** 멀어지며 걸을 때 등을 보이는지. 그리는 쪽이 actor.isBack을 보고 rearOf의 차림으로 바꿔 그려야 한다 */
  showsBack?: boolean;
  random: () => number;
  /** 연못이나 가구처럼 설 수 없는 곳이 있는 바닥에서, 가려는 자리와 가장 가까운 설 수 있는 자리를 돌려준다. 없으면 바닥 범위만 지킨다 */
  fit?: (x: number, ground: number) => { x: number; ground: number };
  /** 걸어 들어가는 물이 있는 바닥에서 그 자리의 물 깊이(화면 좌표). 그만큼 발이 가라앉고 걸음이 느려진다 */
  depthAt?: (x: number, ground: number) => number;
}

/** 곁에서 노는 사람에게 하는 반응. at은 바라볼 화면의 한 점이다 */
export interface IOnlook {
  kind: TOnlook;
  at: IPoint;
  /** 손뼉이 마주칠 때마다 부른다 */
  onClap: () => void;
}

/** 혼자서 하는 일 하나. 걸어가서 routine이나 act를 하고, 둘 다 없으면 걷기만 한다 */
export interface IErrand {
  to?: { x: number; ground: number };
  /** 가구를 돌아서 가느라 거쳐 가는 자리 */
  via?: readonly { x: number; ground: number }[];
  /** 가구나 바닥에 앉아서 하면 앉는 높이 */
  seat?: number;
  side: -1 | 1;
  act?: TAct;
  routine?: IRoutine;
  scenery?: IScenery;
  /** act를 하는 시간(초). routine은 적힌 길이대로 한다 */
  seconds?: number;
  /** 마치고 나서 다음 일을 고르기까지 가만히 있는 시간(초) */
  rest: number;
  /** 다 가서 할 일을 시작할 때 가구도 같이 움직이게 부른다 */
  onArrive?: () => void;
}

export interface ILife {
  next: (me: { x: number; ground: number; stature: number; mind: IMindset }, world: IWorld) => IErrand;
}

export type TAct =
  | "wave"
  | "hop"
  | "dance"
  | "yawn"
  | "look"
  | "sit"
  | "hungry"
  | "sulk"
  | "admire"
  | "show"
  | "land"
  | "eat"
  | "pat"
  | "hug"
  | "love"
  | "listen"
  | "stroll"
  | "sleep"
  | "cheer"
  | "embrace"
  | "kiss"
  | "blush"
  | "five"
  | "stroke"
  | "reach"
  | "caress"
  | "petted"
  // 돌보기가 끝난 뒤의 여운이다. 배를 두드리고, 맛있어서 볼을 감싸고, 쑥스러워서 볼을 감싼다.
  | "full"
  | "savor"
  | "shy"
  | "bask"
  /** 놀 것마다 따로 적은 안무(routine.ts)를 한다 */
  | "perform";

/** 돌보기는 화면(PetPage)이 정한 시간만큼 하고, 나머지는 여기 적은 시간(초)만큼 한다 */
const ACT_SECONDS: Record<TAct, number> = {
  wave: 2.1,
  hop: 1,
  dance: 3.2,
  yawn: 3,
  look: 2.4,
  sit: 6.5,
  hungry: 2.4,
  sulk: 2.9,
  admire: 2.6,
  show: 2.8,
  land: 0.55,
  eat: 2.2,
  pat: 2,
  hug: 2.2,
  love: 2.4,
  listen: 3,
  stroll: 3.8,
  sleep: 4.2,
  cheer: 1.7,
  embrace: 3.2,
  kiss: 2.5,
  blush: 2.5,
  five: 1.9,
  stroke: 2,
  reach: 1.2,
  caress: 2.7,
  petted: 2.7,
  full: 1.7,
  savor: 1.5,
  shy: 1.6,
  bask: 2,
  perform: 2,
};

export interface IMindset {
  fullness: number;
  energy: number;
  happiness: number;
  /** 꾸미는 동안처럼 돌아다니지 않고 앞을 보고 서 있게 한다 */
  staysPut: boolean;
  /** 엎어져 있어서 스스로 움직이지 않는다 */
  isDown: boolean;
}

/** 오른손으로 우산을 받쳐 든 손이 몸 가운데에서 떨어진 거리와 높이(캐릭터 좌표). across는 왼쪽으로 돌아서 그 팔이 몸 앞을 지날 때의 거리다 */
const GRIP = { out: 44, across: -18, y: 76 };
/** side 쪽 손으로 우산을 받쳐 들 때 손이 가는 자리. 우산을 등 뒤로 들지 않게, 반대쪽으로 돌아서면 손을 몸 앞으로 가져온다 */
export const gripAt = (side: -1 | 1, turn: number): IPoint => ({ x: 100 + side * (GRIP.out + (GRIP.across - GRIP.out) * ease(clamp(-side * turn, 0, 1))), y: GRIP.y });

/** 우산을 받친 손이 자리를 옮기는 빠르기와, 그 팔의 팔꿈치가 몸에서 벌어진 각(rad) */
const SHELTER_HZ = 7;
const SHELTER_ELBOW = 0.1;

/** 손에 든 것. each는 두 손에 하나씩, both는 두 손으로 든 큰 물건 하나다 */
export type THolding = "none" | "left" | "right" | "each" | "both";

/** 둘이 하는 동작에서 상대와 내가 맡은 쪽 */
export interface IDuet {
  /** 상대가 선 자리 */
  x: number;
  ground: number;
  /** 상대가 지금 그려지는 자리. 손을 상대 몸에 맞춰 뻗을 때 본다 */
  place?: IPlace;
  /** 먼저 청한 쪽. 다가가서 안거나 뽀뽀하거나 쓰다듬는다 */
  isLead: boolean;
  /** 같은 동작을 다르게 하는 몇 번째 변주인지 */
  variant: number;
}

/** out은 선 자리에서 옆으로 옮겨 간 거리, up은 들린 높이, roll은 rig의 rollL과 같은 각이다 */
interface ISole {
  out: number;
  up: number;
  roll: number;
}

export interface ICareOptions extends Pick<ICareBody, "food" | "isSnack" | "edge" | "isStill"> {
  side?: -1 | 1;
  sound?: IScenery["sound"];
}

interface IAct {
  name: TAct;
  t: number;
  seconds: number;
  side: -1 | 1;
  duet?: IDuet;
  aim?: IPoint;
  /** 혼자 하는 동작을 다르게 하는 몇 번째 변주인지 */
  variant: number;
  show?: TPerformance;
  /** 둘이 하는 동작에서 다가서거나 물러서서 맞추는 거리. 그림판 단위다 */
  tread?: number;
}

/** 청한 쪽의 동작마다 있는 변주의 수 */
export const DUET_VARIANTS = { embrace: 3, kiss: 3, caress: 3, five: 3 } as const;

/** 만세의 변주마다 뛰는 때(초)와 높이, 떠 있는 시간(초). 두 번 크게, 한 번 높이 주먹을 들고, 잘게 깡충거리다 크게 뛴다 */
const CHEER_LEAPS = [
  [{ at: 0.2, height: 25, seconds: 0.44 }, { at: 0.86, height: 15, seconds: 0.36 }],
  [{ at: 0.24, height: 29, seconds: 0.48 }],
  [{ at: 0.16, height: 8, seconds: 0.24 }, { at: 0.46, height: 10, seconds: 0.26 }, { at: 0.88, height: 22, seconds: 0.42 }],
] as const;
/** 만세의 변주의 수. 상대 화면과 같은 것을 하도록 만나기가 골라서 보낸다 */
export const CHEER_VARIANTS = CHEER_LEAPS.length;

/** 둘이 하는 동작을 시작할 때 떨어져 서는 거리. 동작하는 동안에만 아래의 거리까지 다가선다. 캐릭터 그림판 단위라서 배율을 곱해 쓴다 */
export const DUO_GAP = { embrace: 66, kiss: 74, stroke: 96, five: 120 } as const;
/** 상대가 선 자리를 받지 못했을 때 떨어져 있다고 보는 거리. 아래 거리와 함께 캐릭터 그림판 단위다 */
const DUET_APART = 80;
// 동작마다 두 사람의 가운데가 이만큼 떨어지게 다가선다. 머리와 어깨의 너비가 40쯤이라서 이보다 가까우면 겹친다.
const HUG_APART = 33;
/** 볼, 이마, 입술의 차례다. 뽀뽀하는 쪽이 얼굴을 내밀어서 머리는 이보다 더 가까워진다 */
const KISS_APART = [47, 42, 55] as const;
/** 입술이 닿는 상대 얼굴의 자리. x는 상대의 가운데에서 내 쪽으로 잰 거리다 */
const KISS_SPOT: readonly IPoint[] = [{ x: M.a * 0.85, y: CHEEK[1] }, { x: 9, y: 28 }, { x: 13, y: MOUTH_Y }];
const PET_APART = 78;
const CHEEK_APART = 72;
const FIVE_APART = 94;
/** 안거나 입술이 닿는 때(초) */
export const HUG_AT = 0.52;
/** 안은 팔을 푸는 때(초) */
export const HUG_END = 2.5;
export const KISS_AT = 0.5;
const HUG_LIFT = 20;
/** 들어 올린 상대를 내려놓는 때(초) */
export const HUG_DOWN = 2.26;
/** 뛰어든 쪽에 밀려 휘청이는 폭 */
const HUG_REEL = 7;
/** 손을 잡고 걸을 때 둘이 떨어져 서는 거리. 팔을 내린 채로 두 손이 이 거리의 가운데에서 만난다 */
export const LINK_GAP = 68;
/**
 * apart만큼 떨어진 상대와 맞잡으려고 내린 팔을 벌리는 각도와 팔의 길이. 두 손이 가운데에서 만난다.
 * taller는 상대의 키를 내 키로 나눈 값이다. 키가 다르면 손 높이도 달라서, 큰 쪽은 팔을 조금 늘이고 작은 쪽은 줄여 그 중간에서 잡는다
 */
const linkArmOf = (apart: number, taller: number, isRight: boolean, turn: number) => {
  const long = Math.hypot(SHOULDER[0] - HANDS.down[0], HANDS.down[1] - SHOULDER[1]);
  const middle = clamp(apart / 2 - (100 - SHOULDER[0]), 0, 40);
  const hung = Math.sqrt(long * long - middle * middle);
  const reached = hung + ((GROUND - SHOULDER[1] - hung) * (1 - taller)) / 2;
  const out = 100 - SHOULDER[0] + middle;
  return armTo(isRight, 100 + (isRight ? out : -out), SHOULDER[1] + reached, 0, ARM_REACH, 0, turn);
};
/** 손을 잡고 나란히 섰을 때 앞에 그릴 쪽의 front. 둘이 하는 동작의 1보다 작아서 그 순서를 바꾸지 않는다 */
const LINK_FRONT = 0.2;
/** 손을 잡고 걸을 때 몸을 숙이는 정도와, 기운 몸의 각도를 팔의 각도로 되돌리는 비율 */
const LINK_LEAN = 0.5;
const LINK_LEVEL = 1.5;
/** 얼굴 높이를 맞추려고 작은 쪽이 발돋움하는 한도와, 큰 쪽이 무릎을 굽히고 모자라면 고개까지 내리는 한도 */
const TIPTOE = 9;
const CROUCH = 26;
const STOOP = 18;
/** 무릎과 허리로 이만큼까지 모자란 것은 그대로 두고, 더 모자라면 무릎을 꿇는다 */
const KNEEL_SLACK = 7;
/** 손을 뻗어 닿는 동작은 높이가 이만큼 어긋나도 팔로 메운다 */
const REACH_SLACK = 24;
/** 키가 다른 둘이 안을 때, 상대의 허리 높이로 팔을 옮기는 정도. 다 옮기면 작은 쪽이 만세를 한다 */
const HUG_LEVEL = 0.5;
/** 키의 비율이 이보다 벌어지면(로그로 잰다) 볼이 맞닿지 않고 작은 쪽의 머리가 큰 쪽의 어깨 아래에 온다 */
const CHEST_APART = 0.25;
/** 키의 비율이 이보다 덜 다르면 같은 키로 본다 */
const SAME_HEIGHT = 0.02;
/** 처음 서 있던 거리보다 이만큼 멀어지면 상대가 가 버린 것으로 본다 */
const LEFT_BEYOND = 12;
/** 쓰다듬는 손이 얹히는 자리. 상대 그림판에서 가운데에서 내 쪽으로 잰 거리와 높이다. 상대가 내 쪽으로 기댄 만큼 정수리도 내 쪽에 와 있다 */
const PET_HAND: IPoint = { x: 6, y: 14 };
/** 쓰다듬기를 받는 쪽이 고개를 움츠리는 깊이 */
const PET_DUCK = 2;
/** 쓰다듬을 때 숙이는 허리 */
const PET_BOW = 4;
/** 쓰다듬는 쪽이 팔을 편히 뻗어 닿는 높이 */
const PET_REACH_TOP = 14;
/** 토닥이는 손이 처음 닿는 때와 그 뒤의 간격(초) */
export const PAT_FROM = 0.5;
const PAT_TO = 2.08;
const PAT_EVERY = 0.34;
/** 머리를 쓰는 빠르기(초당 각) */
const RUB_PACE = 7.4;
/** 볼을 잡는 때와 놓는 때(초) */
export const PINCH_AT = 0.42;
export const PINCH_OFF = 2.12;
/** 놀 것에 뻗는 손이 몸의 가운데에서 떨어지는 가장 짧은 거리 */
const AIM_OUT = M.sw + 24;
/** 볼을 잡는 손이 놓이는 자리. 상대의 가운데에서 내 쪽으로 잰 거리다 */
const CHEEK_GRIP = M.a * 0.9;
/** 눌리거나 늘어나는 볼이 둘레를 끌고 가는 크기 */
const CHEEK_SOFT = 12;
/** 볼을 잡아 늘이는 동안 볼이 청한 쪽으로 끌려 나오는 폭. 잡은 손과 늘어나는 볼이 같은 값을 쓴다 */
const cheekPull = (t: number) => (1.6 + 2.2 * (1 - Math.cos((t - 0.5) * 7.5))) * ease((t - 0.42) / 0.2) * (1 - ease((t - 2.12) / 0.12));
/** 하이파이브에서 손바닥이 만나는 높이. 위는 이마 옆이고 아래는 허리 아래다 */
const FIVE_HIGH = 14;
const FIVE_LOW = 112;
/** 작은 쪽이 팔을 다 뻗어 손바닥이 닿는, 발바닥에서 잰 높이 */
const FIVE_TOP = GROUND + 8;
/** 다가서고 팔을 휘둘러 손바닥이 닿는 때(초). 아래에서 먼저 치는 변주는 따로 정한다 */
export const FIVE_AT = 0.46;
const FIVE_JUMP = 22;
const FIVE_AIR = 0.42;
/** 맞은 손바닥이 붙어 있는 시간(초) */
const FIVE_STICK = 0.07;
/** 걷다가 시작하는 동작과 둘이 하는 동작은 이만큼(초) 서서 숨을 고른 뒤에 시작한다. 바로 시작하면 걸음이 멎기도 전에 팔부터 나간다 */
export const ACT_BEAT = 0.14;
/** 폴짝의 variant. 상대가 팔이 닿을 만큼 곁에 있어서 그쪽 팔을 접는다 */
export const HOP_BESIDE = 1;
/** 혼자 하던 일을 그만둔 뒤에 더 앉아 있거나, 선 채로 쉬는 시간(초) */
const QUIT_SIT = 4;
const QUIT_REST = 2.6;
/** 앉거나 일어나는 충격이 가라앉는 시간(초) */
const CALM_AFTER = 0.8;
/** 가만히 서 있을 때 가끔 하는 작은 몸짓과 그 길이(초). 동작(act)과 달리 표정과 선 자리를 바꾸지 않고, 걷거나 동작을 시작하면 바로 그만둔다 */
export const FIDGET_SECONDS = { shift: 3.4, glance: 1.8, heels: 1.5, tilt: 2, swing: 2, breath: 1.9 } as const;
type TFidget = keyof typeof FIDGET_SECONDS;
const FIDGETS = Object.keys(FIDGET_SECONDS) as TFidget[];
/** 손을 잡았거나 우산을 받치고 있으면 손이 어긋나지 않게 고개만 움직인다 */
const HEAD_FIDGETS: readonly TFidget[] = ["glance", "tilt"];
/** 서고 나서 첫 몸짓까지 기다리는 시간(초) */
export const FIDGET_AFTER = 2;
/** 앉아서 두 손을 얹는 무릎 */
const lapOf = (isRight: boolean): IPoint => ({ x: 100 + (isRight ? 1 : -1) * M.hipX * 1.4, y: M.yc });
/** 무릎에 손을 얹을 때 팔꿈치가 양옆으로 솟지 않게 몸에 붙인다 */
const LAP_WAY: IHandWay = { elbow: 0.16 };
/** 러그와 돗자리처럼 바닥인 자리의 lift는 0보다 조금 낮다. 이보다 깊으면 몸을 담근 물속이다 */
const FLOOR_LIFT = -12;
/** 내린 손의 자리 */
const hangOf = (isRight: boolean): IPoint => ({ x: isRight ? 200 - HANDS.down[0] : HANDS.down[0], y: HANDS.down[1] });
/** [때(초), 손이 있을 자리]를 차례로 지나는 길. 사이는 천천히 떠나서 천천히 멎는다 */
const alongHand = (t: number, keys: readonly (readonly [at: number, point: IPoint, easing?: TEase])[]): IPoint => ({
  x: track(t, keys.map(([when, { x }, easing]) => [when, x, easing] as const)),
  y: track(t, keys.map(([when, { y }, easing]) => [when, y, easing] as const)),
});
/** 몸을 돌려 들여다볼 때 등 쪽으로 뺀 팔꿈치의 각(rad) */
const ADMIRE_ELBOW = 0.7;
/** 볼을 받치러 가는 손의 빠르기 */
const CUP_HZ = 8;
/** 두 손으로 볼을 받칠 때 손이 가는 길. 가슴 앞으로 모았다가 올리고, 내릴 때도 그 길로 돌아와서 팔이 옆으로 벌어지지 않는다 */
const cupHand = (isRight: boolean, k: number): IPoint => {
  const out = isRight ? 1 : -1;
  const hang = hangOf(isRight);
  return alongHand(k, [[0, hang], [0.45, { x: 100 + out * 17, y: 84 }], [1, { x: 100 + out * 14, y: 56 }]]);
};
/** 이보다 높은 자리에는 뛰어 올라가 앉는다 */
const SEAT_HIGH = 40;
/** 바로 앞의 자리에 내려앉고 일어나는 시간(초) */
const SIT_DOWN = 0.78;
const RISE_UP = 0.8;
/** 얼굴이나 가슴 앞에 그리던 팔을 원래 차례로 돌려놓는 팔꿈치의 굽힘(rad) */
const LAYER_FOLD = 0.5;
/** 말할 때 하는 손짓과 콕 눌렸을 때 움찔하는 길이(초) */
const TALK_SECONDS = 1.7;
const POKE_SECONDS = 1;
/** 이만큼(초) 서 있다가 걸을 때만 웅크렸다 떼고, 이만큼 걷다 설 때만 주저앉는다. 상대 화면의 캐릭터는 받은 자리를 따라 짧게 끊어 걸어서, 그때마다 움찔거리지 않게 한다 */
const CROUCH_AFTER = 0.3;
const SETTLE_AFTER = 0.45;
/** 물에 이만큼(캐릭터 좌표) 잠기면 걸음이 WADE_DRAG만큼 느려진다 */
const WADE_DEEP = 36;
const WADE_DRAG = 0.34;
/** 물에 가라앉거나 떠오르는 빠르기. 뛰어올랐다 내려올 때 lift가 바뀌는 만큼 부드럽게 따라간다 */
const SINK_RATE = 14;

interface IGrab {
  /** 잡힌 자리. 캐릭터 그림판 좌표다 */
  at: IPoint;
  pointer: IPoint;
  start: IPoint;
  samples: { x: number; y: number; t: number }[];
  heldFor: number;
  /** 쓰다듬듯 좌우로 문지른 횟수를 센다 */
  rubs: number;
  rubFrom: number;
  rubSide: number;
}

interface IJump {
  fromX: number;
  fromGround: number;
  fromLift: number;
  x: number;
  ground: number;
  lift: number;
  height: number;
  t: number;
  seconds: number;
  /** 뛰지 않고 자리에 내려앉거나 자리에서 일어나는 것이다 */
  seat?: "sit" | "rise";
  /** 혼자 할 일을 하러 자리에 앉는 것이다 */
  isErrand?: boolean;
  /** 일어난 뒤에 걸어갈 마지막 자리 */
  heading?: { x: number; ground: number };
  then?: () => void;
}

/** 손을 보낼 때 더 정하는 것. elbow는 내린 팔에서 팔꿈치를 바깥으로 든 각(rad)이고, 비우면 팔이 접힌 만큼 정한다 */
interface IHandWay {
  elbow?: number;
  layer?: TArmLayer;
}

const CHANNELS = {
  turn: [2.6, 0.95],
  twist: [6, 0.9],
  headTurn: [2.8, 0.85],
  yaw: [2.6, 0.8],
  pitch: [2.6, 0.8],
  tilt: [2.4, 0.55],
  headX: [3, 0.6],
  headY: [3.4, 0.5],
  bend: [2.4, 0.5],
  bow: [4, 0.85],
  armL: [3.6, 0.45],
  armR: [3.6, 0.45],
  // 팔의 길이는 출렁이면 한도를 넘어서 지나치지 않게 한다.
  reachL: [4.4, 1],
  reachR: [4.4, 1],
  foldL: [3.6, 0.7],
  foldR: [3.6, 0.7],
  foreL: [5, 1],
  foreR: [5, 1],
  gripL: [9, 1],
  gripR: [9, 1],
  legLx: [7, 0.7],
  legLy: [7, 0.7],
  legRx: [7, 0.7],
  legRy: [7, 0.7],
  kneeL: [5, 0.9],
  kneeR: [5, 0.9],
  // 두 발을 바닥에 둔 채 무릎을 굽혀 몸을 낮춘 높이. 발과 몸에 같은 값을 써야 발이 바닥에서 뜨거나 꺼지지 않는다.
  crouch: [3.6, 0.9],
  sit: [5, 0.75],
  kneel: [5, 0.75],
  hairX: [2.1, 0.22],
  hairY: [2.4, 0.3],
  skirt: [2.3, 0.22],
  itemL: [1.9, 0.18],
  itemR: [1.9, 0.18],
  itemScale: [4, 0.42],
  mouth: [7, 0.7],
  stretch: [3.8, 0.24],
  sway: [2.4, 0.5],
  nudge: [3, 0.72],
  rise: [3.4, 0.6],
} as const satisfies Record<string, readonly [number, number]>;

type TChannel = keyof typeof CHANNELS;

const REST: Record<TChannel, number> = {
  turn: 0,
  twist: 0,
  headTurn: 0,
  yaw: 0,
  pitch: 0,
  tilt: 0,
  headX: 0,
  headY: 0,
  bend: 0,
  bow: 0,
  armL: 0,
  armR: 0,
  reachL: 1,
  reachR: 1,
  foldL: 0,
  foldR: 0,
  foreL: 0,
  foreR: 0,
  gripL: 0,
  gripR: 0,
  legLx: 0,
  legLy: 0,
  legRx: 0,
  legRy: 0,
  // 걷지 않을 때 굽힌 무릎은 저마다 바깥으로 조금 벌어진다.
  kneeL: -0.35,
  kneeR: 0.35,
  crouch: 0,
  sit: 0,
  kneel: 0,
  hairX: 0,
  hairY: 0,
  skirt: 0,
  itemL: 0,
  itemR: 0,
  itemScale: 1,
  mouth: 1,
  stretch: 0,
  sway: 0,
  nudge: 0,
  rise: 0,
};

/** 손가락이 얼굴에서 이만큼(캐릭터 좌표) 떨어져 있으면 눈동자가 끝까지 쏠린다 */
const CHASE = 34;
/** 입에 무언가를 물고 있는 얼굴. 말풍선이 떠도 입을 움직이지 않는다 */
const MOUTH_BUSY = new Set<TFace>(["bite", "munch", "sleepy", "asleep"]);

const minus = (a: IPoint, b: IPoint): IPoint => ({ x: a.x - b.x, y: a.y - b.y });
/** 앉아서 기대거나 둘러볼 때 몸이 옮겨 가는 빠르기. 숨쉬기처럼 느리다 */
const SEAT_BODY = ["turn", "headTurn", "yaw", "pitch", "tilt", "headX", "headY", "bend", "bow", "sway", "rise"] as const;
const SEAT_TEMPO: Partial<Record<TChannel, readonly [hz: number, zeta: number]>> = {
  ...Object.fromEntries(SEAT_BODY.map(key => [key, [1.3, 1]])),
  ...Object.fromEntries((["armL", "armR", "foldL", "foldR", "foreL", "foreR"] as const).map(key => [key, [4, 1]])),
  nudge: [4, 1],
};

/** 안무를 시작할 때 걷던 발을 선 자리로 모으는 시간(초) */
const PLANT_SECONDS = 0.14;
/** 앉은 자리에서 막히지 않은 데를 찾아 앞으로 나오는 거리의 상한 */
const CLEAR_MAX = 30;
/** 앉았던 자리에서 이만큼 앞으로 나와 선다 */
const STEP_OFF = 6;
/** 걷다가 둘이 하는 동작으로 넘어갈 때 한 발을 떼어 디딜 자리로 옮기는 시간(초) */
const REPLANT = 0.16;

/** 뛰어오르는 동작 동안 몸이 눌리고 늘어나는 용수철. 많이 출렁이면 머리가 옆으로 퍼져 보인다 */
const LEAP_TEMPO = [4.4, 0.42] as const;
/** 뛰었다가 내려앉을 때와 들었다 놓쳐서 떨어졌을 때 몸이 눌리는 빠르기. 떨어졌을 때는 세게 떨어져도 이보다 더 눌리지 않는다 */
const LEAP_THUD = 1.1;
const DROP_THUD = 3.2;
/** 어지러운 채로 떨어져서 오래 버티고 고개를 터는 착지의 길이(초) */
export const ROUGH_LAND = 1.3;
/** 던져져 날 때 빠르기에 곱해서 팔다리가 뒤로 끌리는 힘 */
const AIR_DRAG = 3.2;
/** 산책할 때 배경이 흘러가는 빠르기. 발걸음도 여기에 맞춘다 */
export const STROLL_PACE = 66;

/** 뒷모습을 쓰지 않는 무대(IWorld.showsBack)에서 멀어지며 걸을 때 몸을 돌리는 정도. 마지막에 보던 쪽으로 비스듬히 돌아 안쪽으로 걸어 들어가는 것처럼 보인다 */
const AWAY_TURN = 0.75;
/** 나아가는 방향의 세로가 이보다 위를 향하면 등을 보이고, 이보다 아래로 내려와야 다시 앞을 본다. 둘이 떨어져 있어야 방향이 흔들릴 때 앞뒤가 깜빡이지 않는다 */
const BACK_FROM = -0.42;
const BACK_UNTIL = -0.22;
/** 앞뒤가 바뀔 때는 옆을 지나 돈다. 몸이 이만큼 돌았을 때 그림을 바꾸고, 그때까지는 그보다 조금 더 도는 쪽으로 당긴다 */
const SIDE_ON = 0.9;
/** 이만큼 돌면 몸을 좁히기 시작하고, 앞뒤를 바꾸는 순간에 EDGE_SLIM만큼 좁다. 바꾼 뒤에는 EDGE_SECONDS 동안 돌아온다 */
const EDGE_FROM = 0.5;
const EDGE_SLIM = 0.12;
const EDGE_SECONDS = 0.16;
/** 앞뒤를 바꿀 때 손을 있던 자리에 두려고 팔을 더 벌리는 한도(rad) */
const FLIP_ARM = 0.5;
/** 몸이 도는 빠르기(초당)만큼 머리카락과 치마가 뒤처지는 거리 */
const TURN_DRAG = 0.7;
const SIDE_PULL = 1.06;
/** 앞뒤를 바꾸러 옆으로 도는 빠르기. 동작을 시작할 때는 ACT_BEAT 안에 앞을 봐야 한다 */
const SPIN_HZ = 4.6;
const SPIN_HZ_ACT = 9;
/** 서고 나서 이만큼(초) 등을 보이다가 돌아선다 */
const BACK_FOR = 0.35;
/** 서고 나서 걷던 쪽을 이만큼(초) 더 보고 있다가 정면으로 돌아온다 */
const FACE_FOR = 0.3;

/** 앞뒤가 바뀌면 화면의 왼쪽과 오른쪽이 서로 바뀌는 팔다리 채널. 바깥으로 벌린 각은 반대쪽에서 부호가 뒤집힌다 */
const SIDED: readonly (readonly [left: TChannel, right: TChannel, sign: 1 | -1])[] = [
  ["armL", "armR", -1],
  ["foldL", "foldR", -1],
  ["foreL", "foreR", -1],
  ["reachL", "reachR", 1],
  ["gripL", "gripR", 1],
  ["legLx", "legRx", 1],
  ["legLy", "legRy", 1],
  ["kneeL", "kneeR", 1],
  ["itemL", "itemR", 1],
];

/** 자리로 옮기는 손 하나 */
interface IGuided {
  x: ISpring;
  y: ISpring;
  elbow: ISpring;
  trail: IArmTrail;
  /** 이번 프레임에 불렀는지 */
  isFresh: boolean;
}

const ARM_CHANNELS: ReadonlySet<TChannel> = new Set(["armL", "foldL", "foreL", "reachL"]);

const pick = <T,>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)]!;

export type TActorMode = "free" | "pinched" | "held" | "air" | "fallen";

/** phase는 걸음을 시작하는 때다. 둘이 나란히 걸을 때 발이 똑같이 움직이지 않게 다르게 준다 */
export const createActor = (start: { x: number; ground: number; phase?: number }) => {
  const channels = Object.fromEntries(Object.keys(CHANNELS).map(key => [key, spring(REST[key as TChannel])])) as Record<TChannel, ISpring>;
  const target: Record<TChannel, number> = { ...REST };
  const pose: IPose = restPose();
  const place: IPlace = { anchorX: 100, anchorY: GROUND_Y, x: start.x, y: start.ground, angle: 0, scale: 0.8, stretchX: 1, stretchY: 1 };

  let mode: TActorMode = "free";
  let time = 0;
  let { x, ground } = start;
  /** 바닥에서 뜬 높이. 소파에 앉거나 폴짝 뛸 때 쓴다 */
  let lift = 0;
  /** 물에 가라앉은 높이. 뛰어올라도 lift가 0인 바닥은 그대로라서 lift와 따로 둔다 */
  let sunk = 0;
  let vx = 0;
  let vy = 0;
  let spin = 0;
  let speed = 0;
  /** 쉬지 않고 걸은 시간과 걷지 않고 있던 시간(초) */
  let walkedFor = 0;
  let stoodFor = 1;
  const gait = createGait(Math.cos(start.phase ?? 0) < 0);
  /** 발이 디딜 자리를 정할 때 보는 몸의 빠르기(방 단위/초). 막혀서 못 가면 느려진다 */
  let moving = { x: 0, ground: 0 };
  /** 걸음에 맞춰 오르내린 높이 */
  let bobbed = 0;
  /** 마지막으로 걸어간 쪽과 그때 몸을 돌린 정도 */
  let facing: -1 | 1 = 1;
  let faced = 0;
  /** 등을 보이는지와, 지금 걷는 방향이면 등을 보여야 하는지. 둘이 다르면 옆으로 돌고 있는 것이다 */
  let isBack = false;
  let isAway = false;
  let isSeated = false;
  let act: IAct | undefined;
  let goal: { x: number; ground: number; then?: () => void; isHurry?: boolean; pace?: number; stuckFor: number; via: { x: number; ground: number }[] } | undefined;
  /** 조이스틱으로 미는 방향과 가장 빠를 때의 빠르기. 크기가 1보다 작으면 그만큼 천천히 걷는다 */
  let drive: { x: number; y: number; pace: number } | undefined;
  /** 혼자 할 일을 하러 걷는 중인지 */
  let isOnWay = false;
  /** 조이스틱으로 걷는 빠르기를 나아가는 방향까지 담은 것. y는 눌려 보이기 전의 길이다 */
  let pushed = { x: 0, y: 0 };
  /** 스스로 돌아다니지 않고 시키는 대로만 움직인다 */
  let isDriven = false;
  /** 손을 잡은 상대가 있는 쪽. 그쪽 팔을 내민다 */
  let link: -1 | 0 | 1 = 0;
  let isLinkFront = false;
  let linkApart = LINK_GAP;
  let linkTaller = 1;
  /** 키의 배율. 발바닥을 기준으로 온몸을 고르게 키우고 줄인다 */
  let stature = 1;
  /** 우산을 받쳐 든 손이 있는 쪽 */
  let shelter: -1 | 0 | 1 = 0;
  let jump: IJump | undefined;
  let grab: IGrab | undefined;
  let second: { at: IPoint; pointer: IPoint } | undefined;
  /** 놓은 뒤 출렁이며 돌아오는 자국 */
  let wobble: { at: IPoint; x: ISpring; y: ISpring; reach: number } | undefined;
  let idleFor = 0;
  let nextIdle = 1.6;
  let fidget: { kind: TFidget; t: number; side: -1 | 1 } | undefined;
  let lastFidget: TFidget | undefined;
  let fidgetIn = FIDGET_AFTER;
  const expression = createExpression();
  let dizzy = 0;
  let shaken = 0;
  let ouchFor = 0;
  let fallenFor = 0;
  let bites = 0;
  let gaze: { x: number; y: number; until: number } | undefined;
  let mind: IMindset = { fullness: 80, energy: 80, happiness: 80, staysPut: false, isDown: false };
  let holding: THolding = "none";
  let isStill = false;
  /** 동작이 이번 프레임에 감게 한 눈과 누른 볼 */
  let shut = false;
  let dent: IPull | undefined;
  /** 동작이 이번 프레임에 바꿔 쓰는 용수철의 빠르기와 출렁임. 적지 않은 채널은 CHANNELS를 쓴다 */
  let tempo: Partial<Record<TChannel, readonly [hz: number, zeta: number]>> = {};
  /** 상대에게 눌린 뒷머리. rig의 IPose.tuck으로 넘긴다 */
  let tuck = 0;
  /** 상대를 감싸는 팔. rig의 IPose.isClasping으로 넘긴다 */
  let isClasping = false;
  /** 둘이 하는 동작에서 두 발이 선 자리에서 옮겨 간 거리와 들린 높이(캐릭터 좌표). 비어 있으면 발이 몸을 따라간다 */
  let soles: readonly [ISole, ISole] | undefined;
  /** 혼자 하던 일을 마친 뒤에 쉴 시간(초) */
  let restAfter: number | undefined;
  /** 이번 프레임에 정한 팔을 그리는 차례와, 팔이 내려올 때까지 남겨 둔 지난 차례 */
  let layerL: TArmLayer = 0;
  let layerR: TArmLayer = 0;
  /** 말하는 동안의 손짓. side는 듣는 상대가 있는 쪽이고 없으면 0이다 */
  let talking: { t: number; side: -1 | 0 | 1; isLeft: boolean } | undefined;
  /** 앉아 있는 동안 기대거나 바라보는 자세와, 앉은 칸에서 옆으로 다가앉은 거리 */
  let seatPose: ISeatPose | undefined;
  let seatNudge = 0;
  let fit: IWorld["fit"];
  /** 곁에서 노는 사람에게 반응하는 것과, 시작한 지 지난 시간(초) */
  let onlook: (IOnlook & { t: number; isOn?: boolean; face?: TFace }) | undefined;
  /** 콕 눌린 쪽과 지난 시간(초) */
  let poked: { t: number; side: -1 | 1 } | undefined;
  /** 들렸을 때 팔다리를 늘어뜨리는 쪽. 손가락이 처음 튀는 것을 그대로 따라가면 팔이 꺾인다 */
  let drag = { x: 0, y: 0 };

  const setAnchor = (anchorX: number, anchorY: number) => {
    const p = toStage(place, anchorX, anchorY);
    Object.assign(place, { anchorX, anchorY, x: p.x, y: p.y });
  };

  /** 기운 채 착지했거나 뛰는 중에 잡혀서 발이 떠 있으면 바닥까지 내린다 */
  const comeDown = (seconds: number) => {
    if (lift !== 0 && !isSeated) jumpTo({ x, ground, lift: 0 }, 0, seconds);
  };

  const standUp = (world: IWorld) => {
    setAnchor(100, GROUND_Y);
    x = clamp(place.x, world.left, world.right);
    lift = Math.max(0, ground - place.y);
    channels.sway.p = wrap(place.angle);
    channels.sway.v = spin;
    mode = "free";
    vx = vy = spin = 0;
    idleFor = 0;
    nextIdle = 1.4;
    comeDown(0.14);
  };

  /** aim은 stroke와 reach가 손을 뻗을 화면의 한 점이고, variant는 만세처럼 혼자 하는 동작의 변주다 */
  const begin = (name: TAct, seconds = ACT_SECONDS[name], side: -1 | 1 = 1, duet?: IDuet, aim?: IPoint, variant = 0) => {
    // 둘이 하는 동작은 걸어온 쪽과 서 있던 쪽이 같이 기다려야 박자가 어긋나지 않는다.
    act = { name, t: duet || isBack || walkedFor > SETTLE_AFTER ? -ACT_BEAT : 0, seconds, side, duet, aim, variant };
    goal = drive = undefined;
    idleFor = 0;
    restAfter = undefined;
    if (name === "eat") {
      bites = 0;
      channels.itemScale.p = 0.2;
    }
    if (name !== "sit") isSeated = false;
  };

  const show = (routine: IRoutine, scenery: IScenery, side: -1 | 1) =>
    createPerformance(routine, scenery, side, {
      place,
      pose,
      standing: () => ({ x, ground }),
      now: channel => channels[channel].p,
      aim: (channel, value, hz) => {
        target[channel] = value;
        if (hz) tempo[channel] = [hz, 1];
      },
      put: (channel, value) => {
        target[channel] = value;
        Object.assign(channels[channel], { p: value, v: 0 });
      },
    });
  /** 안무를 시작한다. 놀 것이 side 쪽에 있다 */
  const perform = (routine: IRoutine, scenery: IScenery, side: -1 | 1) => {
    begin("perform", routine.seconds, side);
    act!.show = show(routine, scenery, side);
  };
  /** 걸어가서 혼자 할 일을 한다 */
  const run = ({ to, via, seat, side, act: name, routine, scenery, seconds, rest, onArrive }: IErrand) => {
    const start = () => {
      onArrive?.();
      if (seat !== undefined) {
        channels.stretch.v -= 0.5;
        isSeated = true;
        begin("sit", routine?.seconds ?? seconds, side);
        if (routine && scenery) act!.show = show(routine, scenery, side);
      } else if (routine && scenery) perform(routine, scenery, side);
      else if (name) begin(name, seconds, side);
      else nextIdle = rest;
      if (act) restAfter = rest;
    };
    if (!to) return start();
    const sit = () => {
      sitDown({ ...to, lift: seat! }, start);
      jump!.isErrand = true;
    };
    walkTo(to, seat === undefined ? start : sit, false, undefined, via);
    isOnWay = true;
  };
  /** 돌보기의 안무(careRoutines.ts)를 시작한다 */
  const care = (name: TCareRoutine, seconds: number = ACT_SECONDS[name], { side = 1, sound = () => undefined, ...body }: ICareOptions = {}) => {
    begin(name, seconds, side);
    const own = act!;
    const here = { x, ground };
    // 배고프거나 졸린 모습은 시작할 때의 게이지로 정한다. 도중에 게이지가 차도 베어 무는 때가 바뀌지 않는다.
    const was = { ...mind };
    const routine = careRoutineOf(name, { ...body, seconds: () => own.seconds, isFree: hand => !isBusy((hand === "near") === side > 0), mind: () => was });
    own.show = show(routine, { toy: here, target: here, value: 0, onHit: () => undefined, sound, toss: () => () => undefined, lens: () => undefined }, side);
  };

  /** 두 발을 방의 한 자리에 둔다. 다리 채널도 같이 맞춰 둬서 끝나거나 그만둘 때 튀지 않는다 */
  const standFeet = (spots: readonly [IPoint, IPoint], k: number) => {
    const hipTurn = (pose.turn - pose.twist) * (1 - Math.max(pose.sit, pose.kneel));
    for (const [i, spot] of spots.entries()) {
      const isRight = i === 1;
      const [rest, moved] = isRight ? [FOOT.right, pose.legR] : [FOOT.left, pose.legL];
      const [legX, legY] = isRight ? [channels.legRx, channels.legRy] : [channels.legLx, channels.legLy];
      const at = toRest(place, spot.x, spot.y);
      // 몸이 돌면 다리 전체가 가운데로 모이니, 그만큼 되돌려야 발이 그 자리에 남는다.
      moved.x += (at.x - rest.x - footShift(hipTurn, isRight, isBack).x - moved.x) * k;
      moved.y += (at.y - rest.y - moved.y) * k;
      Object.assign(legX, { p: moved.x, v: 0 });
      Object.assign(legY, { p: moved.y + crouched(), v: 0 });
    }
  };
  /** 안무를 하는 동안에는 몸을 어디로 옮기든 두 발이 선 자리에 붙어 있다 */
  const plantFeet = ({ footL, footR }: TPerformance["shown"], k: number) => {
    const spotOf = (rest: IPoint, foot: IPoint): IPoint => ({ x: x + (rest.x + foot.x - CENTER.x) * place.scale, y: ground - lift + sunk + (rest.y + foot.y - GROUND) * place.scale });
    standFeet([spotOf(FOOT.left, footL), spotOf(FOOT.right, footR)], k);
  };
  /** 이번 걸음에서 두 발을 둔 화면의 자리. 걷지 않으면 비어 있다 */
  let walkedTo: [IPoint, IPoint] | undefined;
  /** 걷는 발을 디딘 자리에 둔다. 몸이 오르내리거나 기울거나 돌아도 디딘 발은 화면에서 움직이지 않는다 */
  const stepFeet = () => {
    const spotOf = (foot: IFoot): IPoint => ({ x: foot.x, y: foot.ground - lift + sunk + (FOOT.left.y - GROUND - foot.lift) * place.scale });
    walkedTo = [spotOf(gait.feet[0]), spotOf(gait.feet[1])];
    standFeet(walkedTo, 1);
    pose.rollL = gait.feet[0].roll;
    pose.rollR = gait.feet[1].roll;
  };

  /** 걷다가 바로 둘이 하는 동작을 시작할 때 발이 있던 자리와 디딜 자리의 차이. 한 발씩 떼어 디디면서 없앤다 */
  let trailing: { gaps: [IPoint, IPoint]; t: number } | undefined;
  /** 둘이 하는 동작에서 내디딘 발을 그 자리에 둔다. 몸이 다가가거나 기울어도 디딘 발은 미끄러지지 않는다 */
  const treadFeet = ([left, right]: readonly [ISole, ISole], dt: number) => {
    const spotOf = (isRight: boolean, { out, up }: ISole): IPoint => {
      const rest = isRight ? FOOT.right : FOOT.left;
      return { x: x + (rest.x + footShift(pose.turn - pose.twist, isRight, isBack).x + out - CENTER.x) * place.scale, y: ground - lift + sunk + (rest.y - GROUND - up) * place.scale };
    };
    const spots: [IPoint, IPoint] = [spotOf(false, left), spotOf(true, right)];
    if (walkedTo) trailing = { gaps: [minus(walkedTo[0], spots[0]), minus(walkedTo[1], spots[1])], t: 0 };
    walkedTo = undefined;
    if (trailing) {
      trailing.t += dt;
      const { gaps, t } = trailing;
      const first = Math.hypot(gaps[0].x, gaps[0].y) > Math.hypot(gaps[1].x, gaps[1].y) ? 0 : 1;
      for (const [i, gap] of gaps.entries()) {
        const k = clamp((t - (i === first ? 0 : REPLANT * 0.6)) / REPLANT, 0, 1);
        const hop = Math.min(5, Math.abs(gap.x) * 0.3) * Math.sin(Math.PI * k);
        spots[i] = { x: spots[i]!.x + gap.x * (1 - ease(k)), y: spots[i]!.y + gap.y * (1 - ease(k)) - hop * place.scale };
      }
      if (t > REPLANT * 1.6) trailing = undefined;
    }
    standFeet(spots, 1);
    pose.rollL = left.roll;
    pose.rollR = right.roll;
  };

  const jumpTo = (to: { x: number; ground: number; lift: number }, height: number, seconds: number, then?: () => void) => {
    jump = { fromX: x, fromGround: ground, fromLift: lift, ...to, height, t: 0, seconds, then };
    goal = undefined;
  };

  /** 뛰지 않고 내려앉거나 일어날 수 있는 높이인지. 몸을 담그는 물속과 높은 데는 뛰어서 드나든다 */
  const isSeatHeight = (height: number) => height > FLOOR_LIFT && height < SEAT_HIGH;
  /** 자리에 등을 대듯 내려앉는다. 떨어져 서 있으면 그만큼 발을 옮기면서 앉는다 */
  const sitDown = (to: { x: number; ground: number; lift: number }, then: () => void) => {
    if (!isSeatHeight(to.lift)) return jumpTo(to, 22, 0.42, then);
    const far = Math.hypot(to.x - x, (to.ground - ground) * 1.8) / place.scale;
    jumpTo(to, 0, SIT_DOWN + Math.min(0.5, Math.max(0, far - 12) / 130), then);
    jump!.seat = "sit";
  };
  /** 앉은 자리에서 윗몸을 먼저 숙이고 다리로 밀어 일어난다 */
  const riseTo = (to: { x: number; ground: number }, seconds: number, then?: () => void) => {
    const isSat = isSeatHeight(lift) && channels.sit.p > 0.5;
    jumpTo({ ...to, lift: 0 }, isSat ? 0 : 14, seconds, then);
    if (isSat) jump!.seat = "rise";
  };
  /** 내려앉거나 일어나는 동안의 자세. 엉덩이가 뒤로 빠지며 윗몸이 앞으로 숙고, 닿은 뒤에 가슴과 머리가 가라앉는다 */
  const stepSeat = ({ seat, t: spent, seconds, fromX, fromGround, fromLift, x: toX, ground: toGround, lift: toLift }: IJump) => {
    const t = clamp(spent / seconds, 0, 1);
    const isDown = seat === "sit";
    const dx = toX - fromX;
    const far = Math.hypot(dx, (toGround - fromGround) * 1.8) / place.scale;
    // 옮겨 가는 것은 앞에서 끝내고 그 자리에서 앉는다. 일어날 때는 선 뒤에 옮긴다.
    const walked = isDown ? ease(t / 0.62) : ease((t - 0.3) / 0.7);
    x = fromX + dx * walked;
    ground = fromGround + (toGround - fromGround) * walked;
    const lowered = isDown ? ease((t - 0.3) / 0.6) : 1 - ease((t - 0.2) / 0.55);
    lift = fromLift + (toLift - fromLift) * (isDown ? lowered : 1 - lowered);
    const isOnFloor = (isDown ? toLift : fromLift) < 0;
    // 내려가는 동안은 몸이 따라오는 시간을 당겨 두어야 자리에 닿을 때 몸도 닿는다.
    tempo.sit = tempo.kneel = [8, 1];
    target.sit = lowered;
    target.kneel = isOnFloor ? lowered : 0;
    const fold = isDown ? track(t, [[0, 0], [0.4, 1], [0.78, 0.8], [1, 0.35]]) : track(t, [[0, 0.1], [0.3, 1], [0.6, 0.6], [1, 0]]);
    target.bow = 11 * fold;
    target.pitch = 0.3 * fold;
    target.crouch = (isOnFloor ? 20 : 10) * (isDown ? pulse(t, 0.04, 0.5) : pulse(t, 0.5, 0.5));
    target.stretch = -0.02 * fold;
    if (far > 12) {
      const steps = Math.max(1, Math.round(far / 26));
      const stepping = Math.sin(walked * Math.PI * steps) * (walked < 1 ? 1 : 0);
      target.legLy = -6 * Math.max(0, stepping);
      target.legRy = -6 * Math.max(0, -stepping);
      target.turn = clamp(dx / place.scale / 30, -0.7, 0.7) * pulse(t, -0.2, isDown ? 0.8 : 1.4);
    }
    const braced = isDown ? ease((t - 0.2) / 0.5) : 1 - ease((t - 0.35) / 0.4);
    for (const isRight of [false, true]) putHand(isRight, lapOf(isRight), braced, LAP_WAY);
  };

  /** 의자는 둘레가 막혀 있어서, 곧게 앞으로 나와 서지 않으면 걷는 첫 프레임에 옆으로 밀려난다 */
  const clearOf = (from: number) => {
    for (let to = from; fit && to < from + CLEAR_MAX; to += 1) {
      const at = fit(x, to);
      if (Math.abs(at.x - x) < 0.5 && Math.abs(at.ground - to) < 0.5) return to;
    }
    return from;
  };
  /** 옆으로 다가앉아 있었으면 그 자리에서 일어난다. 앉은 칸으로 돌아가면서 일어나면 옆으로 미끄러진다 */
  const leaveSeat = () => {
    seatPose = undefined;
    seatNudge = 0;
    if (!isSeated) return;
    x += channels.nudge.p * place.scale;
    Object.assign(channels.nudge, { p: 0, v: 0 });
  };

  /** pace를 주면 그 빠르기로 걷는다. 넓은 맵에서는 방에서 걷던 빠르기로 한참 걸린다. via를 주면 그 자리들을 서지 않고 차례로 지나서 간다 */
  const walkTo = (to: { x: number; ground: number }, then?: () => void, isHurry = false, pace?: number, via: readonly { x: number; ground: number }[] = []) => {
    leaveSeat();
    act = undefined;
    isSeated = isOnWay = false;
    drive = undefined;
    const [first = to, ...rest] = [...via, to];
    const next = { ...first, then, isHurry, pace, stuckFor: 0, via: rest };
    if (lift !== 0) {
      const go = () => void (goal = next);
      // 손을 잡은 상대는 프레임마다 다시 불러서, 일어나던 중이면 처음부터 다시 일어나지 않고 갈 데만 바꾼다.
      if (jump?.lift === 0) jump.then = go;
      else riseTo({ x, ground: Math.max(clearOf(ground), first.ground) }, 0.46, go);
      jump!.heading = to;
      return;
    }
    goal = next;
  };

  /** 물에 잠긴 만큼 걸음이 느려진다 */
  const wadeOf = () => 1 - WADE_DRAG * clamp(sunk / (WADE_DEEP * place.scale), 0, 1);

  const fitted = (world: IWorld, toX: number, toGround: number) =>
    world.fit ? world.fit(toX, toGround) : { x: clamp(toX, world.left, world.right), ground: clamp(toGround, world.back, world.front) };

  /** 앉거나 무릎을 꿇은 만큼 몸이 내려가는 높이 */
  const dropOf = () => SEAT_DROP * channels.sit.p * (1 - channels.kneel.p) + KNEEL_DROP * channels.kneel.p;
  const crouched = () => Math.max(0, channels.crouch.p);
  /** 내려앉거나 멈춘 충격을 무릎과 몸으로 나눠 받는다 */
  const absorb = (power: number) => {
    channels.stretch.v -= power * 0.6;
    channels.crouch.v += power * 420;
  };
  /** 높이 드는 팔과 내리는 팔은 도중에 팔꿈치를 접는다. 곧은 채로 돌리면 두 팔이 T자를 그리며 지나간다 */
  const bendRaisedArms = () => {
    for (const [arm, fold] of [["armL", "foldL"], ["armR", "foldR"]] as const) {
      const now = channels[arm].p;
      // 손을 몸 앞에 모으는 팔은 팔꿈치가 반대로 굽어 있어서 여기서 펴면 옆으로 뻗은 채 굳는다.
      if (target[fold] < 0) continue;
      const isLowering = now > 0.5 && now - target[arm] > 0.35;
      const isRaising = target[arm] > 1.6 && target[arm] - now > 0.4;
      if (!isLowering && !isRaising) continue;
      target[fold] = Math.max(target[fold], 1.6 * Math.sin(Math.PI * clamp(now / 2.4, 0.15, 1)));
      tempo[fold] = [6, 0.85];
    }
  };

  /** 각도 대신 자리로 옮기는 손. 왼손과 오른손 차례고, 프레임마다 부르지 않으면 지운다 */
  const guided: [IGuided | undefined, IGuided | undefined] = [undefined, undefined];
  /**
   * 손을 그림판의 at으로 곧게 옮기고 팔은 지난 프레임에서 이어 푼다. 팔의 각도를 용수철로 옮기면 팔꿈치가 반대로 접히는 동작에서
   * 손이 아래로 내려갔다 오거나 옆으로 벌어진다
   */
  const guideHand = (isRight: boolean, at: IPoint, elbow: number, hz: number, dt: number) => {
    const [arm, reach, fold, fore] = isRight ? (["armR", "reachR", "foldR", "foreR"] as const) : (["armL", "reachL", "foldL", "foreL"] as const);
    const turn = channels.turn.p + channels.twist.p;
    const from = palmOf(pose, isRight);
    const own = (guided[isRight ? 1 : 0] ??= { x: spring(from.x), y: spring(from.y), elbow: spring(channels[arm].p - armHang(turn)), trail: trailOf(channels[arm].p - armHang(turn), channels[fold].p, channels[reach].p, channels[fore].p, turn), isFresh: true });
    own.isFresh = true;
    springTo(own.x, at.x, hz, 1, dt);
    springTo(own.y, at.y, hz, 1, dt);
    springTo(own.elbow, elbow, hz, 1, dt);
    const held = handTo(isRight, own.x.p, own.y.p, { elbow: own.elbow.p, trail: own.trail, dt, max: ARM_REACH, bend: channels.bend.p, bow: channels.bow.p, turn });
    for (const [key, value] of [[arm, held.angle], [reach, held.reach], [fold, held.fold], [fore, held.fore]] as const) {
      target[key] = value;
      Object.assign(channels[key], { p: value, v: 0 });
    }
  };
  /** 그 손에 든 것이 있거나 우산을 받치고 있는지 */
  const isBusy = (isRight: boolean) => holding === "both" || holding === "each" || holding === (isRight ? "right" : "left") || (shelter !== 0 && shelter > 0 === isRight);
  /** 빈손을 그림판의 point로 k만큼 보낸다. 몸이 숙이거나 돌아서도 닿고, 가까운 데는 팔꿈치를 솟게 하는 대신 아래팔이 짧아 보이게 한다 */
  const putHand = (isRight: boolean, point: IPoint, k: number, { elbow, layer = 0 }: IHandWay = {}) => {
    if (k <= 0 || isBusy(isRight)) return;
    const hand = handTo(isRight, point.x, point.y, { elbow, bend: channels.bend.p, bow: channels.bow.p, turn: channels.turn.p + channels.twist.p });
    const [arm, reach, fold, fore] = isRight ? (["armR", "reachR", "foldR", "foreR"] as const) : (["armL", "reachL", "foldL", "foreL"] as const);
    target[arm] += (hand.angle - target[arm]) * k;
    target[reach] += (hand.reach - target[reach]) * k;
    target[fold] += (hand.fold - target[fold]) * k;
    target[fore] += (hand.fore - target[fore]) * k;
    if (layer === 0) return;
    if (isRight) layerR = layer;
    else layerL = layer;
  };
  /** 빈손을 그림판의 point로 옮기되, 각도가 아니라 자리를 옮긴다. 얼굴 옆을 지나거나 박자에 맞춰 흔드는 손처럼 지나는 길이 보이는 동작에 쓴다 */
  const moveHand = (isRight: boolean, point: IPoint, dt: number, { elbow = 0.4, layer = 0, hz = 9 }: IHandWay & { hz?: number } = {}) => {
    if (isBusy(isRight)) return;
    guideHand(isRight, point, elbow, hz, dt);
    if (layer === 0) return;
    if (isRight) layerR = layer;
    else layerL = layer;
  };
  /** 가슴 앞으로 접은 팔을 머리 쪽으로 올릴 때 아래팔이 아래로 크게 돌아가지 않고 어깨를 스쳐 가까운 쪽으로 돈다 */
  const foldNear = (spring: ISpring, key: "foldL" | "foldR") => {
    const was = spring.p;
    const round = Math.PI * 2;
    if (Math.abs(target[key] - spring.p) <= Math.PI + 0.1) return;
    target[key] += target[key] < spring.p ? round : -round;
    if (Math.abs(spring.p) < Math.PI) return;
    // 다 접은 데를 넘어가면 같은 모습의 반대쪽 각으로 바꿔 적는다.
    const over = Math.sign(spring.p) * round;
    spring.p -= over;
    target[key] -= over;
    // 아래팔은 접는 쪽에 따라 짧아 보이는 정도가 달라서, 보이던 길이를 이어 줘야 손이 튀지 않는다.
    const fore = channels[key === "foldL" ? "foreL" : "foreR"];
    const turn = channels.turn.p + channels.twist.p;
    fore.p = ((1 + fore.p) * forearmOf(was, turn)) / forearmOf(spring.p, turn) - 1;
  };
  /** 한쪽 다리에 무게를 싣는다. 골반은 그쪽으로 나가고 가슴은 반대로 기울고, 남은 발은 느슨하게 벌어진다. 몸이 도는 동작에도 더할 수 있다 */
  const leanOn = (toward: -1 | 1, k: number) => {
    target.sway += toward * 0.036 * k;
    target.bend -= toward * 3 * k;
    target[toward > 0 ? "legLx" : "legRx"] -= toward * 4 * k;
    target[toward > 0 ? "legLy" : "legRy"] -= 1.6 * k;
  };
  /** side 쪽 발을 그쪽으로 내디뎌 무게를 싣는다 */
  const stepToward = (side: -1 | 1, far: number, t: number, from: number, until: number) => {
    const out = track(t, [[from, 0], [from + 0.2, 1, easeOut], [until - 0.24, 1], [until, 0]]);
    const [legX, legY] = side > 0 ? (["legRx", "legRy"] as const) : (["legLx", "legLy"] as const);
    target[legX] += side * far * out;
    target[legY] -= 6 * Math.max(pulse(t, from, 0.2), pulse(t, until - 0.24, 0.24));
    return out;
  };

  /** 안을 때는 작은 쪽을 앞에 그려야 두 얼굴이 다 보인다. 뽀뽀하고 쓰다듬을 때는 하는 쪽의 얼굴과 손이 상대 위로 온다 */
  const isInFront = ({ name, duet }: IAct) => {
    if (!duet || name === "five") return false;
    const taller = duet.place ? duet.place.scale / place.scale : 1;
    return name === "embrace" && Math.abs(taller - 1) > SAME_HEIGHT ? taller > 1 : duet.isLead;
  };

  const head = () => toStage(place, 100, CROWN);
  const mouth = () => toStage(place, 100 + pose.yaw * 5, MOUTH_Y);

  /** 지난 프레임과 이번 프레임 사이에 t초를 지났는지 */
  const passed = (at: number, dt: number) => !!act && act.t >= at && act.t - dt < at;
  const every = (gap: number, dt: number) => !!act && act.t >= dt && Math.floor(act.t / gap) !== Math.floor((act.t - dt) / gap);

  const stepAct = (dt: number, world: IWorld) => {
    if (!act) return;
    act.t += dt;
    if (act.t < 0) return;
    const { name, t, seconds, side } = act;
    const left = seconds - t;
    const fade = clamp(t / 0.2, 0, 1) * clamp(left / 0.25, 0, 1);
    const at = head();
    const floatAt = () => ({ x: at.x + (world.random() - 0.5) * 62 * place.scale, y: at.y + (6 + world.random() * 40) * place.scale });

    /** 좋아하는 얼굴을 가리지 않게 하트를 띄우는 높이 */
    const aboveHead = at.y - 8 * place.scale;

    const { duet, aim } = act;
    const isLead = duet?.isLead ?? true;
    const variant = duet?.variant ?? act.variant;
    const apart = duet ? clamp(Math.abs(duet.x - x) / place.scale, 24, 240) : DUET_APART;
    /** 지금 두 사람이 그려진 자리의 거리 */
    const between = duet?.place ? Math.abs(duet.place.x - place.x) / place.scale : apart;
    // 상대가 동작을 그만두고 가 버리면 허공에 팔을 뻗고 있지 않게 곧 끝낸다. 바짝 서 있던 둘이 동작에 맞게 물러서는 것은 가 버린 것이 아니다.
    const isLeftAlone = !!duet?.place && between > Math.max(apart, act.tread ?? 0) + LEFT_BEYOND;
    if (isLeftAlone) act.seconds = Math.min(seconds, t + 0.3);
    /** 상대 쪽 팔(near)과 그 반대쪽 팔(far). 마주 보고 돌아서면 화면에서는 거꾸로 near가 몸 뒤로, far가 몸 앞으로 간다 */
    const [nearArm, nearFold, farArm, farFold] = side > 0 ? (["armR", "foldR", "armL", "foldL"] as const) : (["armL", "foldL", "armR", "foldR"] as const);
    /** from부터 올라와 to까지 머물다 내려가는 정도 */
    const hold = (from: number, to: number, rise = 0.2, fall = 0.25) => ease((t - from) / rise) * (1 - ease((t - to) / fall));
    /** 두 사람의 가운데가 want만큼 떨어지게 서로 다가선다. 선 자리는 그대로 두고 그리는 자리만 옮긴다 */
    const closeTo = (want: number, k: number) => {
      if (act) act.tread = want;
      target.nudge = (side * (apart - want) * k) / 2;
    };
    /** 상대의 키를 내 키로 나눈 값 */
    const taller = duet?.place ? duet.place.scale / place.scale : 1;
    const isFront = isInFront(act);
    /** 손바닥을 마주칠 높이. 키가 다르면 두 사람의 그 높이 사이의 가운데이고, 작은 쪽의 팔이 닿는 데까지만 올린다 */
    const level = (y: number) => GROUND - Math.min(((GROUND - y) * (1 + taller)) / 2, FIVE_TOP * Math.min(1, taller));
    /**
     * 내 그림판의 mine 높이와 상대 그림판의 theirs 높이가 slack만큼만 어긋나게, 낮은 쪽은 발돋움하고 높은 쪽은 무릎과 허리를 굽힌다.
     * 낮은 쪽만 올리면 떠 보이고 높은 쪽만 내리면 주저앉아 보여서 나눠 맡는다
     */
    const meetAt = (mine: number, theirs: number, k: number, slack = 0) => {
      const apartBy = (GROUND - theirs) * taller - (GROUND - mine);
      const gap = Math.max(0, Math.abs(apartBy) - slack);
      const tiptoe = Math.min(gap * 0.35, TIPTOE * Math.min(1, taller));
      if (apartBy > 0) {
        target.rise += tiptoe * k;
        return;
      }
      const drop = Math.min(gap - tiptoe, CROUCH);
      target.crouch += drop * k;
      target.bow += Math.min(gap - tiptoe - drop, STOOP) * k;
    };
    /**
     * 두 걸음에 want까지 다가서고 두 걸음에 물러선다. 앞발이 먼저 나가 디디면 몸이 그 위로 넘어가고 뒷발이 따라붙는다.
     * 붙어 서 있는 동안에는 두 발을 앞뒤로 stance만큼 벌려 둔다. 두 사람이 서로 다른 발로 나서서 거울처럼 보이지 않는다
     */
    const treadTo = (want: number, [from, to, back, end]: readonly [number, number, number, number], stance = 5) => {
      if (act) act.tread = want;
      const far = (side * (apart - want)) / 2;
      const [inHalf, outHalf] = [(to - from) * 0.55, (end - back) * 0.55];
      target.nudge = far * track(t, [[from + 0.04, 0], [to, 1], [back + 0.04, 1], [end - 0.04, 0]]);
      tempo.nudge = [6, 1];
      const footOf = (isFirst: boolean): ISole => {
        const [goes, comes] = isFirst ? [from, back + outHalf * 0.8] : [from + inHalf * 0.8, back];
        const [gone, home] = [(t - goes) / inHalf, (t - comes) / outHalf];
        const at = ease(gone) * (1 - ease(home));
        const hop = Math.sin(Math.PI * clamp(gone, 0, 1)) + Math.sin(Math.PI * clamp(home, 0, 1));
        const tiptoe = clamp(channels.rise.p / 5, 0, 1) * 0.6;
        // 뒤에 남은 발은 상대에게 기댄 만큼 뒤꿈치가 들린다.
        return { out: at * (far + side * (isFirst ? stance : -stance)), up: 4.5 * hop, roll: 0.35 * hop + Math.max(tiptoe, isFirst ? 0 : 0.22 * at) };
      };
      const isRightFirst = isLead === side > 0;
      soles = [footOf(!isRightFirst), footOf(isRightFirst)];
      target.kneeL = target.kneeR = side;
    };
    /** 상대 그림판의 한 점이 화면의 어디인지. inward는 상대의 가운데에서 내 쪽으로 잰 거리다 */
    const mateAt = (inward: number, y: number) => (duet?.place ? toStage(duet.place, 100 - side * inward, y) : toStage(place, 100 + side * (between - inward), y));
    /** 그 점을 내 그림판 좌표로 옮긴 것. 손을 뻗을 자리를 정할 때 쓴다 */
    const onMate = (inward: number, y: number) => {
      const point = mateAt(inward, y);
      return toRest(place, point.x, point.y);
    };
    /** 팔꿈치를 굽혀서 한 손을 point로 k만큼 보낸다. 이미 정해 둔 팔의 자세가 있으면 그 자세에서 옮겨 간다 */
    const sendHand = (isRight: boolean, point: IPoint, elbow: "down" | "out", k: number) => {
      const hand = bendTo(isRight, point.x, point.y, elbow, channels.bend.p, ARM_REACH, channels.turn.p + channels.twist.p);
      const [arm, reach, fold] = isRight ? (["armR", "reachR", "foldR"] as const) : (["armL", "reachL", "foldL"] as const);
      target[arm] += (hand.angle - target[arm]) * k;
      target[reach] += (hand.reach - target[reach]) * k;
      target[fold] += (hand.fold - target[fold]) * k;
    };
    /** 상대 쪽 팔을 뻗는다 */
    const reachTo = (point: IPoint, k: number) => sendHand(side > 0, point, "down", k);
    /** 상대 쪽 손을 가슴 앞으로 접어 올렸다가 펴고, 내릴 때도 접는다. 곧은 팔로 들고 내리면 상대의 몸과 얼굴을 휘젓는다 */
    const unfoldTo = (point: IPoint, k: number, [from, to, back, end]: readonly [number, number, number, number]) => {
      const chest: IPoint = { x: 100 + side * 20, y: M.ys + 16 };
      const unfold = track(t, [[from, 0], [to, 1], [back, 1], [end, 0]]);
      reachTo({ x: chest.x + (point.x - chest.x) * unfold, y: chest.y + (point.y - chest.y) * unfold }, k);
    };
    /** 상대의 반대쪽 팔을 내 몸 앞으로 돌려 상대에게 보낸다 */
    const wrapTo = (point: IPoint, k: number) => sendHand(side < 0, point, "out", k);
    /** 앞에 그리는 쪽의 얼굴이 더 크면 상대의 얼굴을 덮지 않게 더 떨어져 선다 */
    const kissApart = (kind: number) => KISS_APART[kind]! + clamp((1 - (isLead ? taller : 1 / taller)) * 34, 0, 9);
    /** 둘이 두 손을 가운데에서 맞잡는다. near는 다가선 정도다 */
    const holdHands = (near: number, k: number) => {
      // 두 사람의 몸에서 같은 자리를 이은 선의 가운데라서, 키가 달라도 둘이 같은 점을 잡는다.
      const [mine, theirs] = [toStage(place, 100, M.yw - 8), mateAt(0, M.yw - 8)];
      const middle = toRest(place, (mine.x + theirs.x) / 2, (mine.y + theirs.y) / 2);
      const y = clamp(middle.y, M.ys + 6, M.yw + 30) + Math.sin(t * 5) * 2 * (1 - near);
      wrapTo({ x: middle.x + side, y: y + 4 }, k);
      reachTo({ x: middle.x + side * 3, y: y - 5 }, k);
    };
    /** 놀 것 쪽의 빈손을 aim에서 (out, down)만큼 떨어진 데로 보낸다. travel이 0이면 내린 손이고 1이면 다 뻗은 손이며, 그 사이는 위로 호를 그린다 */
    const reachOut = (out: number, down: number, travel: number) => {
      if (!aim || isBusy(side > 0)) return;
      const point = toRest(place, aim.x, aim.y);
      const hang = hangOf(side > 0);
      // 앞뒤로 겹쳐 서 있으면 손이 제 가슴에 얹히지 않게 옆으로 빼고, 물에 잠겨서 놀 것이 높아도 손을 흔드는 것처럼 보이지 않게 어깨 밑에 둔다.
      const to = { x: 100 + side * (Math.max(AIM_OUT, side * (point.x - 100)) + out), y: Math.max(M.ys + 12, point.y) + down };
      const arc = 12 * Math.sin(Math.PI * clamp(travel, 0, 1));
      putHand(side > 0, { x: hang.x + (to.x - hang.x) * travel, y: hang.y + (to.y - hang.y) * travel - arc }, 1);
    };
    if (act.show) {
      act.t = act.show.step(t, dt, world);
      if (name === "listen") target.sit = 1;
      if (name === "sit") {
        target.sit = 1;
        target.kneel = lift < 0 && lift > FLOOR_LIFT ? 1 : 0;
      }
    } else switch (name) {
      case "wave": {
        const end = seconds - 0.52;
        const raised = track(t, [[0, 0], [0.12, -0.14, easeOut], [0.38, 1, easeBack], [end, 1], [seconds - 0.16, 0]]);
        const on = clamp(raised, 0, 1);
        // 첫 번째를 가장 크게 흔들고 갈수록 줄인다.
        const flap = (u: number) => Math.sin((u - 0.36) * 12.5) * Math.exp(-0.75 * Math.max(0, u - 0.36)) * ease((u - 0.3) / 0.12) * (1 - ease((u - end + 0.06) / 0.16));
        if (holding === "both") {
          // 두 손이 다 차 있으면 든 물건을 좌우로 흔들어 인사한다.
          target.armL = 0.6 * on + 0.5 * flap(t);
          target.armR = 0.6 * on - 0.5 * flap(t);
          target.tilt = 0.08 * flap(t - 0.1);
          leanOn(1, 0.6 * on);
          break;
        }
        const isLeft = isBusy(true) || (side < 0 && !isBusy(false));
        const lean = isLeft ? -1 : 1;
        const [arm, fold, restArm, restFold] = isLeft ? (["armL", "foldL", "armR", "foldR"] as const) : (["armR", "foldR", "armL", "foldL"] as const);
        // 팔꿈치가 먼저 가고 아래팔이 한 박자 늦게 끌려와서 손이 호를 그린다.
        tempo[arm] = [4.4, 0.7];
        tempo[fold] = [6, 0.62];
        target[arm] = 1.22 * raised + 0.12 * flap(t);
        target[fold] = 1.35 * ease((t - 0.1) / 0.18) * (1 - ease((t - end - 0.16) / 0.2)) + 0.6 * flap(t - 0.07);
        target[restArm] = 0.1 * on;
        target[restFold] = 0.25 * on;
        const settled = ease(t / 0.34) * ease(left / 0.4);
        target.turn = lean * 0.26 * settled;
        leanOn(lean > 0 ? -1 : 1, 0.85 * settled);
        target.tilt = lean * (0.05 * on + 0.025 * flap(t - 0.14));
        target.pitch = -0.08 * on;
        target.stretch = -0.03 * Math.max(0, -raised) * 7 + 0.02 * on;
        target.sway += lean * 0.008 * flap(t - 0.05);
        break;
      }
      case "hop": {
        // 웅크렸다 발끝으로 밀고, 꼭대기에서 무릎을 접고, 내려앉을 때 가장 낮아졌다가 천천히 일어난다.
        const [leap, air] = [0.19, 0.44];
        const landed = leap + air;
        tempo.stretch = LEAP_TEMPO;
        tempo.crouch = [5, 0.9];
        const coil = track(t, [[0, 0], [leap - 0.03, 1], [leap + 0.06, 0]]);
        const thud = track(t, [[landed - 0.02, 0], [landed + 0.07, 1, easeOut], [landed + 0.3, 0]]);
        target.crouch = 14 * coil + 10 * thud;
        target.stretch -= 0.03 * coil;
        if (passed(leap, dt)) jumpTo({ x, ground, lift: 0 }, 25, air, () => absorb(0.7));
        const tuck = Math.sin(clamp((t - leap - 0.04) / (air - 0.06), 0, 1) * Math.PI);
        target[side > 0 ? "legRy" : "legLy"] = -15 * tuck;
        target[side > 0 ? "legLy" : "legRy"] = -8 * tuck;
        // 팔은 웅크릴 때 뒤로 뺐다가 치켜올리고, 몸이 내려앉은 뒤에 늦게 떨어진다. 한쪽이 조금 늦다.
        // 상대가 곁에 붙어 서 있으면 그쪽 손은 가슴 앞으로 접어서 상대 얼굴에 닿지 않게 한다.
        const swing = (u: number) => track(u, [[0, 0], [leap - 0.03, -1], [leap + 0.17, 1, easeOut], [landed, 0.85], [landed + 0.26, 0]]);
        const [out, bent] = variant === HOP_BESIDE ? [0.42, -2.5] : [0.5, 2.05];
        for (const [arm, fold, late, most, turned] of [[nearArm, nearFold, 0, out, bent], [farArm, farFold, 0.05, 0.43, 1.76]] as const) {
          const up = swing(t - late);
          target[arm] = up < 0 ? -0.14 * up : most * up;
          target[fold] = up < 0 ? 0.5 * up : turned * up;
        }
        target.turn = side * 0.2 * ease(t / 0.2) * ease(left / 0.25);
        target.pitch = 0.16 * coil - 0.2 * tuck + 0.2 * thud;
        target.tilt = side * 0.06 * tuck;
        break;
      }
      case "cheer": {
        const kind = variant % CHEER_VARIANTS;
        const leaps = CHEER_LEAPS[kind]!;
        tempo.stretch = LEAP_TEMPO;
        tempo.crouch = [5.5, 0.9];
        for (const { at: leap, height, seconds: air } of leaps) {
          const coil = track(t, [[leap - 0.17, 0], [leap - 0.03, 1], [leap + 0.05, 0]]);
          const thud = track(t, [[leap + air - 0.02, 0], [leap + air + 0.07, 1, easeOut], [leap + air + 0.26, 0]]);
          target.crouch = Math.max(target.crouch, (5 + height * 0.35) * coil, height * 0.36 * thud);
          target.pitch += 0.14 * coil + 0.12 * thud;
          const tuck = Math.sin(clamp((t - leap - 0.04) / (air - 0.06), 0, 1) * Math.PI);
          if (tuck > 0) {
            target.legLy = -height * 0.55 * tuck;
            target.legRy = -height * 0.3 * tuck;
            if (side > 0) [target.legLy, target.legRy] = [target.legRy, target.legLy];
          }
          target.pitch -= 0.16 * tuck;
          if (passed(leap, dt)) jumpTo({ x, ground, lift: 0 }, height, air, () => absorb(height / 36));
        }
        const out = ease(left / 0.34);
        if (kind === 0) {
          // 두 팔을 벌려 들고 뛰고, 내려앉으며 팔꿈치를 접었다가 반대쪽 팔을 더 높이 든다.
          const up = (u: number) => track(u, [[0, 0], [0.16, -0.06], [0.38, 1, easeOut], [0.6, 1], [0.82, 0.5], [1.02, 1, easeOut], [seconds - 0.42, 0.95], [seconds - 0.1, 0]]);
          const swap = ease((t - 0.76) / 0.2);
          for (const [arm, fold, late, tall] of [[nearArm, nearFold, 0, 1 - swap], [farArm, farFold, 0.06, swap]] as const) {
            const raised = up(t - late);
            target[arm] = (1.95 + 0.45 * tall) * raised;
            target[fold] = (0.75 - 0.5 * tall) * Math.max(0, raised) + 1.1 * (pulse(t - late, 0.1, 0.3) + pulse(t - late, 0.66, 0.34));
          }
          target.tilt = side * (0.07 - 0.14 * swap) * ease((t - 0.25) / 0.2) * out;
          target.sway = side * (0.03 - 0.06 * swap) * ease((t - 0.25) / 0.2) * out;
        } else if (kind === 1) {
          // 한 손 주먹을 하늘로 뻗으며 높이 뛰고, 내려와서 주먹을 두 번 당긴다.
          const raised = track(t, [[0.2, 0], [0.38, 1, easeOut], [0.68, 1], [0.86, 0, easeIn]]);
          const pull = pulse(t, 0.76, 0.24) + 0.7 * pulse(t, 1.02, 0.22);
          const aside = (out: number, y: number): IPoint => ({ x: 100 + side * out, y });
          tempo[nearArm] = tempo[nearFold] = [6, 0.75];
          const fist = alongHand(t, [[0, hangOf(side > 0)], [0.18, aside(28, 78)], [0.38, aside(27, -9)], [0.68, aside(28, -7)], [0.88, aside(28, 82)], [1.01, aside(30, 66)], [1.13, aside(28, 82)], [seconds - 0.36, aside(28, 80)], [seconds - 0.04, hangOf(side > 0)]]);
          putHand(side > 0, fist, 1, { elbow: 0.5 });
          target[side > 0 ? "gripR" : "gripL"] = ease((t - 0.08) / 0.1) * out;
          target[side > 0 ? "gripL" : "gripR"] = ease((t - 0.14) / 0.1) * out;
          const guard = track(t, [[0.1, 0], [0.36, 1], [seconds - 0.4, 1], [seconds - 0.08, 0]]);
          putHand(side < 0, { x: 100 - side * 19, y: 92 + 3 * pulse(t, 0.78, 0.2) }, guard, { elbow: 0.45 });
          target.turn = side * 0.3 * ease((t - 0.1) / 0.25) * out;
          target.tilt = side * 0.08 * raised * out - side * 0.05 * pull;
          target.bend = -side * 2.5 * raised * out;
          target.crouch = Math.max(target.crouch, 5 * pull);
        } else {
          // 두 주먹을 턱 옆에 모으고 잘게 깡충거리다가 마지막에 활짝 편다.
          const open = track(t, [[0.84, 0], [1.06, 1, easeOut], [seconds - 0.38, 1], [seconds - 0.06, 0]]);
          const gather = ease((t - 0.02) / 0.18) * (1 - ease((t - 0.84) / 0.1));
          const rock = Math.sin((t - 0.16) * Math.PI / 0.3) * (1 - ease((t - 0.8) / 0.12)) * ease(t / 0.2);
          for (const [isRight, arm, fold, most] of [[false, "armL", "foldL", side > 0 ? 0.9 : 1], [true, "armR", "foldR", side > 0 ? 1 : 0.9]] as const) {
            target[arm] = 2.3 * most * open;
            target[fold] = 0.4 * open;
            putHand(isRight, { x: 100 + (isRight ? 1 : -1) * 17, y: 57 + (isRight ? 1 : -1) * 1.5 * rock }, gather, { elbow: 0.5, layer: gather > 0.5 ? 1 : 0 });
            target[isRight ? "gripR" : "gripL"] = gather;
          }
          target.tilt = 0.09 * rock + side * 0.06 * open;
          target.sway = 0.02 * rock;
          target.turn = side * 0.16 * open;
        }
        break;
      }
      case "show": {
        // 발끝으로 사뿐히 돌아 한쪽 옆과 반대쪽 옆을 차례로 보여 주고, 정면에서 한 손을 내밀어 마무리한다.
        const spinAt = (u: number) => track(u, [[0.04, 0], [0.16, 0.12], [0.5, -0.85], [0.92, -0.85], [1.4, 0.85], [1.82, 0.85], [2.2, 0]]);
        const away = Math.abs(channels.turn.p);
        const flourish = track(t, [[2.0, 0], [2.24, 1, easeBack], [seconds - 0.3, 1], [seconds - 0.04, 0]]);
        tempo.turn = [3.4, 0.95];
        target.turn = side * spinAt(t);
        // 고개가 먼저 돌아가고 어깨가 골반보다 늦게 온다.
        target.yaw = side * 0.55 * (spinAt(t + 0.14) - spinAt(t));
        target.twist = side * 0.16 * (spinAt(t - 0.1) - spinAt(t));
        const pivot = pulse(t, 0.14, 0.4) + pulse(t, 0.9, 0.54) + pulse(t, 1.8, 0.42);
        target.rise = 3 * pivot;
        target.legLy -= 4 * (pulse(t, 0.16, 0.3) + pulse(t, 1.14, 0.3));
        target.legRy -= 4 * (pulse(t, 0.92, 0.3) + pulse(t, 1.84, 0.3));
        target.stretch = 0.02 * pivot;
        // 옷이 가리지 않게 두 손은 자락 옆에 조금 띄운다.
        const skirted = ease((t - 0.06) / 0.28) * (1 - ease((t - seconds + 0.36) / 0.3));
        const sweep = spinAt(t - 0.16);
        putHand(false, { x: 100 - 27 + 3 * side * sweep, y: 121 }, skirted, { elbow: 0.34 });
        putHand(true, { x: 100 + 27 + 3 * side * sweep, y: 121 }, skirted, { elbow: 0.34 });
        target[nearArm] += (0.62 - target[nearArm]) * flourish;
        target[nearFold] += (1.0 - target[nearFold]) * flourish;
        leanOn(side > 0 ? -1 : 1, 0.9 * flourish + 0.45 * ease((away - 0.5) / 0.3));
        target.tilt = side * 0.08 * flourish + Math.sin(t * 2.4) * 0.015;
        if (passed(2.22, dt)) for (const dx of [-34, 32]) world.emit("sparkle", at.x + dx * place.scale, at.y + 62 * place.scale);
        break;
      }
      case "dance": {
        // 골반과 무릎이 박자를 먼저 타고 윗몸, 머리, 팔 순서로 늦게 따라가서 몸이 물결친다. 두 박자마다 몸을 반대로 돌린다.
        const beat = t * Math.PI * 2 * 1.05;
        const start = track(t, [[0, 0], [0.12, -0.35], [0.4, 1, easeBack]]);
        const groove = clamp(start, 0, 1) * clamp(left / 0.25, 0, 1);
        const bounce = Math.abs(Math.sin(beat - 0.3));
        target.sway = Math.sin(beat) * 0.075 * groove;
        target.bend = -Math.sin(beat - 0.5) * 4.5 * groove;
        target.tilt = Math.sin(beat - 1.1) * 0.13 * groove;
        target.stretch = (bounce * 0.04 - 0.01) * groove - 0.03 * Math.max(0, -start);
        // 박자마다 무릎을 굽혔다 편다.
        target.crouch = 6.5 * (1 - bounce) * groove + 8 * Math.max(0, -start);
        tempo.crouch = [6, 0.8];
        target.rise = 1.5 * bounce * groove;
        tempo.turn = [2.2, 0.9];
        target.turn = side * 0.55 * clamp(Math.sin(beat / 2 - 0.2) * 1.8, -1, 1) * groove;
        target.twist = -Math.sin(beat - 0.8) * 0.14 * groove;
        // 노래하거나 단추를 누르던 손이 높이 있을 수 있어서 처음에는 천천히 따라붙는다.
        const fromLast = 3 + 6 * ease(t / 0.4);
        // 굽힌 두 팔을 번갈아 들었다 내린다. 든 손은 어깨 밖으로 나가고 내린 손은 허리께로 온다.
        for (const isRight of [false, true]) {
          const up = (isRight ? -1 : 1) * Math.sin(beat - 1.6);
          const hang = hangOf(isRight);
          const swung: IPoint = { x: 100 + (isRight ? 1 : -1) * (37 + 5 * up), y: 86 - 27 * up };
          moveHand(isRight, { x: hang.x + (swung.x - hang.x) * Math.min(1, groove * 2), y: hang.y + (swung.y - hang.y) * groove }, dt, { elbow: (0.34 + 0.46 * up) * groove, hz: fromLast });
        }
        for (const isRight of [false, true]) {
          const free = Math.max(0, (isRight ? -1 : 1) * Math.sin(beat + 0.3)) * groove;
          target[isRight ? "legRy" : "legLy"] = -11 * free;
          target[isRight ? "legRx" : "legLx"] = (isRight ? 1 : -1) * (2.5 - 5 * free) * groove;
        }
        target.kneeL = -0.6;
        target.kneeR = 0.6;
        if (every(0.75, dt)) world.emit("note", at.x + (world.random() - 0.5) * 76 * place.scale, at.y + 8);
        break;
      }
      case "yawn": {
        // 길게 들이쉬는 동안 어깨가 솟고 고개가 젖혀진다. 한 손은 입을 가리고 한 손만 뻗어서 만세와 다르다. 툭 내쉰 뒤 입맛을 다시며 졸음을 턴다.
        const [full, sighed] = [1.25, 2.0];
        const inhale = track(t, [[0.08, 0], [0.5, 0.5], [full, 1], [1.6, 1], [sighed - 0.06, 0, easeIn]]);
        const exhale = track(t, [[1.64, 0], [sighed, 1, easeOut], [2.5, 0.5], [seconds, 0]]);
        const stretching = track(t, [[0.16, 0], [0.34, -0.05], [1.1, 1], [1.62, 1.04], [sighed + 0.02, 0, easeIn]]);
        const smack = pulse(t, sighed + 0.16, 0.24) + 0.7 * pulse(t, sighed + 0.44, 0.24);
        tempo[nearArm] = tempo[nearFold] = [2.6, 0.85];
        // 팔꿈치부터 들고 아래팔이 늦게 펴진다. 다 뻗고 나서 부르르 떤다.
        target[nearArm] = 2.35 * stretching + Math.sin(t * 24) * 0.02 * ease((t - 1.1) / 0.1) * inhale;
        target[nearFold] = 1.5 * pulse(t, 0.2, 1.0) + 0.3 * Math.max(0, stretching);
        target[side > 0 ? "gripR" : "gripL"] = ease((stretching - 0.5) / 0.4);
        const over: IPoint = { x: 100 - side * 5, y: MOUTH_Y + 7.5 + pose.headY };
        const chest: IPoint = { x: 100 - side * 9, y: 84 };
        const covering = alongHand(t, [[0.08, hangOf(side < 0)], [0.28, chest], [0.5, over], [1.78, over], [sighed + 0.14, chest], [sighed + 0.3, chest], [seconds - 0.3, hangOf(side < 0)]]);
        putHand(side < 0, covering, 1, { elbow: 0.25, layer: t > 0.3 && t < sighed ? 1 : 0 });
        target.stretch = 0.075 * inhale - 0.04 * exhale;
        target.bow = 5 * exhale;
        target.crouch = 4 * exhale;
        target.rise = 2 * inhale;
        target.pitch = -0.55 * inhale + 0.4 * exhale;
        target.headY = -1 * inhale + 1.5 * exhale;
        // 뻗는 쪽 옆구리가 늘어나게 반대로 휜다.
        target.bend = -side * 3.5 * Math.max(0, stretching);
        target.sway = side * 0.03 * Math.max(0, stretching) + Math.sin(t * 2.2) * 0.008;
        target.tilt = -side * 0.07 * inhale - side * 0.1 * track(t, [[sighed, 0], [sighed + 0.35, 1], [seconds - 0.4, 1], [seconds - 0.1, 0]]);
        target.turn = -side * 0.1 * inhale;
        target.mouth = 0.3 + inhale + 0.45 * smack;
        if (t > 0.9 && t < sighed + 0.34) shut = true;
        break;
      }
      case "look": {
        // 눈과 고개가 먼저 돌고 어깨와 골반이 한 박자씩 늦게 따라간다. 한쪽을 살핀 뒤 고개를 낮췄다가 반대쪽으로 넘어가서, 그때는 손을 이마에 대고 멀리 본다.
        const end = seconds - 0.38;
        const cross = end * 0.42;
        const turnAt = (u: number) => track(u, [[0, 0], [0.08, -0.1], [0.34, 1, easeOut], [cross, 1], [cross + 0.34, -1], [end - 0.12, -1], [end + 0.28, 0]]);
        const [head, chest, hips] = [turnAt(t), turnAt(t - 0.1), turnAt(t - 0.17)];
        const dip = pulse(t, cross - 0.04, 0.42);
        const peer = track(t, [[cross + 0.14, 0], [cross + 0.44, 1, easeOut], [end - 0.08, 1], [end + 0.22, 0]]);
        tempo.yaw = [3.2, 0.85];
        target.yaw = side * (0.75 * (head - hips) + 0.34 * head);
        target.turn = side * 0.72 * hips;
        target.twist = side * 0.2 * (chest - hips);
        target.pitch = -0.18 * Math.abs(head) + 0.3 * dip;
        target.bend = side * 2.2 * chest;
        target.tilt = side * 0.035 * chest;
        // 멀리 보려고 발돋움하고 목을 뺀다.
        target.rise = 2 * Math.abs(hips) * (1 - dip) + 1.5 * peer;
        target.headY = -1.2 * peer;
        target.stretch = 0.02 * Math.abs(chest) - 0.025 * dip;
        target.sway = side * 0.02 * hips + Math.sin(t * 2.3) * 0.006;
        target[side > 0 ? "legRx" : "legLx"] += side * 4 * Math.max(0, hips);
        target[side > 0 ? "legLx" : "legRx"] -= side * 4 * Math.max(0, -hips);
        const loose = turnAt(t - 0.26);
        target.armL = 0.1 * Math.abs(loose);
        target.armR = 0.1 * Math.abs(loose);
        // 왼쪽을 볼 때는 오른손이 화면 쪽에 있다.
        const visorHang = hangOf(side > 0);
        // 팔꿈치를 굽힌 채 올리고 내린다. 곧게 들면 옆으로 팔을 벌린 것처럼 보인다.
        const curled: IPoint = { x: 100 + side * 43, y: 92 };
        const beside: IPoint = { x: 100 + side * 41, y: 58 };
        const brow: IPoint = { x: 100 - side * 5, y: M.ecy - 14 + pose.headY };
        const visor = alongHand(t, [[cross - 0.12, visorHang], [cross + 0.06, curled, easeOut], [cross + 0.22, beside], [cross + 0.44, brow], [end - 0.06, brow], [end + 0.12, beside], [end + 0.24, curled], [seconds - 0.02, visorHang]]);
        if (t > cross - 0.12) moveHand(side > 0, visor, dt, { elbow: 1.3 * peer + 0.1, layer: peer > 0.5 ? 1 : 0, hz: 11 });
        break;
      }
      case "hungry": {
        // 배가 울리면 허리를 접으며 움찔하고, 배를 내려다보며 한 손은 배를 감싸고 한 손은 문지르다가 한숨을 쉰다.
        const GROWL = 0.5;
        const out = clamp(left / 0.3, 0, 1);
        const droop = track(t, [[0, 0], [0.3, 0.64], [GROWL, 0.6], [GROWL + 0.24, 1, easeOut]]) * out;
        const fold = track(t, [[GROWL, 0], [GROWL + 0.16, 1, easeOut], [GROWL + 0.5, 0.62]]) * out;
        const hands = (u: number) => track(u, [[GROWL + 0.08, 0], [GROWL + 0.34, 1, easeBack]]) * out;
        const sigh = seconds - 1.1;
        const inhale = pulse(t, sigh, 0.46);
        const exhale = track(t, [[sigh + 0.3, 0], [sigh + 0.56, 1, easeOut]]) * out;
        target.pitch = 0.55 * droop - 0.3 * inhale + 0.1 * exhale;
        target.headY = 1.4 * droop + 1.2 * exhale;
        target.bow = 7 * fold - 3 * inhale + 2.5 * exhale;
        target.crouch = 7 * fold - 2 * inhale;
        // 두 무릎이 안으로 모인다.
        target.kneeL += 0.6 * fold;
        target.kneeR -= 0.6 * fold;
        target.turn = side * 0.24 * fold;
        target.tilt = side * (0.04 * droop + 0.05 * exhale);
        target.stretch = -0.02 * droop + 0.035 * inhale - 0.025 * exhale + Math.sin(t * 9) * 0.008 * droop;
        target.sway = Math.sin(t * 2.6) * 0.016 * droop;
        target.bend = side * 1.5 * fold;
        const rub = (t - GROWL) * 6.5;
        // 감싼 손이 먼저 오고, 문지르는 손이 그 위에서 원을 그린다.
        putHand(side < 0, { x: 100 - side * 4, y: M.yw + 12 }, hands(t), { elbow: 0.36 });
        putHand(side > 0, { x: 100 + side * (4 + 2 * Math.cos(rub)), y: M.yw + 7 + 3 * Math.sin(rub) }, hands(t - 0.07), { elbow: 0.42 });
        target.mouth = 1 + 0.4 * pulse(t, sigh + 0.28, 0.4);
        if (passed(GROWL, dt)) {
          world.say("꼬르륵…");
          channels.stretch.v -= 0.5;
        }
        break;
      }
      case "sulk": {
        // 흥 하고 고개부터 돌리고, 몸이 등을 보이듯 뒤따라 돌아서며 팔짱을 낀다. 발을 한 번 구른 뒤 고개만 슬쩍 돌아봤다가 다시 홱 돌린다.
        const out = ease(left / 0.4);
        const away = (u: number) => track(u, [[0, 0], [0.1, -0.1], [0.34, 1, easeOut]]);
        const peek = track(t, [[seconds - 1.45, 0], [seconds - 1.2, 1], [seconds - 0.84, 1], [seconds - 0.68, 0, easeOut]]);
        const [head, body, arms] = [away(t) * out, away(t - 0.12) * out, ease((t - 0.3) / 0.26) * ease(left / 0.34)];
        const stomp = pulse(t, 0.74, 0.26);
        tempo.yaw = [3.6, 0.85];
        tempo.turn = [3, 0.9];
        target.turn = -side * (0.9 - 0.3 * peek) * body;
        target.yaw = -side * (0.7 * (head - body) + 0.15 * head) + side * 1.25 * peek;
        // 턱을 치켜들었다가, 돌아볼 때는 숙여서 눈만 올려다본다.
        target.pitch = -0.26 * head + 0.34 * peek - 0.12 * pulse(t, seconds - 0.72, 0.3);
        target.tilt = -side * 0.05 * body + side * 0.06 * peek;
        target.bend = side * 2.5 * body;
        target.sway = -side * 0.025 * body + Math.sin(t * 2.4) * 0.006 * body;
        target.bow = 2 * body - 2.5 * pulse(t, 0.5, 0.5);
        const [front, frontY] = side > 0 ? (["legLx", "legLy"] as const) : (["legRx", "legRy"] as const);
        target[front] = -side * 5 * body;
        target[frontY] = -11 * stomp * out;
        // 팔짱. 가까운 팔이 가슴을 가로지르고 먼 팔은 팔꿈치만 몸 앞으로 내밀어야 어깨 뒤로 솟지 않는다.
        const huff = 2 * stomp + 1.5 * pulse(t, seconds - 0.72, 0.3);
        putHand(side > 0, { x: 100 - side * 13, y: 89 - huff }, arms, { layer: 1 });
        putHand(side < 0, { x: 100 + side * 6, y: 97 - huff }, arms, { elbow: 0.3 });
        if (passed(0.87, dt)) channels.stretch.v -= 0.6;
        break;
      }
      case "admire": {
        // 고개가 먼저 가고 몸을 돌려 허리를 숙이며 들여다본다. 두 손을 가슴 앞에 모으고 발끝으로 들썩인다.
        const out = ease(left / 0.34);
        const head = track(t, [[0, 0], [0.08, -0.1], [0.3, 1, easeOut]]) * out;
        const body = track(t, [[0.12, 0], [0.48, 1]]) * out;
        const arms = track(t, [[0.34, 0], [0.66, 1, easeBack]]) * out;
        const lean = track(t, [[0.3, 0], [0.72, 1, easeBack], [seconds * 0.56, 1], [seconds * 0.56 + 0.3, 0.35], [seconds - 0.5, 0.8]]) * out;
        const bob = t > 0.8 ? Math.max(0, Math.sin((t - 0.8) * 7)) * body : 0;
        tempo.yaw = [3.2, 0.85];
        target.turn = side * 0.82 * body;
        target.yaw = side * (0.7 * (head - body) + 0.12 * head);
        target.pitch = 0.16 * lean;
        target.bow = 9 * lean;
        target.bend = 5 * side * lean;
        target.sway = 0.035 * side * lean;
        target.rise = 1.8 * bob;
        target.stretch = 0.012 * body + 0.02 * bob;
        // 이쪽저쪽으로 고개를 갸웃한다.
        target.tilt = side * (0.05 * lean + Math.sin((t - 0.5) * 3.4) * 0.07 * body);
        stepToward(side, 7, t, 0.2, Math.max(0.7, seconds - 0.1));
        // 팔꿈치를 뒤로 높이 빼면 아래팔이 위팔에 겹쳐 짧은 막대처럼 보인다.
        putHand(side < 0, { x: 100 + side * 19, y: 87 - 2.5 * bob }, arms, { elbow: side * ADMIRE_ELBOW });
        putHand(side > 0, { x: 100 + side * 21, y: 84 - 2.5 * bob }, arms, { elbow: -side * ADMIRE_ELBOW });
        if (passed(Math.min(0.9, seconds * 0.6), dt)) world.emit(world.random() < 0.5 ? "heart" : "sparkle", at.x + side * (M.a + 12) * place.scale, at.y + 10 * place.scale);
        break;
      }
      case "sit": {
        const isOnFloor = lift < 0 && lift > FLOOR_LIFT;
        target.sit = 1;
        target.kneel = isOnFloor ? 1 : 0;
        // 앉은 충격이 가라앉으면 가끔 다리를 흔들고 옆을 둘러본다. 흔들다 쉬어서 시계추처럼 보이지 않게 한다.
        const settled = ease((t - 0.3) / 0.5) * ease(left / 0.3);
        const idle = ease(Math.sin(t * 0.9 - 0.9) * 1.6) * settled;
        const glance = (track(t % 7.4, [[1.6, 0], [2.0, 1], [3.1, 1], [3.5, 0], [4.9, 0], [5.3, -0.8], [6.2, -0.8], [6.7, 0]]) as number) * settled;
        const sink = pulse(t, 0, 0.34);
        target.bow = 2.5 * (1 - ease(t / 0.45)) + 1.5 * sink;
        target.headY = 1.4 * pulse(t, 0.06, 0.36);
        target.stretch = -0.03;
        const kick = Math.sin(t * 5.2);
        target.legLy = isOnFloor ? 0 : Math.max(-0.35, kick) * 3.4 * idle;
        target.legRy = isOnFloor ? 0 : Math.max(-0.35, -kick) * 3 * idle;
        target.turn = side * 0.3 * track(t % 7.4, [[1.72, 0], [2.14, 1], [3.1, 1], [3.6, 0], [5.02, 0], [5.44, -0.8], [6.2, -0.8], [6.8, 0]]) * settled;
        target.yaw = side * 0.35 * glance;
        target.sway = Math.sin(t * 1.3) * 0.014 * settled;
        target.bend = Math.sin(t * 1.3 - 0.6) * 1.4 * settled;
        target.tilt = Math.sin(t * 1.3 - 1.2) * 0.04 * settled;
        if (holding !== "both") for (const isRight of [false, true]) putHand(isRight, lapOf(isRight), 1, LAP_WAY);
        break;
      }
      case "land": {
        // 무릎과 허리로 받으며 팔을 벌려 균형을 잡고, 팔은 몸이 일어선 뒤에 늦게 내린다. 어지러운 채로 떨어졌으면 더 오래 버티다가 고개를 턴다.
        const isRough = seconds > ACT_SECONDS.land;
        const hold = isRough ? 0.3 : 0.04;
        const down = track(t, [[0, 1], [hold, 1], [hold + 0.4, 0]]);
        const balance = track(t - 0.05, [[0, 0], [0.09, 1, easeOut], [hold + 0.1, 0.9], [hold + 0.44, 0]]);
        tempo.stretch = LEAP_TEMPO;
        tempo.crouch = [6, 0.8];
        tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [5, 0.75];
        target.stretch = -0.03 * down;
        target.crouch = (isRough ? 19 : 15) * down;
        target.bow = (isRough ? 7 : 4) * down;
        target.pitch = 0.22 * down;
        target[nearArm] = 0.5 * balance;
        target[farArm] = 0.36 * balance;
        target[nearFold] = 0.85 * balance;
        target[farFold] = 1.05 * balance;
        target.legLx = -7 * down;
        target.legRx = 7 * down;
        target.sway = side * 0.02 * balance;
        if (isRough) {
          const shake = ease((t - 0.62) / 0.08) * (1 - ease((t - 1.0) / 0.2));
          tempo.yaw = [7, 0.8];
          target.yaw = Math.sin((t - 0.62) * 21) * 0.6 * shake;
          target.tilt = Math.sin((t - 0.62) * 21 - 0.9) * 0.07 * shake;
        }
        break;
      }
      case "eat": {
        const chew = [0.42, 0.78, 1.12, 1.46, 1.72].filter(at => at < seconds - 0.45);
        for (const [i, when] of chew.entries())
          if (passed(when, dt)) {
            bites = i + 1;
            channels.headY.v += 14;
            channels.stretch.v -= 0.7;
            const from = mouth();
            for (let n = 0; n < 4; n++) world.emit("crumb", from.x + (n - 1.5) * 3 * place.scale, from.y + 5 * place.scale, { vx: (world.random() - 0.5) * 110 * place.scale, vy: -15 - world.random() * 30, size: 0.85 * place.scale });
          }
        // 마지막 한 입은 들어 올려 입에 넣는다. 제자리에서 줄기만 하면 먹던 것이 그냥 사라진다.
        const last = track(t, [[seconds - 0.46, 0], [seconds - 0.2, 1, easeIn]]);
        // 베어 물기 직전에 입을 크게 벌리고, 그 사이에는 오물오물 씹는다.
        const next = chew.find(at => at > t);
        target.mouth = (next !== undefined && next - t < 0.15) || (last > 0 && last < 1) ? 1.2 : 0.5 + Math.sin(t * 22) * 0.2;
        target.pitch = 0.28 * fade;
        target.tilt = Math.sin(t * 8.5) * 0.035;
        // 씹는 박자에 몸도 조금씩 들썩인다.
        target.sway = Math.sin(t * 4.25) * 0.028 * fade;
        target.stretch = Math.sin(t * 8.5) * 0.012 * fade;
        if (last > 0) {
          tempo.itemScale = [8, 1];
          tempo.armL = tempo.armR = [5, 0.8];
          target.itemScale = 1 - last;
          target.armL = target.armR = 1.4 * last;
        }
        target.legLy = Math.max(0, Math.sin(t * 9)) * -4;
        target.legRy = Math.max(0, -Math.sin(t * 9)) * -4;
        if (passed(seconds - 0.2, dt)) channels.headY.v += 11;
        if (passed(seconds - 0.3, dt)) for (const dx of [-32, 30]) world.emit("sparkle", at.x + dx * place.scale, at.y + 24 * place.scale);
        break;
      }
      case "love": {
        // 두 손을 가슴에 모았다가 머리 위에서 맞대어 큰 하트를 그리고, 좌우로 몸을 기울인 뒤 가슴으로 거둔다.
        const end = seconds - 0.66;
        const on = track(t, [[0.4, 0], [0.78, 1], [end, 1], [end + 0.3, 0]]);
        const rock = Math.sin((t - 0.78) * 4.4);
        const beat = (t - 0.78) % 0.72;
        const thump = t > 0.78 ? (pulse(beat, 0, 0.2) + 0.6 * pulse(beat, 0.2, 0.2)) * on : 0;
        tempo.stretch = [4.4, 0.5];
        tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [5, 0.85];
        for (const isRight of [false, true]) {
          const out = isRight ? 1 : -1;
          // 한 손이 조금 늦다.
          const u = t - (isRight === side > 0 ? 0 : 0.05);
          // 가슴 가운데에 모으면 팔을 올릴 때 아래팔이 팔꿈치를 크게 돌아야 해서, 빗장뼈께에 모은다.
          const chest: IPoint = { x: 100 + out * 15, y: 59 + 1.5 * out * side };
          const beside: IPoint = { x: 100 + out * 38, y: 34 };
          const over: IPoint = { x: 100 + out * 3, y: CROWN - 1 - 2 * thump };
          const hand = alongHand(u, [[0, hangOf(isRight)], [0.26, chest], [0.4, chest], [0.58, beside], [0.78, over], [end, over], [end + 0.18, beside], [end + 0.38, chest], [end + 0.46, chest], [seconds, hangOf(isRight)]]);
          const elbow = track(u, [[0, 0.2], [0.26, 0.42], [0.4, 0.42], [0.6, 1.1], [0.78, 1.42], [end, 1.42], [end + 0.18, 1.1], [end + 0.38, 0.42], [seconds, 0.1]]) - 0.06 * out * rock * on;
          putHand(isRight, hand, 1, { elbow, layer: u > 0.55 && u < end + 0.2 ? 1 : 0 });
        }
        target.crouch = 7 * pulse(t, 0.1, 0.4) + 2.5 * (1 - Math.abs(rock)) * on;
        target.stretch = 0.02 * on + 0.02 * thump;
        target.rise = 2 * thump;
        target.pitch = 0.2 * pulse(t, 0.06, 0.44) - 0.06 * on;
        target.tilt = 0.1 * Math.sin((t - 0.78) * 4.4 - 0.6) * on;
        target.sway = 0.045 * rock * on;
        target.bend = -3 * Math.sin((t - 0.78) * 4.4 - 0.4) * on;
        target[rock > 0 ? "legLy" : "legRy"] = -5 * Math.abs(rock) * on;
        target[rock > 0 ? "legLx" : "legRx"] = (rock > 0 ? -1 : 1) * 3 * Math.abs(rock) * on;
        if (on > 0.9 && every(0.24, dt)) {
          // 팔로 그린 하트의 양옆으로 퍼져서 얼굴과 팔을 가리지 않는다.
          const out = world.random() < 0.5 ? -1 : 1;
          world.emit("heart", at.x + out * 30 * place.scale, at.y + 4 * place.scale, { vx: out * (40 + world.random() * 70), vy: -90 - world.random() * 70, size: 0.7 + world.random() * 0.6 });
        }
        break;
      }
      case "stroll":
        // 걸음이 stride에서 다 정해진다.
        break;
      case "embrace": {
        const kind = variant % DUET_VARIANTS.embrace;
        // 받는 쪽은 한 박자 늦게 따라 해서 둘이 거울처럼 움직이지 않는다.
        const u = t - (isLead ? 0 : 0.08);
        /** 상대의 목과 어깨를 감는 쪽. 아니면 허리와 등을 감는다 */
        const isHigh = kind === 0 ? (Math.abs(taller - 1) > SAME_HEIGHT ? taller < 1 : !isLead) : kind === 1 ? !isLead : isLead;
        const facing = track(t, [[0, 0], [0.16, 1, easeOut], [seconds - 0.3, 1], [seconds - 0.05, 0]]);
        const held = track(u, [[HUG_AT - 0.1, 0], [HUG_AT + 0.1, 1, easeOut], [HUG_END - 0.04, 1], [HUG_END + 0.22, 0]]);
        const near = track(t, [[HUG_AT - 0.2, 0], [HUG_AT, 1], [HUG_END, 1], [HUG_END + 0.3, 0]]);
        const squeeze = held * (pulse(u, HUG_AT + 0.06, 0.7) + 0.7 * pulse(u, HUG_END - 0.72, 0.6));
        isClasping = true;
        tempo.turn = [3.4, 0.95];
        tempo.stretch = [4.2, 0.5];
        tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [5, 0.85];
        target.turn = side * 0.9 * facing;
        treadTo(HUG_APART, [0.1, HUG_AT, HUG_END + 0.06, HUG_END + 0.56]);
        meetAt(M.ys, M.ys, near * HUG_LEVEL);

        // 상대 쪽 팔은 내밀고 반대쪽 팔은 바깥으로 벌렸다가, 닿을 때 크게 휘둘러 등을 감는다. 풀 때는 손이 등에서 팔로 미끄러져 내려온다.
        const open = track(u, [[0, 0], [0.09, -0.15], [0.32, 1, easeOut]]) * (1 - ease((t - HUG_END) / 0.2));
        const wound = track(u, [[HUG_AT - 0.26, 0], [HUG_AT + 0.04, 1]]);
        const given = 1 - ease((t - HUG_END - 0.22) / 0.3);
        const around = (inward: number, y: number): IPoint => {
          const point = onMate(inward, y);
          return { x: point.x, y: clamp(point.y, M.ys - 10, M.yw + 14) };
        };
        // 안고 있는 동안 한 사람은 등을 토닥이고 한 사람은 쓸어 준다.
        const since = t - HUG_AT - 0.55;
        const pat = since > 0 ? held * (isHigh ? 2.6 * Math.max(0, Math.sin(since * 9)) : 0) : 0;
        const rub = since > 0 && !isHigh ? held * 3 * Math.sin(since * 4.4) : 0;
        const slid = ease((t - HUG_END) / 0.24);
        const slide = (to: IPoint): IPoint => {
          const arm = around(5, M.yw - 6);
          return { x: to.x + (arm.x - to.x) * slid, y: to.y + (arm.y - to.y) * slid };
        };
        target[farArm] = (isHigh ? 0.85 : 0.7) * open;
        target[farFold] = 0.35 * open;
        wrapTo(slide(isHigh ? around(-7 + pat, M.ys + 15) : around(-8, M.yw + 5 + rub)), wound * given);
        reachTo({ x: 100 + side * 45, y: isHigh ? M.ys + 4 : M.ys + 14 }, Math.max(0, open));
        reachTo(slide(isHigh ? around(-11, M.ys + 20) : around(-11, M.yw - 8)), wound * given);

        // 앞에 선 쪽은 상대의 어깨에 얼굴을 기대고, 뒤에 선 쪽은 그 머리 위로 볼을 댄다.
        // 키가 비슷하면 뒤에 선 쪽이 고개를 비켜야 얼굴이 보이고, 차이가 크면 그대로 내려다본다.
        const close = held * clamp(1 - Math.abs(Math.log(taller)) / CHEST_APART, 0, 1);
        target.headTurn = -side * (isFront ? 0.5 * held : 0.35 * held + 0.4 * close);
        target.tilt = side * (isFront ? 0.13 * held : 0.15 * held - 0.1 * close);
        target.headX = isFront ? -side * 2 * close : -side * 11 * close;
        target.headY = (isFront ? 2.5 + 2.5 * close : -2 * close) * held + 0.8 * squeeze;
        target.pitch = (isFront ? 0.2 : 0.4) * held;
        if (isFront) {
          target.crouch += 10 * close;
          target.bow += 8 * close;
        }
        target.bend = side * (-2 * pulse(u, 0, 0.3) + 1 * near + squeeze);
        target.stretch = 0.02 * open * (1 - held) - 0.035 * squeeze;
        tuck = side * ease(near * 1.6);
        // 꼭 안은 채 둘이 같은 쪽으로 천천히 흔들린다.
        target.sway = (Math.sin((t - HUG_AT) * 2.5) * 0.035 + side * 0.015) * held;
        if (passed(HUG_AT, dt)) {
          channels.stretch.v -= 0.7;
          channels.sway.v += side * 0.35;
          world.haptic("medium");
          if (isLead) world.sound?.("cuddle");
          if (isLead) for (const out of [-1, 1]) world.emit("heart", at.x + side * (between / 2) * place.scale, at.y + 10 * place.scale, { vx: out * 90, vy: -150, size: 1 });
        }
        if (isLead && held > 0.5 && every(0.45, dt)) world.emit("heart", at.x + side * (between / 2 + (world.random() - 0.5) * 50) * place.scale, at.y - 14 * place.scale, { size: 0.7 + world.random() * 0.5 });
        if (kind === 1) {
          // 청한 쪽이 무릎을 굽혀 힘을 모았다가 허리를 젖히며 번쩍 들어 올리고, 좌우로 흔든 뒤 내려놓는다.
          const dip = pulse(t, 0.84, 0.34);
          const up = track(t, [[1.04, 0], [1.32, 1, easeBack], [1.98, 1], [HUG_DOWN, 0, easeIn]]);
          const swing = Math.sin((t - 1.3) * 6.5) * clamp(up, 0, 1);
          tempo.crouch = [5, 0.85];
          tempo.rise = [6, 0.8];
          target.sway = (isLead ? -side : side) * 0.085 * up + 0.05 * swing;
          if (isLead) {
            if (passed(HUG_DOWN, dt)) world.sound?.("thud", { loudness: 0.35 });
            target.crouch = target.crouch * (1 - up) + 13 * dip + 7 * pulse(t, HUG_DOWN - 0.1, 0.34);
            target.headTurn *= 1 - 0.5 * up;
            break;
          }
          // 작은 쪽을 들면 얼굴이 마주 보이는 데까지 올리고, 큰 쪽을 들면 발만 겨우 뜬다.
          const height = HUG_LIFT * (taller > 1 ? 1 + (taller - 1) * 3 : taller * taller) * up;
          target.rise = target.rise * (1 - up) + height;
          target.bow *= 1 - up;
          target.crouch = target.crouch * (1 - up) + 4 * dip;
          // 들린 다리는 무릎을 뒤로 접고 번갈아 까딱인다.
          soles = soles!.map((sole, i) => ({ out: sole.out - side * (9 + 3 * i) * clamp(up, 0, 1) - swing * 4, up: sole.up + height + (9 + 5 * i + 5 * Math.sin(t * 11 + i * Math.PI)) * clamp(up, 0, 1), roll: sole.roll + 0.7 * clamp(up, 0, 1) })) as [ISole, ISole];
          if (passed(HUG_DOWN, dt)) {
            absorb(0.5);
            world.emit("dust", place.x, ground - 4);
          }
          break;
        }
        if (kind === 2) {
          // 청한 쪽이 발을 구르고 뛰어들면 받는 쪽이 뒷발을 디뎌 버티고, 휘청한 뒤에 볼을 비빈다.
          const back = track(t, [[HUG_AT - 0.02, 0], [HUG_AT + 0.16, 1, easeOut], [HUG_AT + 0.75, 0]]);
          const nuzzle = Math.sin((t - HUG_AT) * 10) * held * track(t, [[HUG_AT + 0.5, 0], [HUG_AT + 0.7, 1], [HUG_AT + 1.35, 1], [HUG_AT + 1.55, 0]]);
          const toward = isLead ? side : -side;
          target.nudge += toward * HUG_REEL * back;
          target.sway += toward * 0.07 * back;
          target.headX += nuzzle * (isLead ? 1.5 : 0.5);
          target.tilt += nuzzle * 0.03;
          if (!isLead) {
            target.crouch += 7 * back;
            soles = soles!.map((sole, i) => ((i === 1) === side < 0 ? { ...sole, out: sole.out - side * (HUG_REEL + 7) * back, up: sole.up + 5 * pulse(t, HUG_AT - 0.04, 0.22) } : sole)) as [ISole, ISole];
            break;
          }
          const leap = Math.sin(Math.PI * clamp((t - 0.26) / 0.46, 0, 1));
          target.crouch += 12 * pulse(t, 0.04, 0.26);
          tempo.crouch = tempo.rise = [6, 0.85];
          target.rise += 15 * leap;
          target.sway += side * 0.1 * track(t, [[0.12, 0], [0.32, 1], [HUG_AT, 0]]);
          target.headX -= side * 7 * track(t, [[0.3, 0], [HUG_AT - 0.04, 1], [HUG_AT + 0.4, 0]]);
          soles = soles!.map((sole, i) => ({ out: sole.out + side * HUG_REEL * back - side * (6 + 4 * i) * leap, up: sole.up * (1 - leap) + (17 + 5 * i) * leap, roll: sole.roll + 0.6 * leap })) as [ISole, ISole];
        }
        break;
      }
      case "kiss": {
        // 0: 볼에 두 번, 1: 이마에 한 번, 2: 마주 보고 입술에 한 번.
        const kind = variant % DUET_VARIANTS.kiss;
        const pecks = kind === 0 ? [KISS_AT, KISS_AT + 0.56] : [KISS_AT];
        const last = pecks.at(-1)!;
        const stay = kind === 0 ? 0.16 : 0.42;
        const facing = track(t, [[0, 0], [0.14, 1, easeOut], [seconds - 0.3, 1], [seconds - 0.05, 0]]);
        const near = track(t, [[0.06, 0], [KISS_AT - 0.06, 1], [last + stay, 1], [last + stay + 0.5, 0]]);
        // 얼굴이 몸보다 먼저 다가가고, 닿았다 떨어질 때는 얼굴부터 물러난다.
        const lips = track(t, [[0, 0], [0.12, -0.25, easeOut], [KISS_AT, 1, easeIn], ...pecks.slice(1).flatMap(peck => [[peck - 0.34, 1], [peck - 0.16, 0.45], [peck, 1, easeIn]] as const), [last + stay, 1], [last + stay + 0.24, 0]]);
        isClasping = true;
        // 상대 쪽 뒷머리를 숨겨야 두 얼굴 사이가 머리카락으로 막히지 않는다.
        tuck = side * ease(near * 1.6);
        tempo.turn = [3.4, 0.95];
        tempo.headX = tempo.bend = [5, 0.85];
        tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [4.5, 0.85];
        target.turn = side * 0.95 * facing;
        target.yaw = side * (0.25 + 0.25 * lips) * near;
        treadTo(kissApart(kind), [0.08, KISS_AT - 0.06, last + stay + 0.06, last + stay + 0.56], 7);
        meetAt(MOUTH_Y, KISS_SPOT[kind]!.y, near);
        target.headX = side * 4 * lips;
        target.bend = side * 5 * lips;
        target.sway = side * 0.04 * near;
        // 작은 쪽은 턱을 들고 큰 쪽은 내려다봐서 두 고개가 서로 다르게 기운다.
        target.tilt = side * (kind === 1 || taller < 1 - SAME_HEIGHT || (kind === 2 && Math.abs(taller - 1) <= SAME_HEIGHT) ? 0.1 : -0.13) * near;
        target.mouth = 1 - 0.6 * near;
        shut = t > KISS_AT - 0.14 && t < last + stay + 0.06;
        const hug = track(t, kind === 2 ? [[0.2, 0], [KISS_AT, 1], [last + stay + 0.45, 1], [last + stay + 0.75, 0]] : [[0.2, 0], [KISS_AT - 0.02, 1], [last + stay + 0.1, 1], [last + stay + 0.42, 0]]);
        if (kind === 2) holdHands(near, hug);
        else {
          // 가까운 손을 상대의 팔에 얹는다.
          const arm = onMate(kind === 1 ? 3 : 7, M.ys + (kind === 1 ? 14 : 26));
          wrapTo({ x: arm.x, y: clamp(arm.y, M.ys - 6, M.yw + 16) }, hug);
          const back = onMate(-8, M.ys + 20);
          reachTo({ x: back.x, y: clamp(back.y, M.ys - 6, M.yw + 16) }, kind === 1 ? hug : 0);
        }
        for (const peck of pecks) {
          if (!passed(peck, dt)) continue;
          const spot = mateAt(KISS_SPOT[kind]!.x, KISS_SPOT[kind]!.y - 24);
          world.emit("heart", spot.x, spot.y, { vx: -side * 20, vy: -95, size: peck === KISS_AT ? 1.1 : 0.8 });
          world.haptic("soft");
          world.sound?.("smooch", peck === KISS_AT ? {} : { loudness: 0.8, step: 1 });
          channels.stretch.v += 0.4;
        }
        // 떨어진 뒤에는 상대의 얼굴을 보며 몸을 꼰다.
        const shy = hold(last + stay + 0.3, seconds - 0.25, 0.2, 0.2);
        target.sway += Math.sin((t - last) * 7.5) * 0.03 * shy;
        target.tilt += side * 0.08 * shy;
        target.rise += 2 * shy;
        break;
      }
      case "blush": {
        const kind = variant % DUET_VARIANTS.kiss;
        const pecks = kind === 0 ? [KISS_AT, KISS_AT + 0.56] : [KISS_AT];
        const last = pecks.at(-1)!;
        const stay = kind === 0 ? 0.16 : 0.42;
        const near = track(t, [[0.12, 0], [KISS_AT - 0.04, 1], [last + stay, 1], [last + stay + 0.5, 0]]);
        const facing = track(t, [[0.04, 0], [0.24, 1, easeOut], [seconds - 0.3, 1], [seconds - 0.05, 0]]);
        const press = Math.max(...pecks.map(peck => hold(peck - 0.05, peck + stay * 0.8, 0.07, 0.16)));
        tempo.turn = [3, 0.95];
        tuck = side * ease(near * 1.6);
        for (const peck of pecks) if (passed(peck, dt)) world.haptic("soft");
        // 무릎과 허리를 다 굽혀도 이마가 높으면 무릎을 꿇는다.
        const over = kind === 1 ? GROUND - KISS_SPOT[1]!.y - (GROUND - MOUTH_Y) * taller - TIPTOE * taller - CROUCH - STOOP : 0;
        if (over > KNEEL_SLACK) {
          closeTo(kissApart(kind), near);
          target.sit = target.kneel = hold(0.06, last + stay + 0.1, 0.34, 0.34);
          target.bow = clamp(over + CROUCH + STOOP - KNEEL_DROP, 0, STOOP) * near;
        } else {
          treadTo(kissApart(kind), [0.14, KISS_AT - 0.02, last + stay + 0.1, last + stay + 0.6], 4);
          meetAt(KISS_SPOT[kind]!.y, MOUTH_Y, near);
        }
        if (kind === 0) {
          // 볼을 내주다가 깜짝 놀라 움찔하고, 두 손으로 볼을 받치고 좋아한다.
          const glad = hold(last + 0.42, seconds - 0.42, 0.24, 0.4);
          target.turn = side * 0.34 * facing * (1 - glad);
          target.headTurn = -side * 0.5 * near * (1 - glad);
          if (press > 0.02) dent = { x: 100 + side * CHEEK_GRIP, y: CHEEK[1], dx: -side * 2.6 * press, dy: 0, reach: CHEEK_SOFT };
          target.tilt = -side * 0.06 * press + Math.sin(t * 10.5) * 0.06 * glad;
          target.headX = -side * 1.5 * press;
          target.rise += 4 * pulse(t, KISS_AT, 0.3);
          if (passed(KISS_AT, dt)) channels.stretch.v += 1.2;
          // 볼에 닿는 순간 어깨가 움찔한다.
          target.armL = target.armR = 0.12 * press;
          if (glad > 0) for (const isRight of [false, true]) if (!isBusy(isRight)) guideHand(isRight, cupHand(isRight, glad), 0.12 + 0.24 * glad, CUP_HZ, dt);
          target.stretch = -0.03 * glad;
          if (glad > 0.4 && every(0.3, dt)) world.emit("heart", floatAt().x, aboveHead, { size: 0.7 + world.random() * 0.5 });
          break;
        }
        target.turn = side * 0.9 * facing;
        shut = t > KISS_AT - 0.08 && t < last + stay + 0.14;
        if (kind === 1) {
          // 이마를 내밀고 기다렸다가, 올려다보며 발뒤꿈치를 두 번 든다.
          target.headTurn = -side * 0.25 * near;
          target.pitch = 0.45 * near;
          target.headY += 2 * near + press;
          target.tilt = side * 0.08 * near;
          target.headX = -side * press;
          const joy = pulse(t, last + stay + 0.3, 0.34) + 0.7 * pulse(t, last + stay + 0.66, 0.32);
          target.rise += 4.5 * joy;
          target.stretch = 0.02 * joy;
          target.pitch -= 0.3 * hold(last + stay + 0.2, seconds - 0.3, 0.2, 0.2);
          isClasping = true;
          const waist = onMate(2, M.yw - 2);
          wrapTo({ x: waist.x, y: clamp(waist.y, M.ys + 6, M.yw + 20) }, hold(0.3, last + stay + 0.2, 0.24, 0.3));
          break;
        }
        const lips = track(t, [[0.14, 0], [KISS_AT + 0.02, 1], [last + stay, 1], [last + stay + 0.3, 0]]);
        target.yaw = side * (0.25 + 0.25 * lips) * near;
        target.headX = side * 3 * lips;
        target.bend = side * 3 * lips;
        target.sway = side * 0.02 * near;
        target.tilt = side * (taller < 1 - SAME_HEIGHT ? 0.1 : -0.13) * near;
        target.mouth = 1 - 0.6 * near;
        isClasping = true;
        holdHands(near, track(t, [[0.26, 0], [KISS_AT + 0.02, 1], [last + stay + 0.5, 1], [last + stay + 0.8, 0]]));
        // 입술을 뗀 뒤 수줍어서 고개를 숙인다.
        const shy = hold(last + stay + 0.3, seconds - 0.25, 0.22, 0.2);
        target.pitch = 0.4 * shy;
        target.headTurn = -side * 0.3 * shy;
        target.sway -= Math.sin((t - last) * 7.5) * 0.02 * shy;
        if (shy > 0.5 && every(0.34, dt)) world.emit("heart", floatAt().x, aboveHead, { size: 0.6 + world.random() * 0.4 });
        break;
      }
      case "stroke": {
        // 몸째로 돌아서 한 발 다가서고, 낮은 것에는 무릎과 허리를 낮춘다. 손은 결을 따라 길게 쓸고, 떼어 들어서 되돌아온다.
        const low = aim ? clamp((toRest(place, aim.x, aim.y).y + crouched() - M.yw) / (M.yc - M.yw), 0, 1) : 0.5;
        const out = track(t, [[seconds - 0.34, 1], [seconds - 0.02, 0]]);
        const near = ease((t - 0.04) / 0.3) * out;
        const ROUND = 0.8;
        const phase = Math.max(0, t - 0.34) / ROUND;
        const part = phase % 1;
        // 앞의 6할 동안 쓸고 나머지에 돌아온다.
        const slide = part < 0.62 ? ease(part / 0.62) : 1 - ease((part - 0.62) / 0.38);
        const up = part < 0.62 ? 0 : Math.sin(((part - 0.62) / 0.38) * Math.PI);
        target.turn = side * 0.85 * near;
        target.yaw = side * 0.45 * ease(t / 0.14) * (1 - near) * out;
        target.pitch = (0.14 + 0.14 * low + 0.05 * slide) * near;
        target.crouch = 24 * low * near;
        target.bow = (3 + 7 * low + 1.5 * slide) * near;
        target.bend = side * (2.5 + 2 * low + 1.6 * slide) * near;
        target.sway = side * (0.02 + 0.03 * low + 0.008 * slide) * near;
        target.tilt = side * (0.04 + 0.03 * slide) * near;
        target.twist = side * (-0.06 + 0.14 * slide) * near;
        stepToward(side, 8, t, 0.06, seconds);
        tempo[nearArm] = tempo[nearFold] = [5, 0.85];
        reachOut(-7 + 13 * slide, -7 * up, track(t, [[0.04, 0], [0.34, 1, easeOut], [seconds - 0.3, 1], [seconds - 0.02, 0]]));
        // 남은 팔은 뒤로 조금 빠져 균형을 잡는다.
        target[farArm] = 0.2 * near;
        target[farFold] = 0.2 * near;
        break;
      }
      case "reach": {
        // 어깨를 뒤로 뺐다가 한 발 내디디며 손이 호를 그리고 나간다. 닿으면 조금 눌렸다가 힘을 빼고 거둔다.
        const out = track(t, [[0, 0], [0.1, 0.05], [0.38, 1, easeOut], [seconds - 0.38, 1], [seconds - 0.04, 0]]);
        const back = pulse(t, 0, 0.24);
        const press = track(t, [[0.36, 0], [0.48, 1, easeOut], [0.64, 0.25], [seconds - 0.38, 0]]);
        tempo[nearArm] = tempo[nearFold] = [5, 0.85];
        target.turn = side * 0.82 * track(t, [[0, 0], [0.3, 1], [seconds - 0.32, 1], [seconds, 0]]);
        target.yaw = side * 0.35 * pulse(t, 0, 0.34);
        target.twist = side * (-0.24 * back + 0.14 * out);
        target.pitch = 0.1 * out;
        target.bow = 3 * out + 1.5 * press;
        target.bend = side * (-2 * back + 4 * out + 1.5 * press);
        target.sway = side * (-0.02 * back + 0.035 * out + 0.01 * press);
        target.tilt = side * 0.05 * out;
        stepToward(side, 8, t, 0.1, seconds);
        reachOut(3 * press, 0, out);
        target[farArm] += 0.16 * out;
        break;
      }
      case "caress": {
        const kind = variant % DUET_VARIANTS.caress;
        const facing = track(t, [[0, 0], [0.18, 1, easeOut], [seconds - 0.32, 1], [seconds - 0.06, 0]]);
        tempo.turn = [3.4, 0.95];
        tempo[nearArm] = tempo[nearFold] = [5, 0.85];
        target.turn = side * 0.85 * facing;
        target.yaw = side * 0.15 * facing;
        tuck = side * ease(facing * 1.4);
        if (kind === 2) {
          // 볼을 잡고 말랑말랑 늘인다. 당기면 손이 늘어나는 볼과 같이 내 쪽으로 온다.
          const near = track(t, [[0.06, 0], [0.42, 1], [2.16, 1], [2.56, 0]]);
          treadTo(CHEEK_APART, [0.06, 0.42, 2.16, 2.6], 7);
          meetAt(CHEEK[1], CHEEK[1], near, REACH_SLACK);
          const pull = cheekPull(t);
          const on = track(t, [[0.06, 0], [0.2, 1], [PINCH_OFF + 0.24, 1], [PINCH_OFF + 0.5, 0]]);
          // 놓는 순간 손이 튕겨 나온다.
          unfoldTo(onMate(CHEEK_GRIP + pull + 9 * pulse(t, PINCH_OFF, 0.26), CHEEK[1] + 1), on, [0.1, PINCH_AT - 0.06, PINCH_OFF + 0.1, PINCH_OFF + 0.34]);
          target.twist = -side * 0.03 * pull * on;
          target.bend = side * 4 * on;
          target.sway = -side * 0.01 * pull * on;
          target.tilt = -side * 0.1 * on;
          target.headX = side * 2 * on;
          target[farArm] = 0.18 * on;
          target[farFold] = 0.5 * on;
          if (passed(PINCH_AT, dt) || passed(PINCH_OFF, dt)) world.haptic("light");
          if (passed(PINCH_AT, dt)) world.sound?.("cuddle");
          if (passed(PINCH_OFF, dt)) world.sound?.("pop", { loudness: 0.7 });
          break;
        }
        // 쓰다듬는 쪽은 서 있고 받는 쪽만 거리를 맞춘다.
        act.tread = PET_APART;
        const on = track(t, [[0.06, 0], [0.2, 1], [PAT_TO + 0.24, 1], [PAT_TO + 0.5, 0]]);
        // 무릎을 꿇은 머리까지도 손이 닿지 않는 큰 상대에게는 발돋움하고, 많이 작은 상대에게는 허리를 굽힌다.
        target.rise += clamp((1 / taller - 1) * -22, 0, TIPTOE) * on;
        target.bow += clamp((1 - taller) * 40, 0, STOOP) * on;
        const beat = (t - PAT_FROM) / PAT_EVERY;
        // 0: 머리를 앞뒤로 쓸어 준다, 1: 토닥토닥 두드린다.
        const rub = kind === 1 ? 0 : Math.sin((t - PAT_FROM) * RUB_PACE) * hold(PAT_FROM, PAT_TO, 0.15, 0.1);
        const up = kind === 1 ? Math.abs(Math.sin(beat * Math.PI)) * hold(PAT_FROM, PAT_TO - 0.1, 0.05, 0.1) : 0;
        // 손을 머리 위로 들었다가 내려 얹고, 뗄 때도 위로 든다.
        const over = track(t, [[0.26, 16], [PAT_FROM, 0, easeIn], [PAT_TO, 0], [PAT_TO + 0.2, 12, easeOut]]);
        unfoldTo(onMate(PET_HAND.x + rub * 6, PET_HAND.y + PET_BOW + Math.abs(rub) * 1.5 - up * 8 - over), on, [0.1, 0.32, PAT_TO + 0.1, PAT_TO + 0.34]);
        target.twist = side * (0.12 * on + 0.06 * rub);
        target.bend = side * (4 * on + rub);
        target.sway = side * (0.03 * on + 0.008 * rub);
        target.tilt = side * 0.08 * on;
        target.headTurn = side * 0.1 * on;
        target.pitch = clamp(0.25 + (1 - taller), -0.2, 0.6) * on;
        // 남는 손은 허리 뒤로 가볍게 접어 둔다.
        target[farArm] = 0.2 * on;
        target[farFold] = 0.6 * on;
        if (passed(PAT_FROM, dt)) {
          world.haptic("light");
          world.sound?.("cuddle");
        }
        if (kind === 1 && t > PAT_FROM && t < PAT_TO && Math.floor(beat) !== Math.floor(beat - dt / PAT_EVERY)) {
          const hand = mateAt(PET_HAND.x, PET_HAND.y - 10);
          world.emit("sparkle", hand.x, hand.y, { size: 0.7, vy: -80 });
          // 첫 박은 손을 얹을 때라 위에서 이미 냈다.
          if (beat >= 1) {
            world.haptic("light");
            world.sound?.("tap", { loudness: 0.5, step: Math.floor(beat) % 2 });
          }
        }
        if (kind === 0 && on > 0.9 && every(0.46, dt)) world.emit("note", mateAt(PET_HAND.x, 0).x, mateAt(PET_HAND.x, 0).y, { size: 0.9 });
        break;
      }
      case "petted": {
        const kind = variant % DUET_VARIANTS.caress;
        const facing = track(t, [[0.05, 0], [0.28, 1, easeOut], [seconds - 0.34, 1], [seconds - 0.08, 0]]);
        tempo.turn = [3, 0.95];
        tuck = side * ease(facing * 1.4);
        if (kind === 2) {
          const near = track(t, [[0.1, 0], [0.42, 1], [2.16, 1], [2.56, 0]]);
          const on = hold(PINCH_AT, PINCH_OFF, 0.2, 0.12);
          target.turn = side * 0.4 * facing;
          treadTo(CHEEK_APART, [0.12, 0.46, 2.2, 2.62], 4);
          meetAt(CHEEK[1], CHEEK[1], near, REACH_SLACK);
          const pull = cheekPull(t);
          // 놓으면 볼이 출렁이며 돌아간다.
          const wobble = Math.sin((t - PINCH_OFF) * 26) * Math.exp(-(t - PINCH_OFF) * 9) * (t > PINCH_OFF ? 1 : 0);
          dent = { x: 100 + side * CHEEK_GRIP, y: CHEEK[1], dx: side * (pull + 2 * wobble), dy: -0.5 * on, reach: CHEEK_SOFT };
          // 볼이 당겨지는 쪽으로 머리가 먼저 끌려가고 몸은 버틴다.
          target.tilt = side * 0.02 * pull;
          target.headX = side * 0.5 * pull;
          target.sway = -side * 0.02 * on;
          // 상대 쪽 손은 상대의 손목을 잡으려 하고, 다른 손은 파닥거린다.
          reachTo({ x: 100 + side * (CHEEK_GRIP + pull + 14), y: CHEEK[1] + 16 + Math.sin(t * 11) * 2 }, hold(PINCH_AT + 0.16, PINCH_OFF - 0.05, 0.22, 0.2));
          target[farArm] = (0.35 + Math.sin(t * 13) * 0.12) * on;
          target[farFold] = (1.8 + Math.sin(t * 13 + 0.6) * 0.35) * on;
          // 놓인 볼을 한 손으로 문지른다.
          const sore = hold(PINCH_OFF + 0.14, seconds - 0.12, 0.16, 0.12);
          reachTo({ x: 100 + side * (M.a * 0.8 + Math.sin(t * 16)), y: CHEEK[1] + 5 }, sore);
          if (passed(PINCH_AT, dt) || passed(PINCH_OFF, dt)) world.haptic("light");
          if (passed(2.2, dt)) world.emit("heart", floatAt().x, aboveHead, { size: 1 });
          break;
        }
        const down = track(t, [[0.1, 0], [PAT_FROM - 0.08, 1], [PAT_TO + 0.04, 1], [PAT_TO + 0.36, 0]]);
        target.turn = side * 0.55 * facing;
        // 상대가 팔을 편히 뻗을 높이까지만 머리를 내리고, 무릎과 허리로 모자랄 만큼 클 때만 무릎을 꿇는다.
        const drop = (GROUND - PET_HAND.y) - (GROUND - PET_REACH_TOP) * taller;
        const isKneeling = drop > CROUCH + STOOP + KNEEL_SLACK;
        target.bow = PET_BOW * down;
        if (isKneeling) {
          closeTo(PET_APART, track(t, [[0.1, 0], [0.44, 1], [PAT_TO + 0.1, 1], [PAT_TO + 0.5, 0]]));
          target.sit = target.kneel = down;
          for (const isRight of [false, true]) sendHand(isRight, lapOf(isRight), "out", down);
        } else {
          treadTo(PET_APART, [0.12, 0.48, PAT_TO + 0.14, PAT_TO + 0.54], 4);
          target.crouch = clamp(drop - PET_BOW, 5, CROUCH) * down;
          // 두 손을 앞에 모으고 머리를 내민다.
          for (const isRight of [false, true]) sendHand(isRight, { x: 100 + (isRight ? 3 : -3) + side * 7, y: M.yw + 6 }, "out", down);
        }
        // 손이 얹히기 전에는 손을 올려다보고, 얹히면 머리가 손을 조금 늦게 따라간다.
        target.pitch = -0.35 * hold(0.14, PAT_FROM - 0.1, 0.14, 0.1);
        const beat = (t - PAT_FROM - 0.03) / PAT_EVERY;
        const tap = kind === 1 && t > PAT_FROM ? Math.abs(Math.cos(beat * Math.PI)) ** 3 * hold(PAT_FROM, PAT_TO - 0.1, 0.02, 0.1) : 0;
        const rub = kind === 1 ? 0 : Math.sin((t - PAT_FROM - 0.06) * RUB_PACE) * hold(PAT_FROM, PAT_TO, 0.15, 0.1);
        const leaned = hold(PAT_FROM - 0.02, PAT_TO, 0.14, 0.2);
        tempo.headX = tempo.tilt = [5, 0.8];
        target.headY = (PET_DUCK + 2.4 * tap) * leaned;
        target.headX = side * 3.2 * rub;
        target.tilt = side * (0.13 * leaned + 0.07 * rub);
        target.pitch += (0.3 + 0.25 * tap) * leaned;
        target.sway = side * 0.012 * rub;
        target.stretch = (-0.02 - 0.02 * tap) * leaned;
        shut = leaned > 0.6;
        if (passed(PAT_FROM, dt)) world.haptic("light");
        if (passed(PAT_TO + 0.14, dt)) {
          channels.stretch.v += 0.5;
          world.emit("heart", floatAt().x, aboveHead, { size: 1 });
        }
        break;
      }
      case "five": {
        const kind = variant % DUET_VARIANTS.five;
        const again = FIVE_AT + 0.62;
        const last = kind === 2 ? again : FIVE_AT;
        // 손바닥이 겹치지 않게 손 두께만큼 덜 내민다.
        const palm = (y: number, back = 0): IPoint => ({ x: 100 + side * (between / 2 - 3 - back), y: level(y) });
        const clap = (y: number, size: number) => {
          channels.stretch.v += 0.8;
          // 맞은 힘이 팔에서 어깨로 넘어가 몸이 뒤로 밀린다.
          channels.sway.v -= side * 0.5 * size;
          world.haptic(size > 1.2 ? "medium" : "light");
          if (!isLead) return;
          world.sound?.("clap", { loudness: size > 1.2 ? 1 : 0.7 });
          const hit = toStage(place, 100 + (side * between) / 2, level(y));
          world.emit("pop", hit.x, hit.y, { vx: 0, vy: 0, size: size * 1.2 });
          // 맞닿은 손바닥 위에서 튀어 나가야 손을 가리지 않는다.
          for (const out of [-1, 0, 1]) world.emit("star", hit.x + out * 20 * place.scale, hit.y - (out === 0 ? 30 : 20) * place.scale, { vx: out * 150, vy: out === 0 ? -260 : -190, size: 0.5 * size });
        };
        const facing = track(t, [[0, 0], [0.16, 1, easeOut], [seconds - 0.3, 1], [seconds - 0.06, 0]]);
        tempo.turn = [3.6, 0.95];
        tempo.twist = [6, 0.8];
        target.turn = side * 0.8 * facing;
        // 팔이 느리게 따라가면 치는 순간에 두 손이 닿지 않는다.
        tempo[nearFold] = [7, 0.85];
        tempo[nearArm] = [7, 0.8];
        treadTo(FIVE_APART, [0.04, FIVE_AT - 0.06, last + 0.34, last + 0.74], 9);
        const chest: IPoint = { x: 100 + side * 17, y: M.ys + 22 };
        /** 뒤로 뺐다가 휘둘러 치고, 맞은 채 잠깐 멈췄다가 튕겨 나오는 손. from은 팔을 빼기 시작하는 때다. then을 주면 치고 나서 그리로 간다 */
        const strike = (from: number, hit: number, y: number, back: IPoint, rest: number, then = { at: chest, k: 0 }) => {
          const wind = track(t, [[from, 0], [hit - 0.16, 1, easeOut], [hit - 0.02, 0, easeIn]]);
          const away = track(t, [[hit + FIVE_STICK, 0], [hit + FIVE_STICK + 0.12, 1, easeOut], [hit + FIVE_STICK + 0.3, 0.6]]);
          // 들 때도 내릴 때도 손을 가슴 앞으로 접어야 팔이 상대 얼굴을 휘젓지 않는다.
          const unfold = ease((t - from - 0.02) / 0.18);
          const refold = ease((t - hit - rest) / 0.2);
          const on = track(t, [[from, 0], [from + 0.16, 1], [hit + rest + 0.14, 1], [hit + rest + 0.4, 0]]);
          const point = [back, chest, then.at, chest].reduce(
            (now, next, i) => {
              const k = [wind, 1 - unfold, then.k, refold][i]!;
              return { x: now.x + (next.x - now.x) * k, y: now.y + (next.y - now.y) * k };
            },
            palm(y, 15 * away),
          );
          reachTo(point, on);
          const reached = track(t, [[hit - 0.14, 0], [hit, 1, easeIn], [hit + FIVE_STICK, 1], [hit + FIVE_STICK + 0.24, 0]]);
          // 어깨와 허리를 먼저 뒤로 감았다가 푼다.
          target.twist += side * (0.3 * reached - 0.45 * wind);
          target.sway += side * (0.05 * reached - 0.07 * wind);
          target.bend += side * (5 * reached - 4 * wind);
          target.headX -= side * 3 * reached;
          target[farArm] += 0.5 * wind + 0.25 * reached;
          target[farFold] += 0.5 * wind;
        };
        const overhead: IPoint = { x: 100 + side * 12, y: -6 };
        if (kind === 1) {
          // 깊이 앉았다가 같이 뛰어올라 가장 높은 데서 치고, 무릎으로 받아 내린다.
          const jumpAt = FIVE_AT - FIVE_AIR / 2;
          target.crouch += 15 * hold(0.02, jumpAt - 0.02, 0.16, 0.05);
          tempo.crouch = [7, 0.9];
          strike(0.04, FIVE_AT, FIVE_HIGH, overhead, 0.16);
          if (passed(jumpAt, dt)) jumpTo({ x, ground, lift: 0 }, FIVE_JUMP * (isLead ? 1 : 1.06), FIVE_AIR, () => (channels.stretch.v -= LEAP_THUD));
          if (passed(FIVE_AT, dt)) clap(FIVE_HIGH, 1.5);
          target.crouch += (isLead ? 11 : 15) * pulse(t, jumpAt + FIVE_AIR - 0.03, 0.36);
          if (passed(jumpAt + FIVE_AIR, dt) && isLead) world.emit("dust", place.x + (side * between * place.scale) / 2, ground - 4);
          // 내려와서는 어깨를 번갈아 들썩인다.
          const glee = hold(1, seconds - 0.25, 0.14, 0.2);
          target.twist += Math.sin(t * 15 + (isLead ? 0 : 1.2)) * 0.16 * glee;
          for (const isRight of [false, true]) sendHand(isRight, { x: 100 + side * (isRight === side > 0 ? 25 : 11), y: M.ys + 18 + Math.sin(t * 15 + (isRight ? 0 : Math.PI)) * 4 }, "out", glee);
          break;
        }
        if (kind === 2) {
          // 아래에서 한 번 치고 크게 돌려 위에서 친 다음, 그 손을 맞잡고 내려온다.
          const shake = track(t, [[again + FIVE_STICK, 0], [again + 0.34, 1]]);
          const middle = palm(M.ys + 22, 1);
          strike(0.06, FIVE_AT, FIVE_LOW, { x: 100 - side * 20, y: M.yw + 4 }, FIVE_STICK);
          strike(FIVE_AT + 0.2, again, FIVE_HIGH, overhead, 0.72, { at: { x: middle.x, y: middle.y + Math.sin((t - again - 0.34) * 17) * 4 * shake }, k: shake });
          target.crouch += 6 * hold(0.14, FIVE_AT, 0.2, 0.16);
          if (passed(FIVE_AT, dt)) clap(FIVE_LOW, 1.1);
          if (passed(again, dt)) clap(FIVE_HIGH, 1.5);
          break;
        }
        strike(0.04, FIVE_AT, FIVE_HIGH, overhead, 0.2);
        if (passed(FIVE_AT, dt)) clap(FIVE_HIGH, 1.5);
        const after = hold(FIVE_AT + 0.36, seconds - 0.3, 0.16, 0.2);
        if (isLead) {
          // 주먹을 쥐고 아래로 당긴다.
          const pump = pulse(t, FIVE_AT + 0.44, 0.3);
          wrapTo({ x: 100 + side * 12, y: M.ys + 6 + 18 * ease((t - FIVE_AT - 0.56) / 0.12) }, after);
          target.crouch += 7 * pump;
          target.twist -= side * 0.15 * pump;
        } else {
          // 얼얼한 손을 앞에서 턴다.
          reachTo({ x: 100 + side * (34 + Math.sin(t * 34) * 4), y: M.ys + 10 + Math.cos(t * 34) * 2 }, after);
          target.tilt += side * 0.1 * after;
          target.rise += 2 * after;
        }
        break;
      }
    }
    if (isLeftAlone) {
      for (const key of ["armL", "armR", "foldL", "foldR", "reachL", "reachR"] as const) target[key] = REST[key];
      tempo.armL = tempo.armR = [3, 0.9];
    }
    if (t >= seconds) {
      const wasSitting = name === "sit";
      act = undefined;
      nextIdle = restAfter ?? 0.9 + world.random() * 1.6;
      if (wasSitting && lift !== 0) {
        isSeated = false;
        riseTo({ x, ground: Math.min(world.front, ground + 5) }, RISE_UP);
      }
    }
  };

  /** 앞뒤를 바꾸느라 옆으로 선 정도. 완전한 옆모습은 그림이 없어서 이만큼 몸을 좁혀 대신한다 */
  let edgeOn = 0;
  /** 그림의 앞뒤를 바꾼다. 몸이 옆을 볼 때 부르면 팔다리가 놓인 자리와 빠르기가 그대로 이어진다 */
  const flipBody = () => {
    const hands = [palmOf(pose, false), palmOf(pose, true)].sort((a, b) => a.x - b.x);
    isBack = !isBack;
    for (const [left, right, sign] of SIDED) {
      // 우산은 돌아서도 화면의 같은 쪽에 있어서, 받친 손과 빈손을 바꾸지 않는다.
      if (shelter && guided.some(Boolean) && ARM_CHANNELS.has(left)) continue;
      const [l, r] = [{ ...channels[left] }, { ...channels[right] }];
      Object.assign(channels[left], { p: r.p * sign, v: r.v * sign });
      Object.assign(channels[right], { p: l.p * sign, v: l.v * sign });
    }
    // 화면에서 향하는 쪽으로 재는 값이라, 몸이 같은 쪽으로 계속 돌면 옆을 지난 뒤로는 줄어든다.
    channels.turn.v *= -1;
    for (const key of ["twist", "headTurn"] as const) Object.assign(channels[key], { p: -channels[key].p, v: -channels[key].v });
    [pose.overL, pose.overR] = [pose.overR, pose.overL];
    // 어깨는 그림이 바뀌면서 반대쪽으로 옮겨 가니, 두 손이라도 있던 자리에서 이어 움직이게 한다.
    if (!shelter) {
      const turn = channels.turn.p + channels.twist.p;
      const arms = ([false, true] as const).map(isRight => {
        const [arm, reach, fold, fore] = isRight ? (["armR", "reachR", "foldR", "foreR"] as const) : (["armL", "reachL", "foldL", "foreL"] as const);
        return { isRight, arm: channels[arm], fold: channels[fold].p, x: palmOf({ ...pose, turn: channels.turn.p, twist: channels.twist.p, [arm]: channels[arm].p, [reach]: channels[reach].p, [fold]: channels[fold].p, [fore]: channels[fore].p }, isRight).x };
      });
      for (const [i, { isRight, arm, fold }] of arms.sort((a, b) => a.x - b.x).entries()) {
        const { angle } = armTo(isRight, hands[i]!.x, hands[i]!.y, channels.bend.p, ARM_REACH, fold, turn);
        arm.p += clamp(angle - arm.p, -FLIP_ARM, FLIP_ARM);
      }
    }
    if (holding === "left" || holding === "right") holding = holding === "left" ? "right" : "left";
    if (talking) talking.isLeft = !talking.isLeft;
    gait.swapFeet();
  };
  /** 그림의 앞뒤가 isAway와 다르면 가까운 옆으로 돌리고, 옆을 보게 되면 바꾼다. 다 바뀌었으면 false다 */
  const spin180 = (toward: number, hz = SPIN_HZ) => {
    if (isBack === isAway) return false;
    const now = channels.turn.p;
    const side = Math.abs(toward) > 0.25 ? Math.sign(toward) : Math.abs(now) > 0.1 ? Math.sign(now) : facing;
    if (now * side > SIDE_ON) {
      flipBody();
      return false;
    }
    target.turn = side * SIDE_PULL;
    tempo.turn = [hz, 1];
    edgeOn = clamp((now * side - EDGE_FROM) / (SIDE_ON - EDGE_FROM), 0, 1);
    return true;
  };
  /** 걷지 않는 동안 등을 보이고 있으면 앞으로 돌아선다. 서고 나서 잠깐은 걷던 쪽을 그대로 본다 */
  const turnBack = () => {
    const isLeaving = !act && !jump && !talking && !poked && !(gaze && time < gaze.until) && stoodFor < BACK_FOR;
    if (isLeaving && isAway && isBack) {
      target.turn = faced;
      return;
    }
    isAway = false;
    spin180(0, act || jump ? SPIN_HZ_ACT : SPIN_HZ);
  };

  /**
   * 걸음에 맞춘 몸짓. 발은 gait.ts가 바닥에 디디고, 여기서는 몸이 가는 쪽으로 돌고 골반과 어깨와 팔이 다리와 엇갈린다.
   * towardX와 towardY는 나아가는 방향이고 from은 이번 프레임에 걷기 전의 자리다. slide는 몸 대신 흘러간 바닥의 거리다. 몸이 떠오른 높이를 돌려준다
   */
  const stride = (dt: number, world: IWorld, towardX: number, towardY: number, from: { x: number; ground: number }, slide = 0) => {
    const went = { x: (x - from.x + slide) / dt, ground: (ground - from.ground) / dt };
    const keep = walkedFor > 0 || act ? Math.exp(-dt * 18) : 0;
    moving = { x: went.x + (moving.x - went.x) * keep, ground: went.ground + (moving.ground - went.ground) * keep };
    const { phase, run, size, bob } = gait.walk(dt, { x, ground, scale: world.scaleAt(ground) * stature, slide }, moving);

    if (link !== 0 && Math.abs(towardX) < 0.25) facing = link;
    else if (Math.abs(towardX) > 0.25) facing = towardX > 0 ? 1 : -1;
    const across = clamp(towardX / 0.6, -1, 1);
    const away = ease(clamp((-towardY - 0.3) / 0.45, 0, 1));
    isAway = !!world.showsBack && towardY < (isAway ? BACK_UNTIL : BACK_FROM);
    if (world.showsBack) faced = isAway ? clamp(towardX / 0.85, -1, 1) : across;
    else faced = Math.abs(across) < AWAY_TURN * away ? facing * AWAY_TURN * away : across;
    target.turn = faced;
    target.yaw = 0.25 * towardX;
    target.pitch = world.showsBack ? 0 : -0.28 * away;
    spin180(towardX);

    /** 지금 몸이 돌아선 정도. 도는 동안 팔과 기울기가 몸을 앞질러 가지 않는다 */
    const turn = clamp(channels.turn.p, -1, 1);
    const front = 1 - Math.abs(turn);
    // 왼발이 앞에 닿는 때에 오른팔이 가장 앞에 있다. 팔은 용수철이 늦는 만큼 앞당긴다.
    const swing = Math.cos(2 * Math.PI * (phase + 0.03 + 0.02 * run));
    target.twist = -0.15 * swing * size;
    // 손을 잡고 뛰면 남은 팔을 크게 저어 상대를 치지 않는다.
    const pump = link === 0 ? run : run * 0.3;
    tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [7, 0.9];
    // 배 앞으로 접은 팔뚝은 뒤에서 보이지 않는다. 접는 대신 그만큼 짧게 그린다.
    const [inward, hidden] = isBack ? [0.12, 0.05 + 0.24 * pump] : [1, 0];
    for (const isRight of [false, true]) {
      const ahead = isRight ? swing : -swing;
      const side = isRight ? turn : -turn;
      // 뛸 때는 팔꿈치를 직각 가까이 접고 어깨부터 크게 흔든다. 더 접으면 앞으로 나온 손이 가슴 위까지 올라온다.
      const arm = side * (ahead * (0.5 + 0.2 * pump) + 0.02 - 0.16 * pump) * size + front * (0.07 + 0.06 * pump + (0.05 + 0.08 * pump) * ahead) * size;
      const fold = side * (0.22 + 0.98 * pump + (ahead + 1) * (0.12 + 0.04 * pump)) * size - front * (ahead + 1) * (0.2 + 0.34 * pump) * size * inward;
      target[isRight ? "armR" : "armL"] = arm;
      target[isRight ? "foldR" : "foldL"] = fold;
      // 정면으로 걸을 때 앞뒤로 나간 팔은 짧아 보인다.
      target[isRight ? "reachR" : "reachL"] = 1 - front * ((ahead > 0 ? 0.14 : -0.06) * ahead + ((ahead + 1) / 2) * hidden) * size;
    }
    // 무릎은 가는 쪽으로 굽는다.
    target.kneeL = target.kneeR = clamp(turn * 1.3, -1, 1);
    // 뛸 때는 가는 쪽으로 몸을 숙이고, 정면으로 걸을 때는 디딘 발 쪽으로 무게가 넘어간다.
    target.sway = turn * (0.02 + 0.085 * run) * size - front * 0.034 * Math.cos(2 * Math.PI * (phase - 0.28)) * size;
    target.bend = turn * 1.4 * run;
    // 머리는 기운 몸을 되세우면서 몸보다 늦게 까딱인다.
    target.tilt = -target.sway * 0.45 + turn * 0.02 * Math.cos(4 * Math.PI * (phase - 0.2)) * size;
    target.headX = -turn * 0.6 * size;
    target.stretch = 0.012 * Math.cos(4 * Math.PI * (phase - 0.38)) * size;
    return bob;
  };

  /** 멈출 때 살짝 주저앉으면서, 나아가던 몸을 반대로 젖혀 버틴다 */
  const brace = () => {
    absorb(0.35);
    channels.sway.v -= channels.turn.p * 0.7;
  };

  const stepWalk = (dt: number, world: IWorld) => {
    if (!goal) return 0;
    // 거쳐 가는 자리는 가까이만 가면 다음 자리로 넘겨서 모퉁이마다 서지 않는다.
    if (goal.via.length && Math.hypot(goal.x - x, (goal.ground - ground) * 1.8) < 14) Object.assign(goal, goal.via.shift());
    const dx = goal.x - x;
    // 바닥은 비스듬히 누워 보여서 앞뒤로는 옆보다 짧게 걸어도 같은 거리다.
    const dy = (goal.ground - ground) * 1.8;
    const distance = Math.hypot(dx, dy);
    const isTired = mind.energy < 35 || mind.fullness < 20;
    const top = (goal.pace ?? (goal.isHurry ? 118 : isTired ? 34 : 56)) * wadeOf();
    speed += clamp((goal.via.length ? top : Math.min(top, distance * 3.4 + 12)) - speed, -260 * dt, Math.max(170, top * 2.2) * dt);
    if (distance < 1.5) {
      const { then } = goal;
      goal = undefined;
      speed = 0;
      if (walkedFor > SETTLE_AFTER) brace();
      nextIdle = 0.7 + world.random() * 1.8;
      idleFor = 0;
      then?.();
      return 0;
    }
    // 떼기 전에 가려는 반대쪽으로 몸을 조금 젖히며 웅크린다.
    if (walkedFor === 0 && stoodFor > CROUCH_AFTER) {
      absorb(0.35);
      channels.sway.v -= Math.sign(dx) * 0.5;
    }
    const step = Math.min(distance, speed * dt);
    const from = { x, ground };
    const next = fitted(world, x + (dx / distance) * step, ground + ((dy / distance) * step) / 1.8);
    // 막힌 데로 계속 걸으면 제자리걸음을 해서, 잠깐 버티다 그만둔다.
    goal.stuckFor = Math.hypot(next.x - x, (next.ground - ground) * 1.8) < step * 0.3 ? goal.stuckFor + dt : 0;
    ({ x, ground } = next);
    if (goal.stuckFor > 0.3) {
      goal = undefined;
      speed = 0;
      return 0;
    }
    const bob = stride(dt, world, dx / distance, dy / distance, from);
    if (isTired) target.pitch = 0.45;
    return bob;
  };

  /** 조이스틱이 미는 쪽으로 걷는다. 손을 떼면 미끄러지지 않고 금방 선다 */
  const stepDrive = (dt: number, world: IWorld) => {
    const { x: pushX, y: pushY, pace } = drive!;
    const size = Math.min(1, Math.hypot(pushX, pushY));
    const top = (pace * size * wadeOf()) / Math.max(0.01, Math.hypot(pushX, pushY));
    if (walkedFor === 0) pushed = { x: 0, y: 0 };
    // 반대로 밀면 그 자리에서 뒤집히지 않고, 걷던 쪽을 디뎌 멈추면서 돈다.
    const [wantX, wantY] = [size > 0.01 ? pushX * top : 0, size > 0.01 ? pushY * top : 0];
    const [moreX, moreY] = [wantX - pushed.x, wantY - pushed.y];
    const more = Math.hypot(moreX, moreY);
    const isGaining = size > 0.01 && pushed.x * moreX + pushed.y * moreY >= 0;
    const k = more > 0 ? Math.min(1, ((isGaining ? 640 : 1300) * dt) / more) : 0;
    pushed = { x: pushed.x + moreX * k, y: pushed.y + moreY * k };
    speed = Math.hypot(pushed.x, pushed.y);
    if (size <= 0.01 && speed < 6) {
      drive = undefined;
      speed = 0;
      if (walkedFor > SETTLE_AFTER) brace();
      nextIdle = 2 + world.random() * 2;
      return 0;
    }
    const from = { x, ground };
    ({ x, ground } = fitted(world, x + pushed.x * dt, ground + (pushed.y * dt) / 1.8));
    idleFor = 0;
    const toward = size > 0.01 ? { x: pushX / Math.hypot(pushX, pushY), y: pushY / Math.hypot(pushX, pushY) } : { x: pushed.x / speed, y: pushed.y / speed };
    return stride(dt, world, toward.x, toward.y, from);
  };

  /** 꾸미는 동안 서 있을 방 가운데로 걸어가고, 닿으면 then을 부른다. 이미 가운데에 서 있으면 걷지 않고 false다. 앉아 있으면 가운데여도 일어난다 */
  const walkToMiddle = (world: IWorld, then?: () => void) => {
    const middle = (world.left + world.right) / 2;
    if (Math.abs(x - middle) <= 12 && lift === 0) return false;
    walkTo({ x: middle, ground: Math.max(ground, 290) }, then, true);
    return true;
  };

  /** 가만히 있는 시간이 차면 다음에 할 일을 고른다 */
  const think = (world: IWorld) => {
    if (mind.isDown || isStill || isDriven) return;
    if (mind.staysPut) {
      if (walkToMiddle(world)) return;
      nextIdle = 3 + world.random() * 3;
      begin(pick(["look", "wave"] as const, world.random));
      return;
    }
    if (world.hasMusic) return begin("dance");
    if (world.life) return run(world.life.next({ x, ground, stature, mind }, world));
    const roll = world.random();
    if (mind.fullness <= 25 && roll < 0.35) return begin("hungry");
    if (mind.energy <= 30 && roll < 0.35) return begin("yawn");
    if (mind.happiness <= 20 && roll < 0.35) return begin("sulk", undefined, world.random() < 0.5 ? -1 : 1);
    if (roll < 0.72) {
      const reach = 60 + world.random() * 130;
      const toX = clamp(x + (world.random() < 0.5 ? -1 : 1) * reach, world.left + 14, world.right - 14);
      walkTo({ x: Math.abs(toX - x) < 30 ? clamp(world.left + world.right - x, world.left, world.right) : toX, ground: world.back + (0.35 + world.random() * 0.6) * (world.front - world.back) });
      return;
    }
    begin(pick(mind.happiness > 60 ? (["wave", "hop", "look", "dance", "look"] as const) : (["look", "yawn", "look"] as const), world.random));
  };

  const lowest = () => HULL.reduce((most, point) => {
    const p = toStage(place, point.x, point.y);
    return p.y > most.y ? p : most;
  }, { x: 0, y: -Infinity });

  const bump = (impact: number, world: IWorld) => {
    channels.stretch.v -= Math.min(DROP_THUD, impact / 190);
    world.haptic(impact > 900 ? "heavy" : impact > 520 ? "medium" : "light");
  };

  const startAir = (nextVx: number, nextVy: number, nextSpin: number) => {
    talking = poked = undefined;
    setAnchor(CENTER.x, CENTER.y);
    mode = "air";
    act = goal = jump = undefined;
    isSeated = false;
    vx = nextVx;
    vy = nextVy;
    spin = nextSpin;
  };

  const stepHeld = (dt: number, world: IWorld) => {
    const g = grab!;
    g.heldFor += dt;
    const beforeVx = vx;
    const beforeVy = vy;
    const px: ISpring = { p: place.x, v: vx };
    const py: ISpring = { p: place.y, v: vy };
    springTo(px, g.pointer.x, 6.5, 0.72, dt);
    springTo(py, g.pointer.y, 6.5, 0.72, dt);
    place.x = px.p;
    place.y = py.p;
    vx = px.v;
    vy = py.v;
    const ax = clamp((vx - beforeVx) / dt, -9000, 9000);
    const ay = clamp((vy - beforeVy) / dt, -9000, 9000);

    // 잡힌 점에 매달린 흔들이. psi는 아래에서 잰 무게중심의 각이다.
    const armX = CENTER.x - place.anchorX;
    const armY = CENTER.y - place.anchorY;
    const length = Math.max(34, Math.hypot(armX, armY)) * place.scale;
    const psi = Math.atan2(armX, armY) - place.angle;
    const pull = (-ax * Math.cos(psi) - (GRAVITY - ay) * Math.sin(psi)) / length;
    spin += -clamp(pull, -260, 260) * dt * 0.62;
    spin *= Math.exp(-dt * 2.7);
    spin = clamp(spin, -16, 16);
    place.angle += spin * dt;

    shaken = shaken * Math.exp(-dt * 0.9) + (Math.abs(spin) * 0.16 + Math.hypot(ax, ay) / 24000) * dt * 2.2;
    if (Math.abs(wrap(place.angle)) > 2.2) shaken += dt * 0.4;
    if (shaken > 2.3 && dizzy <= 0) {
      dizzy = 2.4;
      world.say(pick(["어질어질…", "으으, 어지러워"], world.random));
    }
    const low = lowest();
    if (low.y > ground) ground = Math.min(world.front, low.y);
    if (world.floor !== undefined && low.y > world.floor) {
      place.y -= low.y - world.floor;
      vy = Math.min(vy, 0);
    }
  };

  const stepAir = (dt: number, world: IWorld) => {
    vy += GRAVITY * dt;
    place.x += vx * dt;
    place.y += vy * dt;
    place.angle += spin * dt;
    // 고양이처럼 발부터 떨어지려고 몸을 돌린다. 세게 돌던 중이면 다 못 돌고 넘어진다.
    spin += -wrap(place.angle) * 26 * dt - spin * 0.7 * dt;
    const margin = BODY_HALF * place.scale;
    if (place.x < world.left - margin || place.x > world.right + margin) {
      place.x = clamp(place.x, world.left - margin, world.right + margin);
      if (Math.abs(vx) > 160) {
        bump(Math.abs(vx) * 0.7, world);
        for (let i = 0; i < 3; i++) world.emit("star", place.x + Math.sign(vx) * BODY_HALF * place.scale, place.y - 30 + i * 18, { vx: -Math.sign(vx) * 60 });
        ouchFor = 0.7;
      }
      vx *= -0.55;
      spin *= -0.6;
    }
    if (place.y < world.top) {
      place.y = world.top;
      if (vy < -200) bump(-vy * 0.6, world);
      vy = Math.abs(vy) * 0.35;
    }
    const low = lowest();
    if (low.y < ground || vy < 0) return;
    place.y -= low.y - ground;
    const impact = vy;
    bump(impact, world);
    for (const side of [-1, 1]) world.emit("dust", low.x + side * 20, ground - 3, { vx: side * (30 + impact * 0.05) });
    if (impact > 520) {
      vy = -impact * 0.34;
      vx *= 0.62;
      spin = spin * 0.55 + ((place.x - low.x) / 40) * 2.4;
      return;
    }
    if (Math.abs(wrap(place.angle)) < 0.85) {
      const isRough = ouchFor > 0 || dizzy > 0 || shaken > 1.4;
      standUp(world);
      begin("land", isRough ? ROUGH_LAND : undefined);
      if (isRough) dizzy = Math.max(dizzy, ROUGH_LAND);
      return;
    }
    mode = "fallen";
    fallenFor = 0;
    dizzy = Math.max(dizzy, 1.9);
    ouchFor = 1.1;
    world.say(pick(["아야야…", "철푸덕!", "아이고 머리야"], world.random));
    const bumped = toStage(place, HEAD_CENTER[0], HEAD_CENTER[1]);
    for (let i = 0; i < 4; i++) world.emit("star", bumped.x + (i - 1.5) * 16, bumped.y - 22 - (i % 2) * 12, { vx: (i - 1.5) * 20, vy: -60 });
  };

  const stepFallen = (dt: number) => {
    fallenFor += dt;
    const flat = wrap(place.angle) > 0 ? Math.PI / 2 : -Math.PI / 2;
    const angle: ISpring = { p: wrap(place.angle), v: spin };
    springTo(angle, flat, 2.4, 0.42, dt);
    place.angle = angle.p;
    spin = angle.v;
    vx *= Math.exp(-dt * 6);
    place.x += vx * dt;
    place.y += ground - lowest().y;
    target.legLy = Math.sin(time * 7) * 5;
    target.legRy = -Math.sin(time * 7) * 5;
    if (fallenFor > 1.15) startAir(0, -430, -Math.sign(place.angle) * 3.6);
  };

  /** 거꾸로 들거나 휘두를 때 팔다리와 머리카락이 실제 아래쪽으로 늘어진다 */
  const dangle = (ax: number, ay: number, struggle: number) => {
    const gx = -ax;
    const gy = GRAVITY - ay;
    const size = Math.max(1, Math.hypot(gx, gy));
    const cos = Math.cos(place.angle);
    const sin = Math.sin(place.angle);
    const downX = (gx * cos + gy * sin) / size;
    const downY = (-gx * sin + gy * cos) / size;
    const kick = Math.sin(time * 11) * struggle;
    target.legLx = downX * 30 - 2;
    target.legRx = downX * 30 + 2;
    // 옆으로 늘어진 만큼 발을 올려야 다리가 늘어나지 않고, 버둥거릴 때는 무릎을 번갈아 접는다.
    const hang = downY * 4 - (downX * 30) ** 2 / 150;
    target.legLy = hang - Math.max(0, kick) * 20;
    target.legRy = hang - Math.max(0, -kick) * 20;
    target.kneeL = -0.55;
    target.kneeR = 0.55;
    const raise = (1 - downY) * 0.85;
    target.armL = raise - downX * 0.9 + 0.2 + (0.5 + Math.sin(time * 13) * 0.35) * struggle;
    target.armR = raise + downX * 0.9 + 0.2 + (0.5 - Math.sin(time * 13) * 0.35) * struggle;
    // 아래팔은 위팔보다 한 박자 늦게 따라와서 팔이 물결친다.
    target.foldL = 0.2 + (0.5 + Math.sin(time * 13 - 1.1) * 0.5) * struggle;
    target.foldR = 0.2 + (0.5 - Math.sin(time * 13 - 1.1) * 0.5) * struggle;
    target.reachL = target.reachR = 1.04 + (ARM_REACH - 1.04) * struggle;
    target.hairX = downX * 15;
    target.hairY = (downY - 1) * 9;
    target.skirt = downX * 12;
    target.itemL = -downX * 0.9;
    target.itemR = -downX * 0.9;
    target.headX = downX * 2;
    target.tilt = -downX * 0.12;
  };

  /** 물건을 든 팔은 조금만 든다. 빈손처럼 높이 들면 물건이 얼굴을 덮는다 */
  const steadyHands = () => {
    const steady = (arm: "armL" | "armR", reach: "reachL" | "reachR", fold: "foldL" | "foldR") => {
      target[reach] = Math.min(ARM_REACH, 1 + Math.max(0, target[arm]) * 0.25);
      target[arm] = clamp(target[arm] * 0.3, -0.08, 0.4);
      target[fold] = 0;
      target[fold === "foldL" ? "foreL" : "foreR"] = 0;
    };
    // 둘이 하는 동작은 물건을 든 팔도 상대에게 뻗는다.
    if (act?.duet || act?.show) return;
    if (holding === "left" || holding === "each") steady("armL", "reachL", "foldL");
    if (holding === "right" || holding === "each") steady("armR", "reachR", "foldR");
  };

  const updatePulls = (dt: number) => {
    pose.pulls = [];
    if (grab) {
      const p = toRest(place, grab.pointer.x, grab.pointer.y);
      const dx = p.x - grab.at.x;
      const dy = p.y - grab.at.y;
      const size = Math.hypot(dx, dy);
      const k = size > MAX_PULL ? MAX_PULL / size : 1;
      pose.pulls.push({ x: grab.at.x, y: grab.at.y, dx: dx * k, dy: dy * k, reach: PULL_REACH });
    }
    if (second && grab) {
      const p = toRest(place, second.pointer.x, second.pointer.y);
      const dx = clamp(p.x - second.at.x, -MAX_PULL, MAX_PULL);
      const dy = clamp(p.y - second.at.y, -MAX_PULL, MAX_PULL);
      pose.pulls.push({ x: second.at.x, y: second.at.y, dx, dy, reach: PULL_REACH });
    }
    if (dent) pose.pulls.push(dent);
    if (wobble) {
      springTo(wobble.x, 0, 4.6, 0.13, dt);
      springTo(wobble.y, 0, 4.6, 0.13, dt);
      pose.pulls.push({ x: wobble.at.x, y: wobble.at.y, dx: wobble.x.p, dy: wobble.y.p, reach: wobble.reach });
      if (Math.abs(wobble.x.p) + Math.abs(wobble.y.p) + (Math.abs(wobble.x.v) + Math.abs(wobble.y.v)) * 0.02 < 0.12) wobble = undefined;
    }
  };

  /** 가만히 서 있으면 가끔 자세를 바꾼다. 숨과 느린 흔들림만으로는 멈춘 그림처럼 보인다 */
  const stepFidget = (dt: number, world: IWorld) => {
    if (!fidget) {
      fidgetIn -= dt;
      if (fidgetIn > 0) return;
      lastFidget = pick(
        (link !== 0 || shelter !== 0 ? HEAD_FIDGETS : FIDGETS).filter(each => each !== lastFidget),
        world.random,
      );
      fidget = { kind: lastFidget, t: 0, side: world.random() < 0.5 ? -1 : 1 };
    }
    fidget.t += dt;
    const { kind, t, side } = fidget;
    const seconds = FIDGET_SECONDS[kind];
    const on = track(t, [[0, 0], [0.45, 1], [seconds - 0.55, 1], [seconds, 0]]);
    switch (kind) {
      case "shift": {
        // 한쪽 다리에 무게를 싣고 반대쪽 발은 느슨하게 둔다. 골반이 먼저 가고 어깨, 머리가 차례로 따라간다.
        const onLate = track(t - 0.14, [[0, 0], [0.45, 1], [seconds - 0.6, 1], [seconds - 0.14, 0]]);
        leanOn(side, on);
        target.crouch = 1.5 * pulse(t, 0, 0.6) + 1.5 * pulse(t, seconds - 0.7, 0.6);
        target.tilt += side * 0.05 * onLate;
        target.turn = -side * 0.12 * onLate;
        break;
      }
      case "glance": {
        // 고개가 먼저 돌고 몸이 조금 따라간다.
        const turn = (u: number) => track(u, [[0, 0], [0.08, -0.1], [0.34, 1, easeOut], [seconds - 0.55, 1], [seconds - 0.15, 0]]);
        target.yaw = side * 0.52 * turn(t);
        target.pitch = -0.08 * turn(t);
        target.bend += side * 1.2 * turn(t - 0.14);
        // 손을 잡았거나 우산을 받치고 있으면 몸을 돌릴 때 손이 어긋난다.
        if (link === 0 && shelter === 0) target.turn = side * 0.26 * turn(t - 0.15);
        break;
      }
      case "heels": {
        // 발돋움으로 두 번 들썩인다. 두 번째가 더 작다.
        const up = pulse(t, 0.1, 0.6) + 0.65 * pulse(t, 0.72, 0.56);
        target.rise = 2.8 * up;
        target.stretch = 0.025 * up;
        target.pitch = -0.07 * up;
        target.crouch = 1.8 * pulse(t, 0, 0.24) + 1.5 * pulse(t, 0.58, 0.24);
        target.armL = 0.07 * up;
        target.armR = 0.05 * up;
        break;
      }
      case "tilt":
        target.tilt += side * 0.085 * on;
        target.headX = side * 0.8 * on;
        target.pitch = -0.06 * on;
        break;
      case "swing": {
        // 심심해서 어깨를 좌우로 틀고, 두 팔이 늦게 끌려와 살랑거린다.
        const swing = Math.sin(t * 5.2) * on;
        const arms = Math.sin(t * 5.2 - 0.8) * on;
        target.twist = 0.12 * swing;
        target.armL = 0.05 * on + 0.12 * arms;
        target.armR = 0.05 * on - 0.12 * arms;
        target.foldL = 0.12 * on;
        target.foldR = 0.12 * on;
        target.sway += 0.012 * swing;
        target.tilt -= 0.03 * arms;
        break;
      }
      case "breath": {
        // 크게 숨을 들이쉬었다가 어깨를 떨구며 내쉰다.
        const inhale = pulse(t, 0, 0.9);
        const exhale = track(t, [[0.7, 0], [1.05, 1, easeOut], [seconds, 0]]);
        target.stretch = 0.03 * inhale - 0.018 * exhale;
        target.bow = -1.2 * inhale + 1.8 * exhale;
        target.pitch = -0.12 * inhale + 0.12 * exhale;
        target.armL = 0.07 * inhale - 0.03 * exhale;
        target.armR = 0.05 * inhale - 0.03 * exhale;
        break;
      }
    }
    if (t < seconds) return;
    fidget = undefined;
    fidgetIn = 2.4 + world.random() * 2.6;
  };

  /** 앉은 자세 위에 기대거나 바라보는 것을 얹는다 */
  const stepSeatPose = (dt: number) => {
    if (!isSeated || act?.name !== "sit" || act.show) return;
    target.nudge = seatNudge;
    tempo.nudge = SEAT_TEMPO.nudge;
    if (!seatPose) return;
    const { left, right, kick, beat, tuck: pressed, turn, yaw, pitch, tilt, headX, headY, bend, bow, sway, stretch, headTurn = 0, rise = 0, hz, handHz } = seatPose;
    // 우산을 받치고 있으면 몸을 돌릴 때 손이 어긋난다.
    Object.assign(target, { turn: shelter ? 0 : turn, yaw, pitch, tilt, headX, headY, bend, bow, sway, stretch, headTurn, rise });
    Object.assign(tempo, SEAT_TEMPO);
    if (hz) for (const key of SEAT_BODY) tempo[key] = [hz, 1];
    if (seatPose.isShut) shut = true;
    if (seatPose.isClasping) isClasping = true;
    if (seatPose.dent) dent = seatPose.dent;
    const isOnFloor = target.kneel > 0;
    for (const [leg, way] of [["legLy", 1], ["legRy", -1]] as const) target[leg] = isOnFloor ? 0 : Math.max(-0.35, way * Math.sin(beat * 4.2)) * 3 * kick;
    tuck = pressed;
    for (const [hand, isOwn] of [[left, false], [right, true]] as const) {
      if (!hand && !handHz) continue;
      const isSwapped = !!hand?.isSwappable && isBusy(isOwn);
      const isRight = isOwn !== isSwapped;
      const lap = lapOf(isRight);
      const { x, y, k, elbow = LAP_WAY.elbow!, layer } = hand ?? { ...lap, k: 0 };
      const at = { x: lap.x + (x - lap.x) * k, y: lap.y + (y - lap.y) * k };
      const way = { elbow: LAP_WAY.elbow! + (elbow - LAP_WAY.elbow!) * k, layer: isSwapped ? 1 : layer };
      if (handHz) moveHand(isRight, at, dt, { ...way, hz: handHz });
      else putHand(isRight, at, 1, way);
    }
  };

  /** 서거나 앉아서 곁의 사람이 노는 것에 반응한다. 걷거나 말하거나 다른 동작을 하는 동안에는 쉰다 */
  const stepOnlook = (dt: number) => {
    if (!onlook) return;
    onlook.face = undefined;
    onlook.isOn = false;
    const isSitting = isSeated && act?.name === "sit" && !act.show;
    if ((act && !isSitting) || goal || drive || jump || talking || poked || mind.isDown) return;
    onlook.isOn = true;
    onlook.t += isStill ? 0 : dt;
    const { at, kind, t } = onlook;
    const { near, far, ...body } = onlookAt(kind, isStill ? 0.9 : onlook.t);
    const side = at.x >= place.x ? 1 : -1;
    // 손을 잡았거나 우산을 받치고 있으면 몸을 돌릴 때 손이 어긋난다.
    const isFree = link === 0 && shelter === 0;
    target.turn = isFree ? side * body.turn : 0;
    target.yaw = clamp((at.x - place.x) / (170 * place.scale), -0.95, 0.95) * body.gaze;
    target.pitch = clamp((at.y - place.y + (GROUND - HEAD_CENTER[1]) * place.scale) / (190 * place.scale), -0.8, 0.8) * body.gaze;
    target.tilt = side * (body.tilt ?? 0);
    target.bend = side * (body.bend ?? 0) * (isFree ? 1 : 0.4);
    target.headY = body.headY ?? 0;
    target.bow += (body.bow ?? 0) * (isFree ? 1 : 0.3);
    if (!isSitting && isFree) {
      target.rise = body.rise ?? 0;
      target.crouch = body.crouch ?? 0;
      target.stretch = body.stretch ?? 0;
    }
    const isPaired = !!near && !!far;
    for (const [hand, isRight] of [[near, side > 0], [far, side < 0]] as const) {
      // 손뼉처럼 두 손으로 하는 것은 한 손이 차 있으면 하지 않는다.
      if (!hand || (link !== 0 && link > 0 === isRight) || (isPaired && (link !== 0 || isBusy(!isRight)))) continue;
      putHand(isRight, { x: 100 + side * hand.x, y: hand.y }, hand.k, hand);
      if (kind === "clap") tempo[isRight ? "armR" : "armL"] = tempo[isRight ? "foldR" : "foldL"] = [9, 0.9];
    }
    if (kind === "clap" && !isStill && t > 0.3 && link === 0 && !isBusy(true) && !isBusy(false) && Math.floor(t / CLAP_GAP) > Math.floor((t - dt) / CLAP_GAP)) onlook.onClap();
    onlook.face = body.face;
    if (body.isShut) shut = true;
  };

  /** 말하거나 눌렸을 때 하던 것 위에 얹는 몸짓. 걷는 중에는 고개만 움직인다 */
  const stepReactions = (dt: number) => {
    const isStanding = !act && !goal && !drive && !mind.isDown;
    if (talking) {
      talking.t += dt;
      const { t, side, isLeft } = talking;
      const on = track(t, [[0, 0], [0.3, 1], [TALK_SECONDS - 0.5, 1], [TALK_SECONDS, 0]]);
      // 첫마디에 끄덕이고 말끝에 한 번 더 작게 끄덕인다.
      const nod = pulse(t, 0.04, 0.34) + 0.6 * pulse(t, 0.8, 0.34);
      if (!act?.show && !act?.duet) target.pitch += 0.24 * nod - 0.05 * on;
      if (isStanding && !isStill) {
        const canTurn = link === 0 && shelter === 0;
        if (canTurn) target.turn = side * 0.36 * on;
        target.yaw = side * 0.2 * on;
        target.tilt += (side || 1) * 0.05 * on;
        target.headY += 0.8 * nod;
        if (canTurn) {
          leanOn(isLeft ? 1 : -1, 0.6 * on);
          // 한 손을 가슴께로 들어 말에 맞춰 두 번 내민다.
          const offer = pulse(t, 0.22, 0.5) + 0.7 * pulse(t, 0.74, 0.46);
          const shown = track(t, [[0.06, 0], [0.32, 1, easeOut], [TALK_SECONDS - 0.56, 1], [TALK_SECONDS - 0.1, 0]]);
          if (side !== 0 && !isBusy(side < 0)) {
            // 듣는 쪽 손을 내밀면 붙어 선 상대와 팔이 겹쳐서, 먼 손을 가슴 앞에서 내민다.
            putHand(side < 0, { x: 100 + side * (12 * offer - 6), y: 95 - 7 * offer }, shown, { elbow: 0.3, layer: shown > 0.5 ? 1 : 0 });
          } else if (!isBusy(!isLeft)) {
            target[isLeft ? "armL" : "armR"] = (0.1 + 0.2 * offer) * shown;
            target[isLeft ? "foldL" : "foldR"] = (2.35 - 0.6 * offer) * shown;
          }
        }
      }
      if (t >= TALK_SECONDS) talking = undefined;
    }
    if (poked) {
      poked.t += dt;
      const { t, side } = poked;
      if (isStanding || act?.name === "sit") {
        // 눌린 쪽에서 밀려났다가 돌아와서, 누가 눌렀는지 그쪽을 돌아본다.
        const flinch = track(t, [[0, 0], [0.07, 1, easeOut], [0.3, -0.25], [0.5, 0]]);
        const look = track(t, [[0.16, 0], [0.38, 1, easeOut], [POKE_SECONDS - 0.3, 1], [POKE_SECONDS, 0]]);
        tempo.sway = [4.2, 0.6];
        target.sway -= side * 0.055 * flinch;
        target.bend -= side * 3.5 * flinch;
        target.headX -= side * 1.6 * flinch;
        target.tilt += side * (0.07 * look - 0.06 * flinch);
        target.yaw = side * 0.55 * look;
        target.pitch += 0.1 * look;
        if (link === 0 && shelter === 0 && isStanding) target.turn = side * 0.2 * look;
        target.armL += 0.16 * Math.max(0, flinch);
        target.armR += 0.16 * Math.max(0, flinch);
        if (t > 0.02 && t < 0.2) shut = true;
      }
      if (t >= POKE_SECONDS) poked = undefined;
    }
  };

  const snapBack = () => {
    const pull = pose.pulls[0];
    if (!grab || !pull) return;
    wobble = { at: grab.at, x: { p: pull.dx, v: 0 }, y: { p: pull.dy, v: 0 }, reach: pull.reach };
  };

  const step = (dt: number, world: IWorld) => {
    time += dt;
    fit = world.fit;
    Object.assign(target, REST);
    edgeOn = Math.max(0, edgeOn - dt / EDGE_SECONDS);
    shut = false;
    dent = undefined;
    tempo = {};
    layerL = layerR = 0;
    tuck = 0;
    isClasping = false;
    soles = undefined;
    dizzy = Math.max(0, dizzy - dt);
    ouchFor = Math.max(0, ouchFor - dt);
    const beforeX = place.x;
    const beforeY = place.y;
    const wasVx = vx;
    const wasVy = vy;
    let bob = 0;
    if (mode !== "free" || act || goal || drive || jump) {
      fidget = undefined;
      fidgetIn = FIDGET_AFTER;
    }

    if (isBack && mode !== "free") {
      // 잡히거나 떨어지는 동안에는 얼굴이 보여야 해서 옆을 지나지 않고 바로 앞을 본다.
      const side = channels.turn.p < 0 ? -1 : 1;
      isAway = false;
      flipBody();
      Object.assign(channels.turn, { p: side * Math.max(0.8, Math.abs(channels.turn.p)), v: 0 });
    }

    if (mode === "held") {
      stepHeld(dt, world);
      const k = 1 - Math.exp(-dt * 9);
      drag = { x: drag.x + ((vx - wasVx) / dt - drag.x) * k, y: drag.y + ((vy - wasVy) / dt - drag.y) * k };
      dangle(drag.x, drag.y, clamp(1.5 - grab!.heldFor * 0.6, 0.12, 1));
    } else if (mode === "air") {
      stepAir(dt, world);
      if (mode === "air") {
        // 나는 동안 팔다리와 머리카락이 지나온 쪽으로 끌린다.
        dangle(vx * AIR_DRAG, GRAVITY * 0.65 + vy * AIR_DRAG, clamp(0.9 - Math.abs(vy) / 2600, 0.35, 0.8));
        target.stretch = clamp(Math.abs(vy) / 5200, 0, 0.16);
      }
    } else if (mode === "fallen") stepFallen(dt);

    if (mode === "free" || mode === "pinched") {
      if (mode === "pinched") {
        // 잡아당기는 쪽으로 몸이 끌려간다.
        const pull = pose.pulls[0];
        if (pull && !mind.isDown) {
          // 잡힌 머리가 먼저 끌려가고 허리와 다리는 버티다가 늦게 따라간다. 반대쪽 발로 버티고 그쪽 팔을 내밀어 균형을 잡는다.
          const toward = pull.dx > 0 ? 1 : -1;
          const strain = clamp(Math.abs(pull.dx) / MAX_PULL, 0, 1);
          const isHead = pull.y < M.chin;
          Object.assign(tempo, { headX: [5, 0.7], tilt: [4, 0.6], yaw: [4, 0.8], bend: [1.9, 0.75], sway: [1.5, 0.8] });
          target.headX = isHead ? clamp(pull.dx * 0.16, -3, 3) : 0;
          target.tilt = isHead ? clamp(pull.dx * 0.009, -0.16, 0.16) : 0;
          target.bend = clamp(pull.dx * 0.34, -6.5, 6.5);
          target.sway = clamp(pull.dx * 0.0045, -0.09, 0.09);
          target.stretch = clamp(-pull.dy * 0.005, -0.09, 0.1);
          target.yaw = clamp(pull.dx * 0.025, -0.5, 0.5);
          target.crouch = 5 * strain;
          const [farArm, farFold, nearArm, nearFold, lifted] = toward > 0 ? (["armL", "foldL", "armR", "foldR", "legLy"] as const) : (["armR", "foldR", "armL", "foldL", "legRy"] as const);
          target[farArm] = 0.6 * strain + Math.sin(time * 11) * 0.06 * strain;
          target[farFold] = 0.5 * strain;
          target[nearArm] = 0.2 * strain;
          target[nearFold] = 0.7 * strain + Math.sin(time * 11 - 0.8) * 0.12 * strain;
          target[lifted] = -3 * strain;
        }
      } else if (jump) {
        jump.t += dt;
        const t = clamp(jump.t / jump.seconds, 0, 1);
        x = jump.fromX + (jump.x - jump.fromX) * t;
        ground = jump.fromGround + (jump.ground - jump.fromGround) * t;
        lift = jump.fromLift + (jump.lift - jump.fromLift) * t + jump.height * 4 * t * (1 - t);
        target.stretch = t < 0.5 ? 0.09 : 0.02;
        target.legLy = target.legRy = -9 * Math.sin(t * Math.PI);
        if (jump.seat) stepSeat(jump);
        else if (act) stepAct(dt, world);
        else target.yaw = clamp((jump.x - jump.fromX) / 60, -0.7, 0.7);
        if (jump && t >= 1) {
          const { then } = jump;
          lift = jump.lift;
          jump = undefined;
          then?.();
        }
      } else if (drive) bob = stepDrive(dt, world);
      else if (act) {
        if (act.name === "stroll") bob = stride(dt, world, 1, 0, { x, ground }, STROLL_PACE * dt);
        stepAct(dt, world);
      } else if (goal) bob = stepWalk(dt, world);
      else {
        idleFor += dt;
        if (stoodFor < FACE_FOR) target.turn = faced;
        if (!isStill) {
          target.bend = Math.sin(time * 0.9) * 1.3;
          target.tilt = Math.sin(time * 0.7) * 0.022;
          if (!mind.isDown && lift === 0 && !talking && !poked && !onlook) stepFidget(dt, world);
        }
        if (gaze && time < gaze.until) {
          target.yaw = clamp((gaze.x - x) / 110, -0.95, 0.95);
          target.pitch = clamp((gaze.y - place.y + (GROUND - HEAD_CENTER[1]) * place.scale) / 150, -0.8, 0.8);
        }
        if (idleFor > nextIdle) think(world);
      }
      if (mode === "free" && !jump) {
        stepSeatPose(dt);
        stepOnlook(dt);
        stepReactions(dt);
      }
      if ((!goal && !drive) || jump) {
        if (isBack) turnBack();
        else isAway = false;
      }
      if (goal || drive) {
        walkedFor += dt;
        stoodFor = 0;
      } else {
        stoodFor += dt;
        walkedFor = 0;
      }
      // 손을 잡고 걸으면서 몸을 숙이면 맞잡은 손이 위아래로 어긋난다.
      if (link !== 0 && (!act || act.name === "stroll")) target.sway *= LINK_LEAN;
      springTo(channels.sway, target.sway, ...(tempo.sway ?? CHANNELS.sway), dt);
      const scale = world.scaleAt(ground) * stature;
      const isStepping = !!goal || !!drive || act?.name === "stroll";
      if (!isStepping) {
        if (jump || lift !== 0 || isSeated || (act && act.t >= 0)) gait.reset();
        else gait.gather(dt, { x, ground, scale }, Math.abs(channels.turn.p) > 0.02);
      }
      // 걷다가 서거나 뛰어오를 때 몸이 한 번에 떨어지지 않게 한다.
      bobbed += (bob - bobbed) * (1 - Math.exp(-dt * (isStepping ? 30 : 14)));
      bob = bobbed - crouched();
      // 앉으면 접은 다리만큼 발바닥이 올라가서, 그만큼 몸을 내려야 발이 앉기 전의 높이에 남는다.
      // 물속 자리에 앉으면 그 자리의 lift가 잠긴 높이라서 겹쳐 내리지 않는다.
      const deep = isSeated || (jump && jump.lift !== 0) ? 0 : (world.depthAt?.(x, ground) ?? 0);
      sunk += (deep - sunk) * (1 - Math.exp(-dt * SINK_RATE));
      if (Math.abs(deep - sunk) < 0.05) sunk = deep;
      Object.assign(place, { anchorX: 100, anchorY: GROUND_Y, x: x + channels.nudge.p * scale, y: ground - lift + sunk - (bob + channels.rise.p - dropOf()) * scale, angle: channels.sway.p, scale });
      vx = (place.x - beforeX) / dt;
      vy = (place.y - beforeY) / dt;
      target.hairX = clamp(-vx * 0.04, -7, 7);
      target.hairY = clamp(-vy * 0.012, -4, 4);
      target.skirt = clamp(-vx * 0.04, -6, 6);
      target.itemL = clamp(vx * 0.004, -0.35, 0.35);
      target.itemR = target.itemL;
    } else {
      place.scale = world.scaleAt(ground) * stature;
      gait.reset();
      bobbed = 0;
    }

    if (mode === "free" && !act?.duet) bendRaisedArms();
    if (isSeated && act?.name !== "sit") isSeated = false;
    if (link !== 0 && mode === "free" && (!act || act.name === "stroll") && !jump) {
      // 출렁이다 든 팔 그림으로 넘어가면 팔이 한 번 튄다.
      tempo[link > 0 ? "armR" : "armL"] = goal || drive || act ? [8, 1] : [3.6, 0.85];
      // 몸이 기운 만큼 팔을 벌리거나 모아서 두 손이 떨어지지 않게 한다.
      const arm = linkArmOf(linkApart, linkTaller, link > 0, channels.turn.p + channels.twist.p);
      target[link > 0 ? "armR" : "armL"] = arm.angle + clamp(link * channels.sway.p * LINK_LEVEL, -0.16, 0.16);
      target[link > 0 ? "reachR" : "reachL"] = arm.reach;
      target[link > 0 ? "foldR" : "foldL"] = 0;
    }
    steadyHands();
    if (shelter && mode === "free" && !act?.duet && !act?.show) {
      if (act) {
        // 혼자 하는 동작대로 몸을 돌리면 우산을 쥔 팔꿈치가 어깨 위로 들린다.
        target.turn *= 0.2;
        target.twist *= 0.2;
        target.bend *= 0.4;
      }
      guideHand(shelter > 0, gripAt(shelter, channels.turn.p), SHELTER_ELBOW, SHELTER_HZ, dt);
    }
    for (const [i, each] of guided.entries()) {
      if (each && !each.isFresh) guided[i] = undefined;
      else if (each) each.isFresh = false;
    }

    if (mode === "free") {
      // 뒷모습에서는 turn이 거꾸로 줄어들어도 몸은 가던 쪽으로 계속 돈다.
      const drag = clamp(-channels.turn.v * (isBack ? -1 : 1) * TURN_DRAG, -5, 5);
      target.hairX += drag;
      target.skirt += drag * 0.8;
    }
    for (const key of Object.keys(CHANNELS) as TChannel[]) {
      if (key === "sway") continue;
      if ((key === "foldL" || key === "foldR") && act && !act.duet && !act.show) foldNear(channels[key], key);
      const [hz, zeta] = tempo[key] ?? CHANNELS[key];
      springTo(channels[key], target[key], hz, zeta, dt);
    }
    // 납작해지면 옆으로 퍼지고 길어지면 홀쭉해져서 부피가 같아 보인다.
    const stretch = clamp(channels.stretch.p, -0.34, 0.34);
    place.stretchY = 1 + stretch;
    place.stretchX = (1 - stretch * 0.72) * (1 - EDGE_SLIM * edgeOn);

    const shown = act && act.t >= 0 ? act.show?.shown : undefined;
    // 앞에 그리던 팔은 접은 팔이 풀릴 때까지 앞에 둔다. 동작을 도중에 그만두면 팔이 얼굴 뒤로 깜빡 넘어간다.
    const keepLayer = (wanted: TArmLayer, was: TArmLayer, fold: number): TArmLayer => (wanted !== 0 ? wanted : Math.abs(fold) > LAYER_FOLD ? was : 0);
    layerL = shown || act?.duet ? 0 : keepLayer(layerL, pose.overL, channels.foldL.p);
    layerR = shown || act?.duet ? 0 : keepLayer(layerR, pose.overR, channels.foldR.p);
    if (shown?.isShut) shut = true;
    if (shown?.dent) dent = shown.dent;

    const left = (...keys: TChannel[]) => keys.reduce((sum, key) => sum + target[key] - channels[key].p, 0);
    const finger = grab && (mode === "held" || mode === "pinched") ? toRest(place, grab.pointer.x, grab.pointer.y) : undefined;
    const { mouthOpen, ...looks } = expression.step(dt, {
      headTo: { x: left("yaw") + 0.6 * left("turn", "headTurn"), y: left("pitch") },
      look: { x: target.yaw, y: target.pitch },
      chase: finger && { x: (finger.x - CENTER.x) / CHASE, y: (finger.y - M.ecy) / CHASE },
      isIdle: mode === "free" && !act && !goal && !drive && !jump && !onlook?.isOn,
      isTired: mind.energy < 30,
      isShut: shut,
      canSpeak: act?.name !== "eat" && act?.name !== "sleep" && !MOUTH_BUSY.has(act?.show?.shown.face ?? "happy"),
      isStill,
    });
    pose.breath = isStill ? 0 : (Math.sin(time * (mind.energy < 30 ? 1.7 : 2.5)) + 1) / 2;
    // 몸을 조금 늘여 세울 때는 발을 바닥에 남긴다. 그대로 두면 온몸이 살짝 떠 보인다.
    const planted = act?.duet ? 0 : clamp(channels.rise.p, 0, 4);
    Object.assign(pose, {
      turn: channels.turn.p,
      twist: channels.twist.p,
      headTurn: channels.headTurn.p,
      rollL: 0,
      rollR: 0,
      yaw: clamp(channels.yaw.p, -1.1, 1.1),
      pitch: channels.pitch.p,
      tilt: channels.tilt.p,
      headX: channels.headX.p,
      headY: channels.headY.p,
      bend: channels.bend.p,
      armL: channels.armL.p,
      armR: channels.armR.p,
      reachL: channels.reachL.p,
      reachR: channels.reachR.p,
      foldL: channels.foldL.p,
      foldR: channels.foldR.p,
      legL: { x: channels.legLx.p, y: channels.legLy.p - crouched() + planted },
      legR: { x: channels.legRx.p, y: channels.legRy.p - crouched() + planted },
      kneeL: channels.kneeL.p,
      kneeR: channels.kneeR.p,
      sit: clamp(channels.sit.p, 0, 1),
      kneel: clamp(channels.kneel.p, 0, 1),
      hairX: channels.hairX.p,
      hairY: channels.hairY.p,
      skirt: channels.skirt.p,
      itemL: channels.itemL.p,
      itemR: channels.itemR.p,
      itemScale: Math.max(0, channels.itemScale.p),
      ...looks,
      mouthOpen: clamp(channels.mouth.p, 0.1, 1.5) * mouthOpen,
      foreL: channels.foreL.p,
      foreR: channels.foreR.p,
      gripL: clamp(channels.gripL.p, 0, 1),
      gripR: clamp(channels.gripR.p, 0, 1),
      bow: channels.bow.p,
      held: shown?.held ?? [],
      overL: shown?.overL ?? layerL,
      overR: shown?.overR ?? layerR,
      bites,
      time,
      tuck,
      isClasping,
    });
    if (gait.isPlanted) stepFeet();
    if (soles) treadFeet(soles, dt);
    else trailing = undefined;
    if (!gait.isPlanted) walkedTo = undefined;
    if (shown && !isSeated) plantFeet(shown, clamp(act!.t / PLANT_SECONDS, 0, 1));
    updatePulls(dt);
  };

  /** 프레임이 끊겨도 같은 결과가 나오게 잘게 나눠 계산한다 */
  const update = (seconds: number, world: IWorld) => {
    let left = Math.min(seconds, 0.1);
    while (left > 0.0001) {
      const dt = Math.min(left, 1 / 120);
      step(dt, world);
      left -= dt;
    }
  };

  const velocityOf = (g: IGrab, now: number) => {
    const recent = g.samples.filter(sample => now - sample.t <= 90);
    const first = recent[0];
    const last = recent.at(-1);
    if (!first || !last || last.t - first.t < 8) return { x: 0, y: 0 };
    const seconds = (last.t - first.t) / 1000;
    const v = { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
    const size = Math.hypot(v.x, v.y);
    const k = size > MAX_THROW ? MAX_THROW / size : 1;
    return { x: v.x * k, y: v.y * k };
  };

  return {
    pose,
    place,
    update,
    get mode() {
      return mode;
    },
    get act() {
      return act?.name;
    },
    get actTime() {
      return Math.max(0, act?.t ?? 0);
    },
    get actLeft() {
      return act ? act.seconds - act.t : 0;
    },
    /** 서 있는 자리. 동작하느라 잠깐 다가선 것은 넣지 않는다 */
    get x() {
      return x;
    },
    get ground() {
      return ground;
    },
    /** 둘이 겹칠 때 앞에 그릴 쪽이면 0보다 크다 */
    get front() {
      if (!act?.duet) return (link !== 0 && isLinkFront) || (isSeated && seatPose?.isFront) ? LINK_FRONT : 0;
      return isInFront(act) ? 1 : 0;
    },
    get isSeated() {
      return isSeated;
    },
    /** 우산을 든 손의 쪽. 들지 않았으면 0이다 */
    get shelter() {
      return shelter;
    },
    get isWalking() {
      return !!goal || !!drive;
    },
    /** 등을 보이는지. 그릴 때 차림을 rig의 rearOf로 바꿔야 한다 */
    get isBack() {
      return isBack;
    },
    /** 걷는 두 발이 바닥에 놓인 자리. 걷거나 발을 모으는 동안(isStepping)만 맞다 */
    get feet() {
      return gait.feet;
    },
    get isStepping() {
      return gait.isPlanted;
    },
    /** 걸으면서 발을 디딘 횟수와 마지막으로 디딘 자리. 발자국처럼 디딜 때마다 생기는 것이 쓴다 */
    get footfalls() {
      return gait.falls;
    },
    get footfall(): { x: number; ground: number } {
      return gait.fallen;
    },
    /** 걸어가는 마지막 자리. 앉은 자리에서 일어나는 동안에도 일어나서 갈 자리를 알려 준다 */
    get heading() {
      return goal ? (goal.via.at(-1) ?? goal) : jump?.heading;
    },
    /** 지금 걷는 빠르기. 서 있으면 0이다 */
    get speed() {
      return goal || drive ? speed : 0;
    },
    /** 출렁이거나 어지러운 것처럼 만진 뒤의 움직임이 남아 있는지 */
    get isLively() {
      return !!jump || !!wobble || !!talking || !!poked || dizzy > 0 || ouchFor > 0 || Math.abs(channels.stretch.v) > 0.2 || Math.abs(channels.sway.v) > 0.2;
    },
    /** 모든 관절이 멈췄는지. 움직임 줄이기에서 그리기를 쉬어도 되는지 볼 때 쓴다 */
    get isAtRest() {
      return !this.isLively && !(gaze && time < gaze.until) && Object.values(channels).every(channel => Math.abs(channel.v) < 0.04);
    },
    get lift() {
      return mode === "free" || mode === "pinched" ? lift + Math.max(0, channels.rise.p) * place.scale : Math.max(0, ground - lowest().y);
    },
    /** 물에 가라앉은 높이(화면 좌표). 물 밖이면 0이다 */
    get sunk() {
      return sunk;
    },
    /** 지금 몸에 일어난 일 때문에 잠깐 바꿔 짓는 얼굴 */
    get face(): TFace | undefined {
      if (mode === "fallen") return fallenFor < 0.5 ? "ouch" : "dizzy";
      if (ouchFor > 0) return "ouch";
      if (dizzy > 0) return "dizzy";
      if (mode === "pinched" && pose.pulls[0] && Math.hypot(pose.pulls[0].dx, pose.pulls[0].dy) > 7) return grab && grab.rubs >= 2 ? "happy" : "pinched";
      if (mode === "held") return mind.isDown ? "crying" : grab!.heldFor < 2.6 ? "surprised" : undefined;
      if (mode === "air") return mind.isDown ? "crying" : "surprised";
      if (act?.show) return act.show.shown.face;
      const acted = act && act.t >= 0 ? faceOfAct({ ...act, duet: act.duet && { isLead: act.duet.isLead, variant: act.duet.variant } }) : undefined;
      return acted ?? onlook?.face ?? (isSeated ? seatPose?.face : undefined);
    },
    setMind(next: IMindset) {
      mind = next;
      if (next.isDown) {
        leaveSeat();
        act = goal = undefined;
        isSeated = false;
        // 앉아 있었거나 앉으러 내려가던 중이면 바닥으로 내린다. 쓰러진 동안에는 다음 일을 고르지 않아서 그대로 두면 떠 있는다.
        if (mode === "free" && (jump ? jump.lift !== 0 : lift !== 0)) jumpTo({ x, ground, lift: 0 }, 0, 0.28);
      }
    },
    setHolding(next: THolding) {
      holding = isBack && (next === "left" || next === "right") ? (next === "left" ? "right" : "left") : next;
    },
    setShelter(next: -1 | 0 | 1) {
      shelter = next;
    },
    /** 손에 다시 든 물건이 작게 나타나 제 크기로 커진다 */
    popItem() {
      channels.itemScale.p = 0.2;
    },
    /** 곁에서 노는 사람에게 할 반응. 프레임마다 부르고, 그만 볼 때는 비운다 */
    setOnlook(next: IOnlook | undefined) {
      onlook = next && { ...next, t: onlook?.kind === next.kind ? onlook.t : 0 };
    },
    /** 앉아 있는 동안 얹을 자세와 옆으로 다가앉은 거리(캐릭터 좌표). 프레임마다 부르고, 앉은 동작만 남길 때는 자세를 비운다 */
    setSeatPose(next: ISeatPose | undefined, nudge: number) {
      if (!isSeated) return;
      seatPose = next;
      seatNudge = nudge;
    },
    /** 지금 하고 있는 반응. 걷거나 다른 동작을 하느라 쉬고 있으면 없다 */
    get onlooking() {
      return onlook?.isOn ? onlook.kind : undefined;
    },
    setStill(next: boolean) {
      isStill = next;
    },
    begin,
    perform,
    care,
    /** 상대와 둘이 하는 동작 중인지 */
    get isDuet() {
      return !!act?.duet;
    },
    /** 지금 하는 안무. 그만뒀는지와 손이 닿았는지를 장면 쪽에서 볼 때 쓴다 */
    get show() {
      return act?.show;
    },
    /** 앉아서 책을 읽는 것처럼 오래 이어지는 잔잔한 동작 중인지. 이때는 그리는 횟수를 줄여도 끊겨 보이지 않는다 */
    get isCalm() {
      if (!act || act.t < CALM_AFTER || act.seconds - act.t < CALM_AFTER) return false;
      return act.show ? act.show.isCalm : act.name === "sit";
    },
    /** 하던 행동을 처음으로 되돌리지 않고 지금부터 seconds만큼 더 이어 간다. 연타할 때 쓴다 */
    extend(seconds: number) {
      if (act) act.seconds = act.t + seconds;
    },
    /** 붙잡혀서 멈춰 있던 행동을 이어서 하지 않게 버린다 */
    dropAct() {
      act = undefined;
    },
    /** 가구를 쓰거나 책을 읽는 것처럼 혼자 하던 일이나, 그러러 가던 걸음을 그만둔다. 앉는 중이었으면 도로 일어서고, 앉아서 하던 것이면 손에 든 것만 놓고 잠깐 더 앉아 있다 */
    quitErrand() {
      if (jump?.isErrand) {
        jumpTo({ x: jump.fromX, ground: jump.fromGround, lift: 0 }, 6, 0.3);
        idleFor = 0;
        nextIdle = QUIT_REST;
        return;
      }
      if (goal && isOnWay) {
        goal = undefined;
        speed = 0;
        idleFor = 0;
        nextIdle = QUIT_REST;
        return;
      }
      if (!act?.show || (act.name !== "perform" && act.name !== "sit")) return;
      if (act.name === "sit") {
        act.show = undefined;
        act.seconds = Math.min(act.seconds, act.t + QUIT_SIT);
        return;
      }
      act = undefined;
      idleFor = 0;
      nextIdle = QUIT_REST;
    },
    walkTo,
    walkToMiddle,
    jumpTo,
    /** 조이스틱이 미는 방향(화면에서 오른쪽과 아래가 양수)과 가장 빠를 때의 빠르기를 넘긴다. 밀기 시작하면 하던 행동을 멈추고, 앉아 있었으면 일어난다 */
    steer(dx: number, dy: number, pace: number) {
      const isPushing = Math.hypot(dx, dy) > 0.01;
      if (!isPushing) {
        if (drive) drive = { x: 0, y: 0, pace };
        return;
      }
      if (mode !== "free") return;
      if (!drive) {
        leaveSeat();
        act = goal = undefined;
        if (isSeated || lift !== 0) {
          isSeated = false;
          if (!jump) riseTo({ x, ground: clearOf(ground) }, 0.3);
        }
      }
      drive = { x: dx, y: dy, pace };
    },
    setDriven(next: boolean) {
      isDriven = next;
    },
    /** 의자나 바닥 자리에 내려앉는다. seconds가 지나거나 조이스틱을 밀면 일어난다 */
    sitAt(to: { x: number; ground: number; lift: number }, seconds: number) {
      act = drive = undefined;
      sitDown(to, () => {
        channels.stretch.v -= isSeatHeight(to.lift) ? 0.5 : 2;
        isSeated = true;
        begin("sit", seconds);
      });
    },
    /**
     * 손을 잡은 상대가 있는 쪽을 알린다. 0이면 손을 놓는다. isFront면 나란히 선 상대보다 앞에 그린다. apart는 지금 둘의 거리(캐릭터 좌표)라서, 걷다가 벌어져도 맞잡은 손이 떨어지지 않는다.
     * taller는 상대의 키를 내 키로 나눈 값이다
     */
    setLink(side: -1 | 0 | 1, isFront = false, apart = LINK_GAP, taller = 1) {
      link = side;
      isLinkFront = isFront;
      linkApart = apart;
      linkTaller = taller;
    },
    get stature() {
      return stature;
    },
    /** stature.ts의 배율을 넘긴다 */
    setStature(next: number) {
      stature = next;
    },
    /** 앉은 자리에서 일어나 그 앞에 선다 */
    rise() {
      leaveSeat();
      act = goal = drive = undefined;
      isSeated = false;
      riseTo({ x, ground: clearOf(ground + STEP_OFF) }, 0.46);
    },
    /** 돌보기가 시작되면 하던 일을 멈추고 바로 바닥에 선다 */
    settle(world: IWorld) {
      if (mode !== "free") {
        place.angle = 0;
        standUp(world);
      }
      grab = second = undefined;
      leaveSeat();
      act = goal = jump = drive = undefined;
      isSeated = false;
      dizzy = ouchFor = shaken = 0;
      speed = walkedFor = 0;
      if (lift !== 0) jumpTo({ x, ground, lift: 0 }, 10, 0.28);
    },
    /** 걷는 범위가 바뀌어서 그 밖에 서 있게 되면 안으로 폴짝 들어온다. isSoft가 아니면 바로 옮긴다 */
    keepInside(world: IWorld, isSoft: boolean) {
      if (mode !== "free" || isSeated) return;
      const inside = (at: { x: number; ground: number }) => ({ x: clamp(at.x, world.left, world.right), ground: clamp(at.ground, world.back, world.front) });
      if (goal) Object.assign(goal, inside(goal));
      // 의자로 뛰는 중이면 내려앉을 자리를 옮기지 않는다.
      if (jump) return void (jump.lift === 0 && Object.assign(jump, inside(jump)));
      const next = inside({ x, ground });
      if (isSoft && Math.hypot(next.x - x, next.ground - ground) > 4) jumpTo({ ...next, lift: 0 }, 12, 0.4);
      else ({ x, ground } = next);
    },
    moveTo(nextX: number, nextGround: number, nextLift = 0) {
      x = nextX;
      ground = nextGround;
      lift = nextLift;
      jump = undefined;
    },
    /** 지을 얼굴을 받아 지금 보일 얼굴로 바꿔 준다. 그리는 쪽이 프레임마다 부른다 */
    wear: expression.wear,
    /** 동작도 기분도 얼굴을 정하지 않은 동안 잠깐 짓는 얼굴 */
    flash: expression.flash,
    /** 고개는 두고 눈만 돌려 본다 */
    glance: expression.glance,
    /** 말에 맞춰 입을 움직인다. 몸짓은 talk가 한다 */
    speak: expression.speak,
    lookAt(px: number, py: number, seconds = 1.6) {
      gaze = { x: px, y: py, until: time + seconds };
      if (!act && !goal && mode === "free") idleFor = Math.min(idleFor, nextIdle - seconds);
    },
    contains(px: number, py: number) {
      const p = toRest(place, px, py);
      const inHead = ((p.x - 100) / (M.a + 12)) ** 2 + ((p.y - HEAD_CENTER[1]) / (M.h / 2 + 12)) ** 2 < 1;
      return inHead || (Math.abs(p.x - 100) < BODY_HALF + 8 && p.y > M.chin && p.y < GROUND + 11);
    },
    get isGrabbed() {
      return !!grab;
    },
    grab(px: number, py: number, now: number) {
      if (mode === "fallen" || mode === "air") {
        // 떨어지는 중에 다시 받아 든다.
        const at = toRest(place, px, py);
        grab = { at, pointer: { x: px, y: py }, start: { x: px, y: py }, samples: [{ x: px, y: py, t: now }], heldFor: 0.6, rubs: 0, rubFrom: px, rubSide: 0 };
        setAnchor(at.x, at.y);
        mode = "held";
        return;
      }
      grab = { at: toRest(place, px, py), pointer: { x: px, y: py }, start: { x: px, y: py }, samples: [{ x: px, y: py, t: now }], heldFor: 0, rubs: 0, rubFrom: px, rubSide: 0 };
      wobble = undefined;
      goal = jump = drive = undefined;
      speed = 0;
      mode = "pinched";
    },
    /** 두 번째 손가락으로 다른 곳을 같이 잡는다. 양 볼을 벌리거나 모을 수 있다 */
    grabSecond(px: number, py: number) {
      if (grab) second = { at: toRest(place, px, py), pointer: { x: px, y: py } };
    },
    dragSecond(px: number, py: number) {
      if (second) second.pointer = { x: px, y: py };
    },
    releaseSecond() {
      second = undefined;
      channels.stretch.v += 1.2;
    },
    /** 손가락을 따라간다. 바닥에서 들렸으면 lifted, 좌우로 문질러 쓰다듬었으면 rubbed를 돌려준다 */
    drag(px: number, py: number, now: number, world: IWorld): "lifted" | "rubbed" | undefined {
      if (!grab) return undefined;
      grab.pointer = { x: px, y: py };
      grab.samples = [...grab.samples.filter(sample => now - sample.t <= 120), { x: px, y: py, t: now }];
      if (mode !== "pinched") return undefined;
      const side = Math.sign(px - grab.rubFrom);
      if (Math.abs(px - grab.rubFrom) > 9) {
        const isTurn = side !== grab.rubSide && grab.rubSide !== 0;
        grab.rubSide = side;
        grab.rubFrom = px;
        if (isTurn && grab.at.y < M.chin + 4) {
          grab.rubs++;
          if (grab.rubs % 2 === 0) return "rubbed";
        }
      }
      const p = toRest(place, px, py);
      const up = Math.max(0, grab.at.y - p.y) / LIFT_AT.up;
      // 아래로 누르면 바닥에 막혀 납작해질 뿐 들리지 않는다.
      const aside = Math.abs(p.x - grab.at.x) / LIFT_AT.aside;
      if (second || (grab.rubs >= 1 && up < 1) || Math.hypot(up, aside) < 1) return undefined;
      setAnchor(grab.at.x, grab.at.y);
      mode = "held";
      drag = { x: 0, y: 0 };
      talking = poked = act = undefined;
      isSeated = false;
      lift = 0;
      shaken = 0;
      // 바닥에서 뽁 하고 떨어지는 순간 몸이 한 번 출렁인다.
      channels.stretch.v += 3.2;
      spin = channels.sway.v;
      world.haptic("medium");
      return "lifted";
    },
    /** 손을 뗀다. 거의 움직이지 않았으면 tap이다 */
    release(now: number, world: IWorld): "tap" | "dropped" | "thrown" | "placed" | "snapped" | undefined {
      if (!grab) return undefined;
      const g = grab;
      const moved = Math.hypot(g.pointer.x - g.start.x, g.pointer.y - g.start.y);
      if (mode === "pinched") {
        snapBack();
        grab = second = undefined;
        mode = "free";
        idleFor = 0;
        comeDown(0.16);
        if (moved < 8 && g.rubs === 0) return "tap";
        channels.stretch.v += 1.4;
        return "snapped";
      }
      const v = velocityOf(g, now);
      snapBack();
      grab = second = undefined;
      const low = lowest().y;
      const throwSpeed = Math.hypot(v.x, v.y);
      const isUpright = Math.abs(wrap(place.angle)) < 0.7;
      if (throwSpeed < 140 && low >= world.back && isUpright) {
        ground = clamp(low, world.back, world.front);
        standUp(world);
        begin("land");
        return "placed";
      }
      startAir(v.x, v.y, spin + clamp(v.x / 260, -5, 5));
      return throwSpeed > 520 ? "thrown" : "dropped";
    },
    /** 콕 누른 자리가 움푹 들어갔다 나온다 */
    dent(px: number, py: number) {
      const at = toRest(place, px, py);
      // 얼굴은 얼굴 가운데로, 몸은 같은 높이의 몸 가운데로 밀려 들어간다.
      const isHead = at.y < M.chin;
      const dx = CENTER.x - at.x;
      const dy = isHead ? HEAD_CENTER[1] - at.y : 0;
      const size = Math.max(1, Math.hypot(dx, dy));
      wobble = { at, x: { p: (dx / size) * 5, v: 0 }, y: { p: (dy / size) * 5 + 1.5, v: 0 }, reach: PULL_REACH };
      channels.tilt.v += at.x < 100 ? 1.8 : -1.8;
      if (!isStill) poked = { t: 0, side: at.x < 100 ? -1 : 1 };
    },
    /** 말풍선이 뜰 때 고개를 끄덕이고 손짓한다. 듣는 상대가 가까우면 side 쪽으로 몸을 돌린다. beat는 어느 손을 들지 정해서 두 화면이 같은 손을 들게 한다 */
    talk(side: -1 | 0 | 1, beat = 0) {
      if (mind.isDown) return;
      const isLeft = side === 0 ? beat % 2 === 1 : side < 0;
      talking = { t: 0, side, isLeft: isBusy(!isLeft) ? !isLeft : isLeft };
    },
    /** 옷을 갈아입거나 놀랐을 때 몸을 한 번 튕긴다 */
    jolt(amount: number) {
      channels.stretch.v += amount;
    },
  };
};

export type TActor = ReturnType<typeof createActor>;