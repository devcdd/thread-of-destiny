import { CHEEK, CROWN, GROUND, HANDS, HEAD_CENTER, KNEEL_DROP, M, MOUTH_Y, SEAT_DROP, SHOULDER } from "./body.js";
import { createPerformance, FOOT, type IRoutine, type IScenery, type TPerformance } from "./routine";
import { createGait, type IFoot } from "./gait";
import { ARM_REACH, armTo, bendTo, CENTER, GROUND_Y, restPose, toRest, toStage, type IPlace, type IPose, type IPull } from "./rig";
import type { IPoint } from "./ink";
import { clamp, ease, easeBack, easeIn, easeOut, pulse, springTo, track, type ISpring } from "./timing";
import { footShift } from "./turn";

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

export type TFace = "surprised" | "dizzy" | "ouch" | "pinched" | "happy" | "sleepy" | "crying" | "bite" | "munch" | "focus" | "wince";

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
  /** 혼자 있을 때 갈 만한 곳. 가구 앞이나 위다 */
  spots: ISpot[];
  /** 음악이 나오면 춤춘다 */
  hasMusic: boolean;
  random: () => number;
  /** 연못이나 가구처럼 설 수 없는 곳이 있는 바닥에서, 가려는 자리와 가장 가까운 설 수 있는 자리를 돌려준다. 없으면 바닥 범위만 지킨다 */
  fit?: (x: number, ground: number) => { x: number; ground: number };
  /** 걸어 들어가는 물이 있는 바닥에서 그 자리의 물 깊이(화면 좌표). 그만큼 발이 가라앉고 걸음이 느려진다 */
  depthAt?: (x: number, ground: number) => number;
}

export interface ISpot {
  x: number;
  ground: number;
  /** 가구 위에 앉는 높이. 없으면 앞에 서서 본다 */
  seat?: number;
  faces: -1 | 1;
  act: TAct;
  /** 다 가서 할 일을 시작할 때 가구도 같이 움직이게 부른다 */
  onArrive?: () => void;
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
  /** 놀 것마다 따로 적은 안무(routine.ts)를 한다 */
  | "perform";

/** 돌보기는 화면(PetPage)이 정한 시간만큼 하고, 나머지는 여기 적은 시간(초)만큼 한다 */
const ACT_SECONDS: Record<TAct, number> = {
  wave: 1.9,
  hop: 0.9,
  dance: 3.2,
  yawn: 2.2,
  look: 2.4,
  sit: 6.5,
  hungry: 2.4,
  sulk: 2.6,
  admire: 2.6,
  show: 1.2,
  land: 0.45,
  eat: 2.2,
  pat: 2,
  hug: 2.2,
  love: 2.4,
  listen: 3,
  stroll: 3.8,
  sleep: 4.2,
  cheer: 1.4,
  embrace: 2.9,
  kiss: 2.2,
  blush: 2.2,
  five: 1.6,
  stroke: 2,
  reach: 1.2,
  caress: 2.7,
  petted: 2.7,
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

interface IAct {
  name: TAct;
  t: number;
  seconds: number;
  side: -1 | 1;
  duet?: IDuet;
  aim?: IPoint;
  show?: TPerformance;
}

/** 청한 쪽의 동작마다 있는 변주의 수 */
export const DUET_VARIANTS = { embrace: 3, kiss: 3, caress: 3, five: 3 } as const;

/** 둘이 하는 동작을 시작할 때 떨어져 서는 거리. 동작하는 동안에만 아래의 거리까지 다가선다. 캐릭터 그림판 단위라서 배율을 곱해 쓴다 */
export const DUO_GAP = { embrace: 66, kiss: 74, stroke: 96, five: 120 } as const;
/** 상대가 선 자리를 받지 못했을 때 떨어져 있다고 보는 거리. 아래 거리와 함께 캐릭터 그림판 단위다 */
const DUET_APART = 80;
// 동작마다 두 사람의 가운데가 이만큼 떨어지게 다가선다. 머리와 어깨의 너비가 40쯤이라서 이보다 가까우면 겹친다.
const HUG_APART = 33;
const KISS_APART = 50;
/** 마주 보고 뽀뽀하면 둘 다 고개를 내밀어서 더 떨어져 선다 */
const KISS_BOTH_APART = 70;
const PET_APART = 88;
const CHEEK_APART = 78;
const FIVE_APART = 106;
/** 안거나 입술이 닿는 때(초) */
export const HUG_AT = 0.52;
/** 안은 팔을 푸는 때(초) */
const HUG_END = 2.22;
/** 붙어 서면 머리가 겹쳐서, 볼만 닿게 머리를 바깥으로 뺀다 */
const HUG_HEAD_OUT = 4;
export const KISS_AT = 0.42;
const HUG_LIFT = 15;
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
const TIPTOE = 11;
const CROUCH = 33;
const STOOP = 6;
/** 이보다 앉으면 의자에 앉은 다리로 보여서, 무릎을 더 굽힐 때는 발을 끌어올린다 */
const CROUCH_SIT = 0.9;
/** 손을 뻗어 닿는 동작은 높이가 이만큼 어긋나도 팔로 메운다 */
const REACH_SLACK = 24;
/** 키가 다른 둘이 안을 때, 상대의 허리 높이로 팔을 옮기는 정도. 다 옮기면 작은 쪽이 만세를 한다 */
const HUG_MEET = 0.35;
/** 키의 비율이 이보다 벌어지면(로그로 잰다) 볼이 맞닿지 않고 작은 쪽의 머리가 큰 쪽의 어깨 아래에 온다 */
const CHEST_APART = 0.14;
/** 쓰다듬는 손이 얹히는 자리. 상대 그림판에서 가운데에서 내 쪽으로 잰 거리와 높이다. 상대가 내 쪽으로 기댄 만큼 정수리도 내 쪽에 와 있다 */
const PET_HAND: IPoint = { x: 10, y: 14 };
/** 쓰다듬기를 받는 쪽이 고개를 움츠리는 깊이 */
const PET_DUCK = 3;
/** 토닥이는 손이 처음 닿는 때와 그 뒤의 간격(초) */
export const PAT_FROM = 0.5;
const PAT_EVERY = 0.34;
/** 놀 것에 뻗는 손이 몸의 가운데에서 떨어지는 가장 짧은 거리 */
const AIM_OUT = M.sw + 24;
/** 볼을 잡는 손이 놓이는 자리. 상대의 가운데에서 내 쪽으로 잰 거리다 */
const CHEEK_GRIP = M.a * 0.9;
/** 눌리거나 늘어나는 볼이 둘레를 끌고 가는 크기 */
const CHEEK_SOFT = 12;
/** 볼을 잡아 늘이는 동안 볼이 청한 쪽으로 끌려 나오는 폭. 잡은 손과 늘어나는 볼이 같은 값을 쓴다 */
const cheekPull = (t: number) => (1.6 + 2.2 * (1 - Math.cos((t - 0.5) * 7.5))) * ease((t - 0.42) / 0.2) * (1 - ease((t - 2.12) / 0.12));
/** 하이파이브에서 손바닥이 만나는 높이. 위는 이마 옆이고 아래는 허리 아래다 */
const FIVE_HIGH = 20;
const FIVE_LOW = 112;
/** 작은 쪽이 팔을 다 뻗어 손바닥이 닿는, 발바닥에서 잰 높이 */
const FIVE_TOP = GROUND + 8;
/** 손바닥을 칠 때 어깨를 내미는 폭 */
const FIVE_LEAN = 4;
/** 다가서고 팔을 휘둘러 손바닥이 닿는 때(초). 아래에서 먼저 치는 변주는 따로 정한다 */
export const FIVE_AT = 0.46;
const FIVE_JUMP = 22;
const FIVE_AIR = 0.42;
/** 걷다가 시작하는 동작과 둘이 하는 동작은 이만큼(초) 서서 숨을 고른 뒤에 시작한다. 바로 시작하면 걸음이 멎기도 전에 팔부터 나간다 */
export const ACT_BEAT = 0.14;
/** 가만히 서 있을 때 가끔 하는 작은 몸짓과 그 길이(초). 동작(act)과 달리 표정과 선 자리를 바꾸지 않고, 걷거나 동작을 시작하면 바로 그만둔다 */
const FIDGET_SECONDS = { shift: 3.4, glance: 1.8, heels: 1.5, tilt: 2, swing: 2, breath: 1.9 } as const;
type TFidget = keyof typeof FIDGET_SECONDS;
const FIDGETS = Object.keys(FIDGET_SECONDS) as TFidget[];
/** 손을 잡았거나 우산을 받치고 있으면 손이 어긋나지 않게 고개만 움직인다 */
const HEAD_FIDGETS: readonly TFidget[] = ["glance", "tilt"];
/** 서고 나서 첫 몸짓까지 기다리는 시간(초) */
const FIDGET_AFTER = 2;
/** 앉아서 두 손을 얹는 무릎 */
const lapOf = (isRight: boolean): IPoint => ({ x: 100 + (isRight ? 1 : -1) * M.hipX * 1.4, y: M.yc });
/** 러그와 돗자리처럼 바닥인 자리의 lift는 0보다 조금 낮다. 이보다 깊으면 몸을 담근 물속이다 */
const FLOOR_LIFT = -12;
/** 팔꿈치를 모으고 두 손으로 볼을 받친 팔의 각도와 굽힘 */
const CUP_ARM = 0.35;
const CUP_FOLD = 3.15;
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
  then?: () => void;
}

const CHANNELS = {
  turn: [2.6, 0.95],
  twist: [6, 0.9],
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

/** 안무를 시작할 때 걷던 발을 선 자리로 모으는 시간(초) */
const PLANT_SECONDS = 0.14;

/** 뛰어오르는 동작 동안 몸이 눌리고 늘어나는 용수철. 많이 출렁이면 머리가 옆으로 퍼져 보인다 */
const LEAP_TEMPO = [4.4, 0.42] as const;
/** 뛰었다가 내려앉을 때와 들었다 놓쳐서 떨어졌을 때 몸이 눌리는 빠르기. 떨어졌을 때는 세게 떨어져도 이보다 더 눌리지 않는다 */
const LEAP_THUD = 1.1;
const DROP_THUD = 3.2;
/** 산책할 때 배경이 흘러가는 빠르기. 발걸음도 여기에 맞춘다 */
export const STROLL_PACE = 66;

/** 멀어지며 걸을 때 몸을 돌리는 정도. 뒷모습은 그림이 없어서, 마지막에 보던 쪽으로 비스듬히 돌아 안쪽으로 걸어 들어가는 것처럼 보인다 */
const AWAY_TURN = 0.75;
/** 서고 나서 걷던 쪽을 이만큼(초) 더 보고 있다가 정면으로 돌아온다 */
const FACE_FOR = 0.3;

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
  let isSeated = false;
  let act: IAct | undefined;
  let goal: { x: number; ground: number; then?: () => void; isHurry?: boolean; pace?: number; stuckFor: number; via: { x: number; ground: number }[] } | undefined;
  /** 조이스틱으로 미는 방향과 가장 빠를 때의 빠르기. 크기가 1보다 작으면 그만큼 천천히 걷는다 */
  let drive: { x: number; y: number; pace: number } | undefined;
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
  let blinkAt = 2;
  /** 1이면 눈을 뜬 것, 0이면 감은 것 */
  let lid = 1;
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
  let lastSpotX: number | undefined;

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

  /** aim은 stroke와 reach가 손을 뻗을 화면의 한 점이다 */
  const begin = (name: TAct, seconds = ACT_SECONDS[name], side: -1 | 1 = 1, duet?: IDuet, aim?: IPoint) => {
    // 둘이 하는 동작은 걸어온 쪽과 서 있던 쪽이 같이 기다려야 박자가 어긋나지 않는다.
    act = { name, t: duet || walkedFor > SETTLE_AFTER ? -ACT_BEAT : 0, seconds, side, duet, aim };
    goal = drive = undefined;
    idleFor = 0;
    if (name === "eat") {
      bites = 0;
      channels.itemScale.p = 0.2;
    }
    if (name === "hug" || name === "love") channels.itemScale.p = 0.6;
    if (name !== "sit") isSeated = false;
  };

  /** 안무를 시작한다. 놀 것이 side 쪽에 있다 */
  const perform = (routine: IRoutine, scenery: IScenery, side: -1 | 1) => {
    begin("perform", routine.seconds, side);
    act!.show = createPerformance(routine, scenery, side, {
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
      moved.x += (at.x - rest.x - footShift(hipTurn, isRight).x - moved.x) * k;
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
  /** 걷는 발을 디딘 자리에 둔다. 몸이 오르내리거나 기울거나 돌아도 디딘 발은 화면에서 움직이지 않는다 */
  const stepFeet = () => {
    const spotOf = (foot: IFoot): IPoint => ({ x: foot.x, y: foot.ground - lift + sunk + (FOOT.left.y - GROUND - foot.lift) * place.scale });
    standFeet([spotOf(gait.feet[0]), spotOf(gait.feet[1])], 1);
    pose.rollL = gait.feet[0].roll;
    pose.rollR = gait.feet[1].roll;
  };

  const jumpTo = (to: { x: number; ground: number; lift: number }, height: number, seconds: number, then?: () => void) => {
    jump = { fromX: x, fromGround: ground, fromLift: lift, ...to, height, t: 0, seconds, then };
    goal = undefined;
  };

  /** pace를 주면 그 빠르기로 걷는다. 넓은 맵에서는 방에서 걷던 빠르기로 한참 걸린다. via를 주면 그 자리들을 서지 않고 차례로 지나서 간다 */
  const walkTo = (to: { x: number; ground: number }, then?: () => void, isHurry = false, pace?: number, via: readonly { x: number; ground: number }[] = []) => {
    act = undefined;
    isSeated = false;
    drive = undefined;
    const [first = to, ...rest] = [...via, to];
    const next = { ...first, then, isHurry, pace, stuckFor: 0, via: rest };
    if (lift !== 0) return jumpTo({ x, ground: Math.max(ground, first.ground), lift: 0 }, 14, 0.38, () => (goal = next));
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

  /** 안거나 쓰다듬는 쪽은 팔이 상대 위로 가게, 뽀뽀는 받는 쪽의 볼이 입술을 덮게 앞에 그린다. 키 차이가 커서 머리가 가슴에 안기면 작은 쪽의 얼굴이 가리지 않게 앞에 둔다 */
  const isInFront = ({ name, duet }: IAct) => {
    if (name !== "embrace" || !duet?.place) return name === "blush" || (!!duet?.isLead && (name === "embrace" || name === "caress"));
    const taller = duet.place.scale / place.scale;
    return Math.abs(Math.log(taller)) > CHEST_APART ? taller > 1 : duet.isLead;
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

    const { duet, aim } = act;
    const isLead = duet?.isLead ?? true;
    const variant = duet?.variant ?? 0;
    const apart = duet ? clamp(Math.abs(duet.x - x) / place.scale, 24, 240) : DUET_APART;
    /** 지금 두 사람이 그려진 자리의 거리 */
    const between = duet?.place ? Math.abs(duet.place.x - place.x) / place.scale : apart;
    // 상대가 동작을 그만두고 가 버리면 허공에 팔을 뻗고 있지 않게 곧 끝낸다.
    if (duet?.place && between > apart + 40) act.seconds = Math.min(seconds, t + 0.3);
    const [nearArm, nearFold, farArm, farFold] = side > 0 ? (["armR", "foldR", "armL", "foldL"] as const) : (["armL", "foldL", "armR", "foldR"] as const);
    const span = (from: number, to: number) => ease((t - from) / (to - from));
    /** from부터 올라와 to까지 머물다 내려가는 정도 */
    const hold = (from: number, to: number, rise = 0.2, fall = 0.25) => ease((t - from) / rise) * (1 - ease((t - to) / fall));
    /** 두 사람의 가운데가 want만큼 떨어지게 서로 다가선다. 선 자리는 그대로 두고 그리는 자리만 옮긴다 */
    const closeTo = (want: number, k: number) => {
      target.nudge = (side * (apart - want) * k) / 2;
    };
    /** 상대의 키를 내 키로 나눈 값 */
    const taller = duet?.place ? duet.place.scale / place.scale : 1;
    const isFront = isInFront(act);
    /** 손바닥을 마주칠 높이. 키가 다르면 두 사람의 그 높이 사이의 가운데이고, 작은 쪽의 팔이 닿는 데까지만 올린다 */
    const level = (y: number) => GROUND - Math.min(((GROUND - y) * (1 + taller)) / 2, FIVE_TOP * Math.min(1, taller));
    /**
     * 두 사람의 y 높이가 slack만큼만 어긋나게, 작은 쪽은 발돋움하고 큰 쪽은 무릎을 굽힌다.
     * 작은 쪽만 올리면 떠 보이고 큰 쪽만 내리면 주저앉아 보여서 나눠 맡는다
     */
    const meetAt = (y: number, k: number, slack = 0) => {
      const apartBy = (GROUND - y) * (taller - 1);
      const gap = Math.max(0, Math.abs(apartBy) - slack);
      if (gap === 0) return;
      const tiptoe = Math.min(gap * 0.35, TIPTOE * Math.min(1, taller));
      if (apartBy > 0) {
        // 발끝은 바닥에 두고 몸만 올린다.
        target.rise += tiptoe * k;
        target.legLy += tiptoe * k;
        target.legRy += tiptoe * k;
        tempo.legLy = tempo.legRy = CHANNELS.rise;
        return;
      }
      const drop = Math.min(gap - tiptoe, CROUCH);
      const sit = Math.min(drop / SEAT_DROP, CROUCH_SIT);
      const feet = drop - sit * SEAT_DROP;
      target.sit = Math.max(target.sit, sit * k);
      target.rise -= feet * k;
      target.legLy -= feet * k;
      target.legRy -= feet * k;
      target.headY += Math.min(gap - tiptoe - drop, STOOP) * k;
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
    /** 상대의 반대쪽 팔을 내 몸 앞으로 돌려 상대에게 보낸다 */
    const wrapTo = (point: IPoint, k: number) => sendHand(side < 0, point, "out", k);
    /** 놀 것 쪽의 빈손을 aim으로 보낸다. 그 손에 든 것이 있으면 몸만 기울인다 */
    const reachOut = (rub: number, k: number) => {
      if (!aim || (holding !== "none" && holding !== (side > 0 ? "left" : "right"))) return;
      const point = toRest(place, aim.x, aim.y);
      // 앞뒤로 겹쳐 서 있으면 손이 제 가슴에 얹히지 않게 옆으로 빼고, 물에 잠겨서 놀 것이 높아도 손을 흔드는 것처럼 보이지 않게 어깨 밑에 둔다.
      reachTo({ x: 100 + side * (Math.max(AIM_OUT, side * (point.x - 100)) + rub * 5), y: Math.max(M.ys + 12, point.y) + Math.abs(rub) * 1.2 }, k);
    };
    /** 두 팔을 머리 위로 벌려 든다 */
    const cheer = (k: number) => {
      // 상대 쪽 팔은 상대의 팔과 엇갈리지 않게 더 세운다.
      target[nearArm] += (2.5 - target[nearArm]) * k;
      target[farArm] += (2.2 - target[farArm]) * k;
      for (const fold of [nearFold, farFold]) target[fold] += (0.35 - target[fold]) * k;
    };
    const hop = (height: number, seconds: number) => jumpTo({ x, ground, lift: 0 }, height, seconds, () => (channels.stretch.v -= LEAP_THUD));
    /** 안고 있던 하트가 작은 하트로 흩어진다. 돌보기가 끝나면 든 하트가 바로 없어져서, 그 직전에 터뜨려 사라진 까닭을 보여 준다 */
    const burst = () => {
      const from = toStage(place, 100, 82);
      // 얼굴을 지나가지 않게 양옆으로 퍼진다.
      for (let n = 0; n < 6; n++) {
        const out = n < 3 ? -1 : 1;
        const up = 0.15 + (n % 3) * 0.32;
        world.emit("heart", from.x + out * 10 * place.scale, from.y, { vx: out * Math.cos(up) * 170, vy: -Math.sin(up) * 150, size: 0.55 + (n % 2) * 0.2 });
      }
    };

    switch (name) {
      case "perform":
        act.t = act.show!.step(t, dt, world);
        break;
      case "wave": {
        const swing = Math.sin(t * 15);
        if (holding === "both") {
          // 두 손이 다 차 있으면 든 물건을 좌우로 흔들어 인사한다.
          target.armL = (0.6 + swing * 0.5) * fade;
          target.armR = (0.6 - swing * 0.5) * fade;
          target.tilt = Math.sin(t * 7.5) * 0.08 * fade;
          break;
        }
        const isLeft = holding === "right" || shelter > 0;
        const lean = isLeft ? -1 : 1;
        // 위팔을 옆으로 들고 아래팔을 세워 손이 머리 옆에 오게 하고, 머리를 반대쪽으로 기울여 자리를 낸다.
        const up = track(t, [[0, 0], [0.1, -0.16, easeOut], [0.34, 1, easeBack], [seconds - 0.42, 1], [seconds - 0.12, 0]]);
        const on = clamp(up, 0, 1);
        const flap = Math.sin((t - 0.34) * 13) * on;
        tempo[isLeft ? "foldL" : "foldR"] = [5.5, 0.6];
        target[isLeft ? "armL" : "armR"] = 1.2 * up + 0.04 * flap;
        target[isLeft ? "foldL" : "foldR"] = (1.5 + 0.3 * flap) * on;
        target[isLeft ? "armR" : "armL"] = 0.06 * on;
        target.tilt = -lean * (0.09 * on - 0.02 * flap);
        target.headX = -lean * 1.5 * on;
        target.bend = -1.5 * lean * on;
        target.sway = lean * (0.03 * on + 0.01 * flap);
        target.rise = 2.5 * on;
        target.stretch = -0.04 * Math.max(0, -up) + 0.03 * on;
        break;
      }
      case "cheer":
      case "hop":
      case "show": {
        // 뛰기 전에 무릎을 굽혔다가 펴면서 튀어 오른다.
        const isCrouching = t < 0.16 || (name === "cheer" && t > 0.62 && t < 0.76);
        tempo.stretch = LEAP_TEMPO;
        if (isCrouching) {
          target.stretch = -0.03;
          target.crouch = 12;
          tempo.crouch = [5, 0.9];
        }
        if (passed(0.18, dt)) jumpTo({ x, ground, lift: 0 }, name === "show" ? 15 : 24, 0.44, () => absorb(LEAP_THUD));
        const up = clamp((t - 0.14) / 0.12, 0, 1) * clamp(left / 0.3, 0, 1);
        // 만세는 두 팔을 머리 위로 벌려 든다. 새 옷을 보여 줄 때는 옷이 가리지 않게 옆으로만 벌리고 손끝을 세운다.
        const [height, fold] = name === "cheer" ? [2.2, 0.35] : name === "show" ? [0.7, 0.5] : [0.5, 0.35];
        // 웅크릴 때는 팔꿈치를 뒤로 빼 둔다.
        target.armL = target.armR = t < 0.16 ? 0.14 : height * up;
        target.foldL = target.foldR = t < 0.16 ? -0.5 : fold * up;
        if (name === "show" && passed(0.45, dt)) for (const dx of [-34, 32]) world.emit("sparkle", at.x + dx * place.scale, at.y + 62 * place.scale);
        if (name === "cheer" && passed(0.76, dt)) jumpTo({ x, ground, lift: 0 }, 24, 0.44, () => absorb(LEAP_THUD));
        break;
      }
      case "dance": {
        // 다리와 허리가 박자를 먼저 타고 윗몸, 머리, 팔 순서로 늦게 따라가서 몸이 물결친다.
        const beat = t * Math.PI * 2 * 1.05;
        const start = track(t, [[0, 0], [0.12, -0.35], [0.4, 1, easeBack]]);
        const groove = clamp(start, 0, 1) * clamp(left / 0.25, 0, 1);
        const bounce = Math.abs(Math.sin(beat - 0.3));
        target.sway = Math.sin(beat) * 0.09 * groove;
        target.bend = Math.sin(beat - 0.6) * 5 * groove;
        target.tilt = Math.sin(beat - 1.1) * 0.13 * groove;
        target.stretch = (bounce * 0.04 - 0.01) * groove - 0.03 * Math.max(0, -start);
        // 박자마다 무릎을 굽혔다 편다.
        target.crouch = 5.5 * (1 - bounce) * groove + 8 * Math.max(0, -start);
        tempo.crouch = [6, 0.8];
        target.rise = 1.5 * bounce * groove;
        target.armL = (0.4 + Math.sin(beat - 1.6) * 0.3) * groove;
        target.armR = (0.4 - Math.sin(beat - 1.6) * 0.3) * groove;
        target.foldL = (1.3 + Math.sin(beat - 1.9) * 0.5) * groove;
        target.foldR = (1.3 - Math.sin(beat - 1.9) * 0.5) * groove;
        target.legLy = Math.max(0, Math.sin(beat + 0.3)) * -13 * groove;
        target.legRy = Math.max(0, -Math.sin(beat + 0.3)) * -13 * groove;
        target.kneeL = -0.6;
        target.kneeR = 0.6;
        target.yaw = Math.sin(beat * 0.5 - 0.4) * 0.45 * groove;
        if (every(0.75, dt)) world.emit("note", at.x + (world.random() - 0.5) * 76 * place.scale, at.y + 8);
        break;
      }
      case "yawn": {
        // 숨을 들이쉬며 천천히 기지개를 켰다가 내쉬면서 툭 내려온다.
        const up = ease(t / 0.75) * (1 - ease((t - 1.4) / 0.3));
        const after = ease((t - 1.45) / 0.2) * clamp(left / 0.3, 0, 1);
        target.armL = target.armR = 2.45 * up + Math.sin(t * 24) * 0.02 * up;
        // 두 손이 귀 옆을 지나 올라가고 내려온다.
        target.foldL = target.foldR = 0.5 * up + 1.7 * Math.sin(Math.PI * up);
        target.stretch = 0.09 * up - 0.05 * after;
        target.pitch = -0.6 * up + 0.35 * after;
        target.tilt = 0.07 * up;
        target.mouth = 0.3 + up;
        break;
      }
      case "look": {
        // 고개가 먼저 돌고 몸과 팔이 한 박자씩 늦게 따라간다. 한쪽을 살핀 뒤 고개를 낮췄다가 반대쪽으로 넘어간다.
        const end = seconds - 0.34;
        const cross = end * 0.42;
        const turn = (u: number) => track(u, [[0, 0], [0.1, -0.14], [0.36, 1, easeOut], [cross, 1], [cross + 0.34, -1], [end - 0.12, -1], [end + 0.26, 0]]);
        const [head, body, arms] = [turn(t), turn(t - 0.1), turn(t - 0.2)];
        const dip = pulse(t, cross - 0.04, 0.42);
        target.yaw = 0.95 * head;
        target.pitch = -0.24 * Math.abs(head) + 0.34 * dip;
        target.bend = 4.5 * body;
        target.sway = 0.03 * body;
        target.tilt = 0.05 * body;
        // 멀리 보려고 발돋움한다.
        target.rise = 2.5 * Math.abs(body) * (1 - dip);
        target.stretch = 0.03 * Math.abs(body) - 0.03 * dip;
        target.armL = 0.12 * Math.max(0, arms) - 0.05 * Math.max(0, -arms);
        target.armR = 0.12 * Math.max(0, -arms) - 0.05 * Math.max(0, arms);
        break;
      }
      case "hungry": {
        // 배가 울리면 움찔하고, 배를 내려다보며 두 손을 모았다가 한숨을 쉰다.
        const GROWL = 0.5;
        const out = clamp(left / 0.3, 0, 1);
        const droop = track(t, [[0, 0], [0.3, 0.64], [GROWL, 0.6], [GROWL + 0.24, 1, easeOut]]) * out;
        const hands = track(t, [[GROWL + 0.1, 0], [GROWL + 0.36, 1, easeBack]]) * out;
        const sigh = seconds - 1.1;
        const inhale = pulse(t, sigh, 0.46);
        const exhale = track(t, [[sigh + 0.3, 0], [sigh + 0.56, 1, easeOut]]) * out;
        target.pitch = 0.58 * droop - 0.3 * inhale + 0.1 * exhale;
        target.headY = 1.6 * droop + 1.2 * exhale;
        target.tilt = 0.07 * exhale;
        target.stretch = -0.03 * droop + 0.035 * inhale - 0.025 * exhale + Math.sin(t * 9) * 0.008 * droop;
        target.sway = Math.sin(t * 2.6) * 0.02 * droop;
        // 두 손으로 배를 문지른다.
        for (const isRight of [false, true]) {
          const rub = Math.sin(t * 6) * (isRight ? -3 : 3);
          sendHand(isRight, { x: 100 + (isRight ? 5 : -5), y: M.yw + 9 + rub }, "out", hands);
        }
        target.mouth = 1 + 0.4 * pulse(t, sigh + 0.28, 0.4);
        if (passed(GROWL, dt)) {
          world.say("꼬르륵…");
          channels.stretch.v -= 0.5;
        }
        break;
      }
      case "sulk": {
        // 흥 하고 고개부터 돌리고 몸이 뒤따른다. 발을 두 번 구른 뒤 슬쩍 돌아봤다가 다시 돌린다.
        const out = clamp(left / 0.3, 0, 1);
        const away = (u: number) => track(u, [[0, 0], [0.1, -0.18], [0.3, 1, easeOut]]);
        const peek = pulse(t, seconds - 1.25, 0.66);
        const head = (away(t) - 0.6 * peek) * out;
        const body = away(t - 0.12) * out;
        const arms = away(t - 0.22) * out;
        const stomp = Math.max(pulse(t, 0.62, 0.22), pulse(t, 0.9, 0.22));
        target.yaw = -0.95 * side * head;
        target.pitch = -0.22 * head + 0.16 * peek;
        target.tilt = -0.05 * side * body;
        target.bend = -4 * side * body;
        target.sway = 0.03 * side * body;
        target.stretch = 0.03 * body;
        target.legRy = -12 * stomp * out;
        // 두 손을 허리에 얹고, 발을 구를 때 팔꿈치가 들썩인다.
        for (const isRight of [false, true]) sendHand(isRight, { x: 100 + (isRight ? 1 : -1) * M.ww * 1.15, y: M.yw + 14 - 3 * stomp }, "out", arms);
        for (const at of [0.84, 1.12]) if (passed(at, dt)) channels.stretch.v -= 0.6;
        break;
      }
      case "admire": {
        // 고개가 먼저 가고 몸을 내밀어 들여다본다. 두 손을 앞에 모으고 좋아서 몸을 들썩인다.
        const out = clamp(left / 0.3, 0, 1);
        const head = track(t, [[0, 0], [0.08, -0.12], [0.3, 1, easeOut]]) * out;
        const body = track(t, [[0.16, 0], [0.5, 1, easeBack]]) * out;
        const arms = track(t, [[0.3, 0], [0.64, 1, easeBack]]) * out;
        const bob = t > 0.7 ? Math.max(0, Math.sin((t - 0.7) * 8)) * body : 0;
        target.yaw = 0.85 * side * head;
        target.pitch = 0.15 * head;
        target.bend = 7 * side * body;
        target.sway = 0.03 * side * body;
        target.rise = 2 * body + 1.5 * bob;
        target.stretch = 0.02 * body + 0.025 * bob;
        target.tilt = Math.sin(t * 5) * 0.05 * body;
        for (const isRight of [false, true]) sendHand(isRight, { x: 100 + (isRight ? 4 : -4), y: M.yw + 2 - 3 * bob }, "out", arms);
        if (passed(Math.min(0.9, seconds * 0.6), dt)) world.emit(world.random() < 0.5 ? "heart" : "sparkle", at.x + side * (M.a + 12) * place.scale, at.y + 10 * place.scale);
        break;
      }
      case "sit": {
        const isOnFloor = lift < 0 && lift > FLOOR_LIFT;
        target.sit = 1;
        target.kneel = isOnFloor ? 1 : 0;
        if (holding !== "both") for (const isRight of [false, true]) sendHand(isRight, lapOf(isRight), "out", ease(t / 0.3));
        target.legLy = isOnFloor ? 0 : Math.sin(t * 5.4) * 3.2;
        target.legRy = -target.legLy;
        target.tilt = Math.sin(t * 1.5) * 0.05;
        target.stretch = -0.03;
        break;
      }
      case "land": {
        // 떨어진 힘을 무릎으로 받으면서 팔을 벌려 균형을 잡고, 일어서며 내린다.
        const down = 1 - ease(t / (seconds * 0.85));
        tempo.stretch = LEAP_TEMPO;
        tempo.crouch = [6, 0.8];
        tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [5, 0.75];
        target.stretch = -0.03 * down;
        target.crouch = 10 * down;
        target.armL = target.armR = 0.5 * down;
        target.foldL = target.foldR = 0.7 * down;
        target.legLx = -7 * down;
        target.legRx = 7 * down;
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
      case "pat": {
        // 손길이 닿으면 머리를 내밀고, 쓸어 주는 쪽으로 머리가 먼저 가고 몸이 한 박자 늦게 따라 흔들린다.
        const on = track(t, [[0, 0], [0.24, 1, easeOut], [seconds - 0.34, 1], [seconds - 0.04, 0]]);
        const stroke = Math.sin(t * 9.5);
        target.tilt = stroke * 0.1 * on;
        target.headX = stroke * 1.3 * on;
        target.headY = (0.8 + Math.abs(stroke) * 0.6) * on;
        target.sway = Math.sin(t * 9.5 - 0.9) * 0.022 * on;
        target.stretch = (-0.028 - Math.abs(stroke) * 0.01) * on;
        target.pitch = 0.22 * on;
        target.armL = target.armR = 0.05 * on;
        if (every(0.62, dt)) world.emit(world.random() < 0.6 ? "heart" : "note", floatAt().x, floatAt().y);
        // 손을 떼면 눌렸던 몸이 폴짝 펴진다.
        if (passed(seconds - 0.14, dt)) channels.stretch.v += 0.6;
        break;
      }
      case "hug": {
        // 하트를 턱 밑까지 끌어안고 볼을 댄 채 천천히 흔들다가 두 번 꼭 끌어안는다. 몸을 키웠다 줄이지 않는다.
        const up = track(t, [[0, 0], [0.14, -0.22, easeOut], [0.46, 1, easeBack], [seconds - 0.5, 1], [seconds - 0.18, 0]]);
        const hugging = track(t, [[0.3, 0], [0.55, 1], [seconds - 0.5, 1], [seconds - 0.25, 0]]);
        const squeeze = hugging * (pulse(t, 0.62, 0.62) + pulse(t, 1.38, 0.62));
        const rock = Math.sin((t - 0.46) * 2.9) * hugging;
        tempo.stretch = [4.2, 0.55];
        tempo.armL = tempo.armR = [3.2, 0.6];
        target.armL = (1.25 + 0.12 * rock) * up + 0.1 * squeeze;
        target.armR = (1.25 - 0.12 * rock) * up + 0.1 * squeeze;
        target.pitch = 0.5 * hugging + 0.2 * squeeze;
        target.headY = 1.8 * hugging + squeeze;
        target.sway = rock * 0.055;
        target.tilt = Math.sin((t - 0.46) * 2.9 - 0.7) * 0.1 * hugging;
        target.stretch = -0.03 * Math.max(0, -up) + 0.02 * hugging - 0.06 * squeeze;
        target.itemScale = 1 - 0.1 * squeeze;
        if (hugging > 0.4) shut = true;
        if (passed(0.9, dt) || passed(1.66, dt)) for (const out of [-1, 1]) world.emit("heart", at.x + out * 24 * place.scale, at.y + 18 * place.scale, { vx: out * 70, vy: -120, size: 0.9 });
        if (passed(seconds - 0.2, dt)) channels.stretch.v += 0.8;
        if (passed(seconds - 0.06, dt)) burst();
        break;
      }
      case "love": {
        // 하트를 턱 밑으로 들어 내밀고, 두근두근 뛰는 박자에 하트가 커지고 몸이 들썩인다.
        const up = track(t, [[0, 0], [0.12, -0.2, easeOut], [0.42, 1, easeBack], [seconds - 0.45, 1], [seconds - 0.15, 0]]);
        const on = clamp(up, 0, 1);
        const beat = (t - 0.5) % 0.66;
        const thump = t < 0.5 ? 0 : (pulse(beat, 0, 0.18) + 0.6 * pulse(beat, 0.2, 0.18)) * on;
        tempo.itemScale = [7, 0.6];
        tempo.stretch = [4.4, 0.5];
        tempo.armL = tempo.armR = [3.2, 0.6];
        target.itemScale = 1 + thump * 0.2;
        target.armL = target.armR = up;
        target.rise = 1.5 * thump;
        target.stretch = -0.03 * Math.max(0, -up) + 0.015 * on + 0.03 * thump;
        target.tilt = Math.sin((t - 0.42) * 3.3) * 0.08 * on;
        target.sway = Math.sin((t - 0.42) * 3.3 - 0.7) * 0.03 * on;
        if (every(0.16, dt)) {
          // 얼굴을 가리지 않게 양옆으로 퍼진다.
          const out = world.random() < 0.5 ? -1 : 1;
          world.emit("heart", place.x + out * 28 * place.scale, place.y - 122 * place.scale, { vx: out * (50 + world.random() * 130), vy: -110 - world.random() * 90, size: 0.7 + world.random() * 0.8 });
        }
        if (passed(seconds - 0.06, dt)) burst();
        break;
      }
      case "listen": {
        // 앉은 채 몸이 먼저 흔들리고 머리와 팔이 뒤따른다. 처음과 끝은 천천히 들고 난다.
        const on = ease(t / 0.6) * ease(left / 0.4);
        const beat = t * Math.PI * 2 * 0.72;
        const kick = Math.sin(beat * 2 + 0.4) * 4 * on;
        target.sit = 1;
        target.sway = Math.sin(beat) * 0.05 * on;
        target.bend = Math.sin(beat - 0.5) * 2 * on;
        target.tilt = Math.sin(beat - 0.9) * 0.14 * on;
        target.legLy = kick;
        target.legRy = -kick;
        // 무릎에 얹은 두 손으로 박자를 탄다.
        if (holding !== "both") for (const isRight of [false, true]) sendHand(isRight, lapOf(isRight), "out", on);
        target.armL += Math.sin(beat - 1.4) * 0.14 * on;
        target.armR -= Math.sin(beat - 1.4) * 0.14 * on;
        break;
      }
      case "stroll":
        // 걸음이 stride에서 다 정해진다.
        break;
      case "embrace": {
        const kind = variant % DUET_VARIANTS.embrace;
        // 받는 쪽은 한 박자 늦게 따라 해서 둘이 거울처럼 움직이지 않는다.
        const u = t - (isLead ? 0 : 0.07);
        const open = track(u, [[0, 0], [0.2, 1, easeOut], [HUG_AT - 0.14, 1], [HUG_AT + 0.05, 0, easeIn]]);
        const near = track(t, [[0.16, 0], [HUG_AT, 1, easeIn], [HUG_END, 1], [HUG_END + 0.44, 0]]);
        const held = track(t, [[HUG_AT - 0.03, 0], [HUG_AT + 0.1, 1, easeOut], [HUG_END - 0.06, 1], [HUG_END + 0.2, 0]]);
        const squeeze = held * (pulse(u, HUG_AT + 0.16, 0.66) + 0.6 * pulse(u, HUG_AT + 1.02, 0.6));
        /** 팔을 풀고 물러서며 서로 바라보는 정도 */
        const parted = track(t, [[HUG_END, 0], [HUG_END + 0.26, 1, easeOut], [seconds - 0.16, 1], [seconds, 0]]);
        tempo.nudge = [7, 1];
        tempo.stretch = [4.2, 0.5];
        tempo.armL = tempo.armR = [3.1, 0.62];
        tempo.yaw = [2.2, 0.85];
        closeTo(HUG_APART, near);
        // 두 걸음에 다가서고 두 걸음에 물러선다. 다가설 때는 뒤로 갈수록 빨라져서 폭 안긴다.
        const walk = t < HUG_AT ? Math.sin(clamp((t - 0.16) / (HUG_AT - 0.16), 0, 1) * Math.PI * 2) : -Math.sin(clamp((t - HUG_END) / 0.44, 0, 1) * Math.PI * 2);
        target.legLy = -9 * Math.max(0, walk);
        target.legRy = -9 * Math.max(0, -walk);
        target.rise = 1.5 * Math.abs(walk);
        target[nearArm] = 0.5 * open + 0.16 * parted;
        target[nearFold] = 0.9 * open + 0.3 * parted;
        target[farArm] = 0.8 * open + 0.16 * parted;
        target[farFold] = 0.5 * open + 0.3 * parted;
        // 두 팔로 상대의 허리를 두른다. 앞에 선 쪽의 팔은 상대 앞을 지나고, 뒤에 선 쪽의 팔은 등 뒤로 돌아가 가린다.
        const around = (inward: number, y: number): IPoint => {
          const point = onMate(inward, y);
          return { x: point.x, y: y + (point.y - y) * HUG_MEET };
        };
        reachTo(around(isFront ? -11 : -4, M.yw - 3), held);
        wrapTo(around(9 - 2 * squeeze, M.yw + 9), held);
        const facing = track(t, [[0, 0], [0.2, 1, easeOut], [seconds - 0.22, 1], [seconds, 0]]);
        // 앞에 선 쪽은 상대에게 얼굴을 묻고, 뒤에 선 쪽은 가리지 않게 얼굴을 조금 돌려 볼을 내준다.
        target.yaw = side * (0.6 * facing - (isFront ? 0.12 : 0.8) * held);
        target.pitch = (isFront ? 0.16 : 0.05) * held;
        target.bend = side * (3 * near - 2.5 * open * (1 - held));
        target.headX = -side * HUG_HEAD_OUT * held;
        // 둘의 머리가 같은 쪽으로 기울어서, 기대는 머리를 상대가 받아 준다.
        target.tilt = (isFront ? side : -side) * (0.07 + 0.03 * squeeze) * held;
        target.stretch = 0.045 * open * (1 - held) - 0.055 * squeeze;
        // 머리가 겹치기 시작할 때부터 물러설 때까지 눌려 있다.
        tuck = side * ease(near * 1.6);
        const cheeks = clamp(1 - Math.abs(Math.log(taller)) / CHEST_APART, 0, 1);
        if (held > 0.05 && cheeks > 0) dent = { x: 100 + side * CHEEK_GRIP, y: CHEEK[1], dx: -side * (1.4 + 1.4 * squeeze) * held * cheeks, dy: 0, reach: CHEEK_SOFT };
        if (passed(HUG_AT, dt)) {
          channels.stretch.v -= 0.9;
          world.haptic("medium");
          if (isLead) for (const out of [-1, 1]) world.emit("heart", at.x + side * (between / 2) * place.scale, at.y + 10 * place.scale, { vx: out * 90, vy: -150, size: 1 });
        }
        if (isLead && held > 0.5 && every(0.32, dt)) world.emit("heart", at.x + side * (between / 2 + (world.random() - 0.5) * 50) * place.scale, at.y + 2 * place.scale, { size: 0.8 + world.random() * 0.6 });
        if (kind === 1) {
          // 청한 쪽이 상대를 번쩍 안아 올렸다가 내려놓는다. 들기 전에 무릎을 굽혀 힘을 모은다.
          const dip = pulse(t, 0.86, 0.3);
          const up = track(t, [[1.0, 0], [1.26, 1, easeBack], [1.84, 1], [2.04, 0, easeIn]]);
          if (isLead) {
            target.bend = side * 3 * near - side * 5 * up;
            target.sway = -side * 0.06 * up;
            target.stretch += -0.035 * dip + 0.05 * up;
          } else {
            target.rise += HUG_LIFT * up;
            target.legLy = Math.sin(t * 13) * 6 * up - 6 * up;
            target.legRy = -Math.sin(t * 13) * 6 * up - 6 * up;
            target.stretch += 0.06 * up;
            if (passed(2.04, dt)) {
              channels.stretch.v -= 0.9;
              world.emit("dust", place.x, ground - 4);
            }
          }
          break;
        }
        if (kind === 2) {
          // 청한 쪽이 폴짝 뛰어들어서 둘이 휘청했다가 볼을 비빈다.
          const toward = isLead ? side : -side;
          if (isLead) target.rise = 12 * pulse(t, 0.14, HUG_AT - 0.1);
          target.nudge += toward * 7 * track(t, [[HUG_AT, 0], [HUG_AT + 0.14, 1, easeOut], [HUG_AT + 0.7, 0]]);
          if (passed(HUG_AT, dt)) channels.sway.v += toward * 1.3;
          target.headX += Math.sin((t - HUG_AT) * 11) * 1.1 * held * (isLead ? 1 : 0.4) * (1 - parted);
          break;
        }
        // 꼭 안은 채 둘이 같은 쪽으로 천천히 흔들린다.
        target.sway = Math.sin((t - HUG_AT) * 2.7) * 0.05 * held;
        break;
      }
      case "kiss": {
        const kind = variant % DUET_VARIANTS.kiss;
        const near = hold(0, 1.15, 0.3, 0.4);
        // 0: 볼에 한 번, 1: 볼에 세 번, 2: 둘이 마주 본다.
        const isBoth = kind === 2;
        const pecks = kind === 1 ? [KISS_AT, KISS_AT + 0.34, KISS_AT + 0.68] : [KISS_AT];
        const last = pecks.at(-1)!;
        const lean = kind === 1 ? 0.62 * hold(0.08, last + 0.1, 0.26, 0.3) + 0.38 * Math.max(...pecks.map(peck => hold(peck - 0.12, peck + 0.03, 0.11, 0.14))) : hold(0.08, isBoth ? 1.05 : 0.9, KISS_AT - 0.1, 0.3);
        closeTo(isBoth ? KISS_BOTH_APART : KISS_APART, near);
        target.yaw = side * (1.05 * Math.min(1, lean * 1.3) + 0.45 * span(last + 0.35, last + 0.6) * fade);
        target.bend = side * 8 * lean;
        target.headX = side * 2 * lean;
        target.tilt = side * 0.13 * lean;
        target.stretch = 0.05 * lean;
        target.mouth = 1 - 0.65 * lean;
        shut = lean > 0.35;
        // 고개만 내밀지 않게 몸도 기울이고, 발돋움하면서 뒷발을 든다.
        target.sway = side * 0.035 * lean;
        target.rise = 2.5 * lean;
        target[side > 0 ? "legLy" : "legRy"] = -13 * lean;
        target[side > 0 ? "legLx" : "legRx"] = -side * 5 * lean;
        meetAt(MOUTH_Y, near);
        for (const peck of pecks) {
          if (!passed(peck, dt)) continue;
          const lips = mouth();
          world.emit("heart", lips.x + side * 6 * place.scale, lips.y - 8 * place.scale, { vx: side * 26, vy: -90, size: pecks.length > 1 ? 0.8 : 1.2 });
          world.haptic("soft");
          channels.stretch.v += 0.5;
        }
        // 떨어진 뒤에는 수줍어서 몸을 꼰다.
        const shy = hold(last + 0.5, 2, 0.2, 0.2);
        target.sway += Math.sin(t * 9) * 0.035 * shy;
        target.armL = target.armR = -0.05 * Math.max(shy, lean);
        if (isBoth) {
          if (passed(1.3, dt)) hop(13, 0.34);
          cheer(hold(1.3, 1.75, 0.12, 0.2));
        }
        break;
      }
      case "blush": {
        const kind = variant % DUET_VARIANTS.kiss;
        const near = hold(0, 1.15, 0.3, 0.4);
        const isBoth = kind === 2;
        const pecks = kind === 1 ? [KISS_AT, KISS_AT + 0.34, KISS_AT + 0.68] : [KISS_AT];
        const last = pecks.at(-1)!;
        closeTo(isBoth ? KISS_BOTH_APART : KISS_APART, near);
        // 앞에 그리는 쪽이라, 상대 쪽 뒷머리를 숨기지 않으면 뽀뽀하는 얼굴을 덮는다.
        tuck = side * ease(near * 1.6);
        meetAt(MOUTH_Y, near);
        const press = Math.max(...pecks.map(peck => hold(peck - 0.04, peck + (pecks.length > 1 ? 0.08 : 0.4), 0.07, 0.16)));
        if (isBoth) {
          const lean = hold(0.08, 1.05, KISS_AT - 0.1, 0.3);
          target.yaw = side * 1.05 * Math.min(1, lean * 1.3);
          target.bend = side * 6 * lean;
          target.headX = side * 1.5 * lean;
          target.tilt = side * 0.1 * lean;
          target.mouth = 1 - 0.65 * lean;
          shut = lean > 0.35;
          if (passed(1.3, dt)) hop(13, 0.34);
          cheer(hold(1.3, 1.75, 0.12, 0.2));
          break;
        }
        // 볼이 눌리고, 깜짝 놀라 움찔한 다음 두 손으로 볼을 받치고 좋아한다.
        if (press > 0.02) dent = { x: 100 + side * CHEEK_GRIP, y: CHEEK[1], dx: -side * 2.6 * press, dy: 0, reach: CHEEK_SOFT };
        target.yaw = -side * 0.12 * near;
        target.tilt = -side * 0.05 * press;
        target.headX = -side * press;
        target.rise += 5 * hold(KISS_AT, KISS_AT + 0.12, 0.06, 0.2);
        if (passed(KISS_AT, dt)) channels.stretch.v += 1.5;
        const glad = hold(last + 0.5, 2, 0.2, 0.22);
        // 볼에 닿는 순간 어깨가 움찔한다.
        target.armL = target.armR = Math.max(CUP_ARM * glad, 0.12 * press);
        target.foldL = target.foldR = CUP_FOLD * glad;
        target.tilt += Math.sin(t * 10.5) * 0.06 * glad;
        target.stretch = -0.03 * glad;
        if (glad > 0.4 && every(0.3, dt)) world.emit("heart", floatAt().x, floatAt().y, { size: 0.7 + world.random() * 0.5 });
        break;
      }
      case "stroke": {
        // 만지는 쪽으로 몸을 기울이고 손을 얹어 쓸어 준다. 낮은 것일수록 더 숙인다.
        const low = aim ? clamp((toRest(place, aim.x, aim.y).y - M.yw) / (M.yc - M.yw), 0, 1) : 0.5;
        const rub = Math.sin(t * 9.5);
        target.yaw = 0.7 * side * fade;
        target.pitch = (0.2 + 0.2 * low) * fade;
        target.bend = (4 + 8 * low) * side * fade;
        target.sway = (0.03 + 0.06 * low) * side * fade;
        target.legLy = target.legRy = target.rise = -12 * low * fade;
        tempo.rise = CHANNELS.legLy;
        reachOut(rub, fade);
        break;
      }
      case "reach": {
        // 몸을 살짝 젖혔다가 손을 쭉 내밀고, 닿은 채로 잠깐 머문다.
        const out = track(t, [[0, 0], [0.12, -0.15, easeOut], [0.34, 1, easeBack], [seconds - 0.4, 1], [seconds - 0.08, 0]]);
        target.yaw = 0.75 * side * fade;
        target.pitch = 0.1 * fade;
        target.bend = 5 * side * out;
        target.sway = 0.04 * side * out;
        reachOut(0, clamp(out, 0, 1));
        break;
      }
      case "caress": {
        const kind = variant % DUET_VARIANTS.caress;
        const on = hold(0.3, 2.15, 0.25, 0.3);
        target.yaw = side * 0.7 * fade;
        if (kind === 2) {
          // 볼을 잡고 말랑말랑 늘인다. 당기면 손이 늘어나는 볼과 같이 내 쪽으로 온다.
          closeTo(CHEEK_APART, hold(0, 2.3, 0.3, 0.35));
          meetAt(CHEEK[1], hold(0, 2.3, 0.3, 0.35), REACH_SLACK);
          const pull = cheekPull(t);
          reachTo(onMate(CHEEK_GRIP + pull, CHEEK[1] + 1), on);
          // 당길 때는 몸도 같이 젖힌다.
          target.bend = side * 4 * on;
          target.sway = -side * 0.008 * pull * on;
          target.tilt = -side * 0.08 * on;
          tuck = side * ease(on * 1.6);
          break;
        }
        closeTo(PET_APART, hold(0, 2.3, 0.3, 0.35));
        // 몸을 기울여, 앉아서 기대 온 머리에 손을 얹고 내려다본다.
        target.bend = side * 6 * on;
        target.sway = side * 0.03 * on;
        target.tilt = side * 0.07 * on;
        target.pitch = 0.3 * on;
        // 앉은 머리까지도 손이 닿지 않는 큰 상대에게는 발돋움한다.
        if (taller > 1) meetAt(PET_HAND.y, on, REACH_SLACK);
        tuck = side * ease(on * 1.6);
        const beat = (t - PAT_FROM) / PAT_EVERY;
        // 0: 머리를 좌우로 문지른다, 1: 토닥토닥 두드린다.
        const rub = kind === 1 ? 0 : Math.sin((t - 0.4) * 8.5);
        const up = kind === 1 ? Math.abs(Math.sin(beat * Math.PI)) : 0;
        reachTo(onMate(PET_HAND.x + rub * 5 + up, PET_HAND.y + Math.abs(rub) * 1.2 - up * 7), on);
        if (kind === 1 && on > 0.8 && Math.floor(beat) !== Math.floor(beat - dt / PAT_EVERY)) {
          const hand = mateAt(PET_HAND.x, PET_HAND.y - 10);
          world.emit("sparkle", hand.x, hand.y, { size: 0.7, vy: -80 });
          world.haptic("light");
        }
        if (kind === 0 && on > 0.6 && every(0.46, dt)) world.emit("note", mateAt(PET_HAND.x, 0).x, mateAt(PET_HAND.x, 0).y, { size: 0.9 });
        break;
      }
      case "petted": {
        const kind = variant % DUET_VARIANTS.caress;
        if (kind === 2) {
          closeTo(CHEEK_APART, hold(0, 2.3, 0.3, 0.35));
          meetAt(CHEEK[1], hold(0, 2.3, 0.3, 0.35), REACH_SLACK);
          const on = hold(0.42, 2.12, 0.2, 0.12);
          tuck = side * ease(hold(0.3, 2.15, 0.25, 0.3) * 1.6);
          const pull = cheekPull(t);
          // 놓으면 볼이 출렁이며 돌아간다.
          const wobble = Math.sin((t - 2.12) * 26) * Math.exp(-(t - 2.12) * 9) * (t > 2.12 ? 1 : 0);
          dent = { x: 100 + side * CHEEK_GRIP, y: CHEEK[1], dx: side * (pull + 2 * wobble), dy: -0.5 * on, reach: CHEEK_SOFT };
          target.tilt = side * 0.014 * pull;
          target.bend = side * 0.4 * pull;
          // 두 팔을 굽혀 파닥거린다.
          target.armL = 0.3 * on + Math.sin(t * 13) * 0.08 * on;
          target.armR = 0.3 * on - Math.sin(t * 13) * 0.08 * on;
          target.foldL = 1.1 * on + Math.sin(t * 13) * 0.4 * on;
          target.foldR = 1.1 * on - Math.sin(t * 13) * 0.4 * on;
          if (passed(2.2, dt)) world.emit("heart", floatAt().x, floatAt().y, { size: 1 });
          break;
        }
        closeTo(PET_APART, hold(0, 2.3, 0.3, 0.35));
        // 몸을 누르는 대신 앉으면서 고개를 움츠리고 몸과 머리를 손 쪽으로 기댄다.
        const down = hold(0.1, 2.2, 0.26, 0.26);
        target.sit = target.kneel = down;
        target.stretch = -0.035 * down;
        target.headY = PET_DUCK * down;
        target.sway = side * 0.06 * down;
        target.bend = side * 5 * down;
        for (const isRight of [false, true]) sendHand(isRight, lapOf(isRight), "out", down);
        tuck = side * ease(down * 1.6);
        if (kind === 1) {
          const beat = (t - PAT_FROM) / PAT_EVERY;
          const tap = Math.abs(Math.cos(beat * Math.PI)) ** 3 * (t > PAT_FROM ? 1 : 0);
          target.tilt = side * 0.16 * down;
          target.headY += 1.2 * tap * down;
          target.pitch = (0.3 + 0.2 * tap) * down;
        } else {
          target.tilt = side * 0.16 * down + Math.sin((t - 0.4) * 8.5) * 0.035 * down;
          target.pitch = 0.3 * down;
        }
        if (passed(2.3, dt)) {
          channels.stretch.v += 0.5;
          world.emit("heart", floatAt().x, floatAt().y, { size: 1 });
        }
        break;
      }
      case "five": {
        // 손바닥이 겹치지 않게 손 두께만큼 덜 내민다.
        const palm = (y: number, back = 0): IPoint => ({ x: 100 + side * (between / 2 - 3 - back), y: level(y) });
        const clap = (y: number, size: number) => {
          channels.stretch.v += 1.3;
          world.haptic(size > 1.2 ? "medium" : "light");
          if (!isLead) return;
          const hit = toStage(place, 100 + (side * between) / 2, level(y));
          world.emit("pop", hit.x, hit.y, { vx: 0, vy: 0, size });
          for (const out of [-1, 0, 1]) world.emit("star", hit.x + out * 8 * place.scale, hit.y - 6 * place.scale, { vx: out * 150, vy: out === 0 ? -290 : -210, size: 0.6 * size });
        };
        /** 어깨만 내밀고 머리는 제자리에 둬서 두 머리가 붙지 않는다 */
        const lean = (k: number) => {
          target.bend = side * FIVE_LEAN * k;
          target.headX = -side * FIVE_LEAN * k;
        };
        target.yaw = side * 0.62 * fade;
        // 팔이 느리게 따라가면 치는 순간에 두 손이 닿지 않는다.
        tempo[nearFold] = [6, 0.8];
        tempo[nearArm] = [4.6, 0.6];
        const kind = variant % DUET_VARIANTS.five;
        if (kind === 1) {
          // 같이 뛰어올라 공중에서 친다.
          closeTo(FIVE_APART, hold(0, 1.2, 0.25, 0.3));
          const crouch = hold(0, 0.2, 0.12, 0.06);
          tempo.stretch = LEAP_TEMPO;
          if (crouch > 0) target.stretch = -0.1 * crouch;
          if (passed(0.24, dt)) jumpTo({ x, ground, lift: 0 }, FIVE_JUMP, FIVE_AIR, () => (channels.stretch.v -= LEAP_THUD));
          const back = span(FIVE_AT, FIVE_AT + 0.1) * (1 - span(FIVE_AT + 0.1, 0.72));
          const swing = span(0.24, 0.38) * (1 - span(0.6, 0.78));
          lean(swing);
          reachTo(palm(FIVE_HIGH, back * 14), swing);
          target[nearArm] -= 0.16 * crouch;
          target[farArm] = -0.16 * crouch + 0.6 * swing;
          target[farFold] = 0.8 * swing;
          if (passed(FIVE_AT, dt)) clap(FIVE_HIGH, 1.5);
          if (passed(0.24 + FIVE_AIR, dt) && isLead) world.emit("dust", place.x + (side * between * place.scale) / 2, ground - 4);
          cheer(hold(0.9, 1.3, 0.14, 0.2));
          break;
        }
        if (kind === 2) {
          // 아래에서 한 번, 위에서 한 번 친다.
          const LOW = 0.36;
          const HIGH = 0.84;
          closeTo(FIVE_APART, hold(0, 1.3, 0.25, 0.3));
          const low = hold(0.14, LOW + 0.03, 0.18, 0.14);
          const high = hold(0.62, HIGH + 0.12, 0.18, 0.2);
          lean(Math.max(low, high));
          reachTo(palm(FIVE_LOW), low);
          reachTo(palm(FIVE_HIGH, span(HIGH, HIGH + 0.1) * 12), high);
          target[nearArm] -= 0.16 * hold(0.46, 0.6, 0.1, 0.08);
          target.stretch = -0.05 * low + 0.04 * high;
          if (passed(LOW, dt)) clap(FIVE_LOW, 1.1);
          if (passed(HIGH, dt)) clap(FIVE_HIGH, 1.5);
          if (passed(1.08, dt)) hop(15, 0.36);
          cheer(hold(1.08, 1.4, 0.12, 0.18));
          break;
        }
        closeTo(FIVE_APART, hold(0, 1.25, 0.25, 0.3));
        // 손을 번쩍 들고 몸을 뒤로 뺐다가 휘둘러 치고, 맞은 손은 튕겨 나온다.
        const wind = hold(0, 0.26, 0.16, 0.12);
        const swing = span(0.26, 0.4) * (1 - span(0.6, 0.76));
        const back = span(FIVE_AT, FIVE_AT + 0.08);
        lean(swing);
        target[nearArm] = 1.35 * wind;
        target[nearFold] = 1.5 * wind;
        reachTo(palm(FIVE_HIGH, back * 16), swing);
        target.bend += side * -5 * wind * (1 - swing);
        target.stretch = -0.08 * wind * (1 - swing);
        if (passed(FIVE_AT, dt)) clap(FIVE_HIGH, 1.5);
        if (passed(0.8, dt)) hop(17, 0.38);
        cheer(hold(0.66, 1.28, 0.16, 0.2));
        break;
      }
      case "sleep":
        target.pitch = -0.1;
        break;
    }
    if (t >= seconds) {
      const wasSitting = name === "sit";
      act = undefined;
      nextIdle = 0.9 + world.random() * 1.6;
      if (wasSitting && lift !== 0) {
        isSeated = false;
        jumpTo({ x, ground: Math.min(world.front, ground + 5), lift: 0 }, 16, 0.4, () => absorb(1.4));
      }
    }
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
    faced = Math.abs(across) < AWAY_TURN * away ? facing * AWAY_TURN * away : across;
    target.turn = faced;
    target.yaw = 0.25 * towardX;
    target.pitch = -0.28 * away;

    /** 지금 몸이 돌아선 정도. 도는 동안 팔과 기울기가 몸을 앞질러 가지 않는다 */
    const turn = clamp(channels.turn.p, -1, 1);
    const front = 1 - Math.abs(turn);
    // 왼발이 앞에 닿는 때에 오른팔이 가장 앞에 있다. 팔은 용수철이 늦는 만큼 앞당긴다.
    const swing = Math.cos(2 * Math.PI * (phase + 0.03 + 0.02 * run));
    target.twist = -0.15 * swing * size;
    // 손을 잡고 뛰면 남은 팔을 크게 저어 상대를 치지 않는다.
    const pump = link === 0 ? run : run * 0.3;
    tempo.armL = tempo.armR = tempo.foldL = tempo.foldR = [7, 0.9];
    for (const isRight of [false, true]) {
      const ahead = isRight ? swing : -swing;
      const side = isRight ? turn : -turn;
      // 뛸 때는 팔꿈치를 접고 어깨부터 크게 흔든다.
      const arm = side * (ahead * (0.5 + 0.2 * pump) + 0.02 - 0.16 * pump) * size + front * (0.07 + 0.06 * pump + (0.05 + 0.08 * pump) * ahead) * size;
      const fold = side * (0.22 + 1.4 * pump + (ahead + 1) * (0.12 + 0.08 * pump)) * size - front * (ahead + 1) * (0.2 + 0.34 * pump) * size;
      target[isRight ? "armR" : "armL"] = arm;
      target[isRight ? "foldR" : "foldL"] = fold;
      // 정면으로 걸을 때 앞뒤로 나간 팔은 짧아 보인다.
      target[isRight ? "reachR" : "reachL"] = 1 - front * (ahead > 0 ? 0.14 : -0.06) * ahead * size;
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

  /** 꾸미는 동안 서 있을 방 가운데로 걸어가고, 닿으면 then을 부른다. 이미 가운데면 걷지 않고 false다 */
  const walkToMiddle = (world: IWorld, then?: () => void) => {
    const middle = (world.left + world.right) / 2;
    if (Math.abs(x - middle) <= 12) return false;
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
    const roll = world.random();
    if (mind.fullness <= 25 && roll < 0.35) return begin("hungry");
    if (mind.energy <= 30 && roll < 0.35) return begin("yawn");
    if (mind.happiness <= 20 && roll < 0.35) return begin("sulk", undefined, world.random() < 0.5 ? -1 : 1);
    // 같은 가구만 되풀이해서 찾아가지 않는다.
    const spots = world.spots.filter(each => each.x !== lastSpotX);
    if (roll < 0.34 && spots.length > 0) {
      const spot = pick(spots, world.random);
      lastSpotX = spot.x;
      walkTo(spot, () => {
        spot.onArrive?.();
        if (spot.seat === undefined) return begin(spot.act, undefined, spot.faces);
        jumpTo({ x: spot.x, ground: spot.ground, lift: spot.seat }, 24, 0.5, () => {
          spot.onArrive?.();
          channels.stretch.v -= 2;
          isSeated = true;
          begin("sit", 5 + world.random() * 5);
        });
      });
      return;
    }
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
      const isRough = ouchFor > 0 || shaken > 1.4;
      standUp(world);
      begin("land");
      if (isRough) dizzy = Math.max(dizzy, 1.3);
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
      case "shift":
        // 한쪽 다리에 무게를 싣고 반대쪽 발은 느슨하게 둔다.
        target.sway += side * 0.035 * on;
        target.bend -= side * 3 * on;
        target.tilt += side * 0.03 * on;
        target[side > 0 ? "legLy" : "legRy"] = -2.4 * on;
        target[side > 0 ? "legLx" : "legRx"] = -side * 4 * on;
        break;
      case "glance": {
        // 고개가 먼저 돌고 몸이 조금 따라간다.
        const turn = (u: number) => track(u, [[0, 0], [0.08, -0.1], [0.34, 1, easeOut], [seconds - 0.55, 1], [seconds - 0.15, 0]]);
        target.yaw = side * 0.62 * turn(t);
        target.pitch = -0.08 * turn(t);
        target.bend += side * 1.4 * turn(t - 0.14);
        break;
      }
      case "heels": {
        // 발돋움으로 두 번 들썩인다.
        const up = pulse(t, 0.1, 0.6) + pulse(t, 0.75, 0.6);
        target.rise = 2.6 * up;
        target.stretch = 0.03 * up;
        target.armL = target.armR = -0.05 * on;
        break;
      }
      case "tilt":
        target.tilt += side * 0.085 * on;
        target.headX = side * 0.8 * on;
        target.pitch = -0.06 * on;
        break;
      case "swing": {
        // 심심해서 두 팔을 번갈아 살랑거린다.
        const swing = Math.sin(t * 5.2) * on;
        target.armL = 0.03 * on + 0.09 * swing;
        target.armR = 0.03 * on - 0.09 * swing;
        target.sway += 0.012 * swing;
        break;
      }
      case "breath": {
        // 크게 숨을 들이쉬었다가 어깨를 떨구며 내쉰다.
        const inhale = pulse(t, 0, 0.9);
        const exhale = track(t, [[0.7, 0], [1.05, 1, easeOut], [seconds, 0]]);
        target.stretch = 0.035 * inhale - 0.022 * exhale;
        target.pitch = -0.12 * inhale + 0.1 * exhale;
        target.armL = target.armR = 0.05 * inhale - 0.05 * exhale;
        break;
      }
    }
    if (t < seconds) return;
    fidget = undefined;
    fidgetIn = 2.4 + world.random() * 2.6;
  };

  const snapBack = () => {
    const pull = pose.pulls[0];
    if (!grab || !pull) return;
    wobble = { at: grab.at, x: { p: pull.dx, v: 0 }, y: { p: pull.dy, v: 0 }, reach: pull.reach };
  };

  const step = (dt: number, world: IWorld) => {
    time += dt;
    Object.assign(target, REST);
    shut = false;
    dent = undefined;
    tempo = {};
    tuck = 0;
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

    if (mode === "held") {
      stepHeld(dt, world);
      dangle((vx - wasVx) / dt, (vy - wasVy) / dt, clamp(1.5 - grab!.heldFor * 0.6, 0.12, 1));
    } else if (mode === "air") {
      stepAir(dt, world);
      if (mode === "air") {
        dangle(0, GRAVITY * 0.7, 0.8);
        target.stretch = clamp(Math.abs(vy) / 5200, 0, 0.16);
      }
    } else if (mode === "fallen") stepFallen(dt);

    if (mode === "free" || mode === "pinched") {
      if (mode === "pinched") {
        // 잡아당기는 쪽으로 몸이 끌려간다.
        const pull = pose.pulls[0];
        if (pull && !mind.isDown) {
          target.bend = clamp(pull.dx * 0.4, -7, 7);
          target.sway = clamp(pull.dx * 0.006, -0.12, 0.12);
          target.stretch = clamp(-pull.dy * 0.005, -0.09, 0.1);
          target.yaw = clamp(pull.dx * 0.025, -0.5, 0.5);
        }
      } else if (jump) {
        jump.t += dt;
        const t = clamp(jump.t / jump.seconds, 0, 1);
        x = jump.fromX + (jump.x - jump.fromX) * t;
        ground = jump.fromGround + (jump.ground - jump.fromGround) * t;
        lift = jump.fromLift + (jump.lift - jump.fromLift) * t + jump.height * 4 * t * (1 - t);
        target.stretch = t < 0.5 ? 0.09 : 0.02;
        target.legLy = target.legRy = -9 * Math.sin(t * Math.PI);
        if (act) stepAct(dt, world);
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
          if (!mind.isDown && lift === 0) stepFidget(dt, world);
        }
        if (gaze && time < gaze.until) {
          target.yaw = clamp((gaze.x - x) / 110, -0.95, 0.95);
          target.pitch = clamp((gaze.y - place.y + (GROUND - HEAD_CENTER[1]) * place.scale) / 150, -0.8, 0.8);
        }
        if (idleFor > nextIdle) think(world);
      }
      if (goal || drive) {
        walkedFor += dt;
        stoodFor = 0;
      } else {
        stoodFor += dt;
        walkedFor = 0;
      }
      // 손을 잡고 걸으면서 몸을 숙이면 맞잡은 손이 위아래로 어긋난다.
      if (link !== 0 && !act) target.sway *= LINK_LEAN;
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
    if (link !== 0 && mode === "free" && !act && !jump) {
      // 출렁이다 든 팔 그림으로 넘어가면 팔이 한 번 튄다.
      tempo[link > 0 ? "armR" : "armL"] = goal || drive ? [8, 1] : [3.6, 0.85];
      // 몸이 기운 만큼 팔을 벌리거나 모아서 두 손이 떨어지지 않게 한다.
      const arm = linkArmOf(linkApart, linkTaller, link > 0, channels.turn.p + channels.twist.p);
      target[link > 0 ? "armR" : "armL"] = arm.angle + clamp(link * channels.sway.p * LINK_LEVEL, -0.16, 0.16);
      target[link > 0 ? "reachR" : "reachL"] = arm.reach;
      target[link > 0 ? "foldR" : "foldL"] = 0;
    }
    steadyHands();
    if (shelter && mode === "free" && !act?.duet && !act?.show) {
      const at = gripAt(shelter, channels.turn.p);
      const grip = bendTo(shelter > 0, at.x, at.y, "down", channels.bend.p, ARM_REACH, channels.turn.p + channels.twist.p);
      target[shelter > 0 ? "armR" : "armL"] = grip.angle;
      target[shelter > 0 ? "reachR" : "reachL"] = grip.reach;
      target[shelter > 0 ? "foldR" : "foldL"] = grip.fold;
    }

    for (const key of Object.keys(CHANNELS) as TChannel[]) {
      if (key === "sway") continue;
      const [hz, zeta] = tempo[key] ?? CHANNELS[key];
      springTo(channels[key], target[key], hz, zeta, dt);
    }
    // 납작해지면 옆으로 퍼지고 길어지면 홀쭉해져서 부피가 같아 보인다.
    const stretch = clamp(channels.stretch.p, -0.34, 0.34);
    place.stretchY = 1 + stretch;
    place.stretchX = 1 - stretch * 0.72;

    const shown = act && act.t >= 0 ? act.show?.shown : undefined;
    if (shown?.isShut) shut = true;
    if (shown?.dent) dent = shown.dent;

    // 가끔 두 번 잇달아 깜빡인다.
    if (time > blinkAt) blinkAt = time + (world.random() < 0.18 ? 0.3 : 2.2 + world.random() * 3.6);
    const isTurning = Math.abs(channels.yaw.v) > 7;
    const isShut = (blinkAt - time < 0.08 && !isStill) || isTurning || shut;
    lid = clamp(lid + (isShut ? -dt / 0.05 : dt / 0.1), 0, 1);
    pose.breath = isStill ? 0 : (Math.sin(time * (mind.energy < 30 ? 1.7 : 2.5)) + 1) / 2;
    // 몸을 조금 늘여 세울 때는 발을 바닥에 남긴다. 그대로 두면 온몸이 살짝 떠 보인다.
    const planted = act?.duet ? 0 : clamp(channels.rise.p, 0, 4);
    Object.assign(pose, {
      turn: channels.turn.p,
      twist: channels.twist.p,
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
      blink: lid,
      mouthOpen: clamp(channels.mouth.p, 0.1, 1.5),
      foreL: channels.foreL.p,
      foreR: channels.foreR.p,
      gripL: clamp(channels.gripL.p, 0, 1),
      gripR: clamp(channels.gripR.p, 0, 1),
      bow: channels.bow.p,
      held: shown?.held ?? [],
      overL: shown?.overL ?? 0,
      overR: shown?.overR ?? 0,
      bites,
      time,
      tuck,
    });
    if (gait.isPlanted) stepFeet();
    if (shown) plantFeet(shown, clamp(act!.t / PLANT_SECONDS, 0, 1));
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
      if (!act?.duet) return link !== 0 && isLinkFront ? LINK_FRONT : 0;
      return isInFront(act) ? 1 : 0;
    },
    get isSeated() {
      return isSeated;
    },
    get isWalking() {
      return !!goal || !!drive;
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
    /** 걸어가는 마지막 자리 */
    get heading() {
      return goal && (goal.via.at(-1) ?? goal);
    },
    /** 지금 걷는 빠르기. 서 있으면 0이다 */
    get speed() {
      return goal || drive ? speed : 0;
    },
    /** 출렁이거나 어지러운 것처럼 만진 뒤의 움직임이 남아 있는지 */
    get isLively() {
      return !!jump || !!wobble || dizzy > 0 || ouchFor > 0 || Math.abs(channels.stretch.v) > 0.2 || Math.abs(channels.sway.v) > 0.2;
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
      if (act?.name === "land" || act?.name === "cheer" || act?.name === "dance" || act?.name === "show") return "happy";
      if (act?.name === "embrace") return act.duet?.variant === 2 && !act.duet.isLead && act.t > HUG_AT - 0.1 && act.t < HUG_AT + 0.4 ? "surprised" : "happy";
      if (act?.name === "five" || act?.name === "caress") return "happy";
      if (act?.name === "petted") return act.duet?.variant === 2 && act.t > 0.5 && act.t < 2.12 ? "pinched" : "happy";
      if (act?.name === "blush" && act.duet?.variant !== 2 && act.t > KISS_AT) return act.duet?.variant !== 1 && act.t < 1 ? "surprised" : "happy";
      if ((act?.name === "kiss" || act?.name === "blush") && act.t > 1.25) return "happy";
      if (act?.name === "yawn") return "sleepy";
      if (act?.show) return act.show.shown.face;
      return undefined;
    },
    setMind(next: IMindset) {
      mind = next;
      if (next.isDown) {
        act = goal = undefined;
      }
    },
    setHolding(next: THolding) {
      holding = next;
    },
    setShelter(next: -1 | 0 | 1) {
      shelter = next;
    },
    /** 손에 다시 든 물건이 작게 나타나 제 크기로 커진다 */
    popItem() {
      channels.itemScale.p = 0.2;
    },
    setStill(next: boolean) {
      isStill = next;
    },
    begin,
    perform,
    /** 지금 하는 안무. 그만뒀는지와 손이 닿았는지를 장면 쪽에서 볼 때 쓴다 */
    get show() {
      return act?.show;
    },
    /** 하던 행동을 처음으로 되돌리지 않고 지금부터 seconds만큼 더 이어 간다. 연타할 때 쓴다 */
    extend(seconds: number) {
      if (act) act.seconds = act.t + seconds;
    },
    /** 붙잡혀서 멈춰 있던 행동을 이어서 하지 않게 버린다 */
    dropAct() {
      act = undefined;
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
        act = goal = undefined;
        if (isSeated || lift !== 0) {
          isSeated = false;
          if (!jump) jumpTo({ x, ground, lift: 0 }, 12, 0.26);
        }
      }
      drive = { x: dx, y: dy, pace };
    },
    setDriven(next: boolean) {
      isDriven = next;
    },
    /** 의자나 바닥 자리로 폴짝 뛰어 앉는다. seconds가 지나거나 조이스틱을 밀면 일어난다 */
    sitAt(to: { x: number; ground: number; lift: number }, seconds: number) {
      act = drive = undefined;
      jumpTo(to, 22, 0.42, () => {
        channels.stretch.v -= 2;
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
    /** 돌보기가 시작되면 하던 일을 멈추고 바로 바닥에 선다 */
    settle(world: IWorld) {
      if (mode !== "free") {
        place.angle = 0;
        standUp(world);
      }
      grab = second = undefined;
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
      act = undefined;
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
    },
    /** 옷을 갈아입거나 놀랐을 때 몸을 한 번 튕긴다 */
    jolt(amount: number) {
      channels.stretch.v += amount;
    },
  };
};

export type TActor = ReturnType<typeof createActor>;