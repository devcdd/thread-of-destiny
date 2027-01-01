import type { TMark } from "@/features/pet/actor";
import { CROWN, GROUND, KNEEL_DROP, M, MOUTH_Y, SEAT_DROP, SHOULDER } from "@/features/pet/body.js";
import type { ISeatHand, ISeatPose } from "@/features/pet/seatPose";
import type { TSky } from "@/features/pet/stageRoom";
import { clamp, ease, pulse, track } from "@/features/pet/timing";
import type { ISeat, TSeatKind, TVenueId } from "./venues";

/**
 * 만나기에서 앉아 있는 동안의 모습. 둘이 한 자리에 나란히 앉으면 다가앉아서 기대거나 손을 포개거나 같은 데를 보고, 혼자면 둘러보며 옆자리를 권한다.
 * 두 화면이 저마다 셈해도 같은 모습이 되게 난수를 쓰지 않고 자리, 칸, 키, 둘이 같이 앉은 지 지난 시간만 본다
 */

/** 자리는 캐릭터 좌표다 */
export interface ISeatMark {
  mark: TMark;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
}
export interface ISeatCue {
  pose: ISeatPose;
  /** 앉은 칸에서 옆으로 다가앉은 거리 */
  nudge: number;
  /** 동작하는 동안에만 더 붙는 거리 */
  closer: number;
  /** 이번 프레임에 띄울 표시 */
  marks: ISeatMark[];
}

/** 앉아서 바라볼 것 */
export type TSight = "stars" | "water" | "petals" | "frost" | "fire" | "sky" | "room";

const WATERSIDE: ReadonlySet<TVenueId> = new Set(["beach", "lake", "harbor", "river", "falls"]);
/** 불을 마주 보고 앉는 자리. 캠핑장의 통나무는 모닥불이 등 뒤에 있어서 뺀다 */
const FIRESIDE: ReadonlySet<string> = new Set(["camp/chairA", "camp/chairB", "beach/logLeft", "beach/logRight"]);
export const sightOf = (venue: { id: TVenueId; isHome: boolean }, seatId: string, sky: TSky | null | undefined): TSight => {
  if (venue.isHome) return "room";
  if (FIRESIDE.has(`${venue.id}/${seatId}`)) return "fire";
  if (venue.id === "snow" || sky?.kind === "snow") return "frost";
  if (sky?.night && (sky.kind === "clear" || sky.kind === "partly")) return "stars";
  if (venue.id === "blossom") return "petals";
  return WATERSIDE.has(venue.id) ? "water" : "sky";
};

/** 둘이 닿게 앉았을 때 한 사람이 차지하는 폭의 반 */
export const HALF = 24;
/** 이보다 떨어진 칸(장소의 배율로 나눈 거리)은 사이에 탁자가 있거나 배의 양쪽 끝이라서 다가앉지 않는다 */
const SCOOT_MAX = 145;
/** 몸이 저마다 따로 움직이거나 물에 잠긴 자리. 손을 포개거나 기대면 떨어진다 */
const LOOSE: ReadonlySet<TSeatKind> = new Set(["swing", "ride", "bath"]);
/** 다가앉아 손을 포개거나 기댈 수 있는 자리인지. 두 화면이 같은 답을 내게 키는 보지 않는다 */
export const isCozySeat = ({ kind, slots }: Pick<ISeat, "kind" | "slots">, scale: number) => slots.length > 1 && !LOOSE.has(kind) && Math.abs(slots[0]! - slots[1]!) / scale < SCOOT_MAX;

/** 나란히 앉고 나서 두 번에 걸쳐 다가앉는 때와, 첫 모습을 시작하는 때(초) */
const SCOOT = { from: 2.2, rest: 2.75, again: 3.15, to: 3.7 } as const;
export const COZY_FROM = 4.2;
/** 한 모습을 이어 가는 시간(초)의 가장 짧은 것과 더해질 폭 */
const HOLD = { min: 10, spread: 5 } as const;
/** 크게 들거나 상대의 등 뒤로 두르는 손을 옮기는 빠르기. 각도로 옮기면 내릴 때 접힌 팔이 휘둘린다 */
const HAND_HZ = 4;
const COME = 1.3;
const LEAVE = 1;

export type TCozy = "lean" | "hands" | "wrap" | "eyes" | "view";
const CLOSE: readonly TCozy[] = ["lean", "view", "hands", "eyes", "wrap", "view"];
const APART: readonly TCozy[] = ["view", "eyes"];

/** 두 화면이 같은 자리에서 같은 차례를 고르게 자리의 이름으로 정한 수 */
const seedOf = (seat: string) => [...seat].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 100_003, 7);
const roll = (seed: number, n: number) => {
  const v = Math.sin(seed * 0.0137 + n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

export interface ICozyBeat {
  kind: TCozy;
  n: number;
  /** 이 모습을 시작한 지 지난 시간과 이어 갈 시간(초) */
  u: number;
  seconds: number;
}
/** 나란히 앉은 지 t초에 둘이 하는 것. 붙어 앉으면 먼저 기대고, 그 뒤로는 자리마다 다른 데서 이어진다 */
export const cozyBeatAt = (t: number, seat: string, isClose: boolean): ICozyBeat | undefined => {
  if (t < COZY_FROM) return undefined;
  const seed = seedOf(seat);
  const list = isClose ? CLOSE : APART;
  const first = isClose ? (seed % (list.length - 1)) + 1 : 0;
  let from = COZY_FROM;
  for (let n = 0; ; n += 1) {
    const seconds = HOLD.min + HOLD.spread * roll(seed, n);
    if (t < from + seconds) return { kind: n === 0 ? list[0]! : list[(first + n - 1 + (isClose ? 0 : 1)) % list.length]!, n, u: t - from, seconds };
    from += seconds;
  }
};

/** seat은 "장소/자리" 꼴의 이름이다 */
interface ISeated {
  seat: string;
  kind: TSeatKind;
  sight: TSight;
}
export interface ISeatedPair extends ISeated {
  /** 나란히 앉은 지 지난 시간(초) */
  t: number;
  /** 두 칸의 거리를 내 배율로 나눈 것과, 상대의 배율을 내 배율로 나눈 값 */
  apart: number;
  taller: number;
  /** 다가앉을 수 있는 자리인지(isCozySeat) */
  isClose: boolean;
  /** 상대가 있는 쪽과 내가 앉은 칸 */
  side: -1 | 1;
  slot: number;
  /** 둘 가운데 누가 말하는 중이면 서로 본다 */
  isTalking: boolean;
  /** 둘 사이의 손에 우산을 든 쪽 */
  umbrella?: "own" | "other";
}
export interface ISeatedAlone extends ISeated {
  /** 혼자 앉은 지 지난 시간(초) */
  t: number;
  /** 상대가 곁에 와 있으면 빈칸이 있는 쪽, 상대가 있는 쪽, 그때부터 지난 시간(초) */
  invite?: { seat: -1 | 1; to: -1 | 1; t: number };
}

/** 가만히 앉은 모습에서 시작하는 cue */
export const startCue = (beat: number) => {
  const pose: ISeatPose = { turn: 0, yaw: 0, pitch: 0, tilt: 0, headX: 0, headY: 0, bend: 0, bow: 0, sway: 0, stretch: -0.03, kick: 0, beat, tuck: 0, isFront: false };
  const marks: ISeatMark[] = [];
  const emit = (mark: TMark, x: number, y: number, { vx = 0, vy = -30, size = 0.7 } = {}) => marks.push({ mark, x, y, vx, vy, size });
  const reach = (toward: -1 | 1, hand: ISeatHand) => {
    pose[toward > 0 ? "right" : "left"] = hand;
  };
  return { pose, nudge: 0, closer: 0, marks, emit, reach };
};
type TCue = ReturnType<typeof startCue>;

/**
 * 무릎에서 바깥을 둘러 올라가는 손. angle은 어깨에서 손을 본 각(옆이 0, 위가 양수)이고 far는 어깨에서 떨어진 거리다.
 * 곧장 올리면 손이 어깨를 스치면서 팔이 막대로 접히거나 팔꿈치가 손 위로 솟는다
 */
const aroundHand = (toward: -1 | 1, angle: number, far: number, k: number, elbow: number): ISeatHand => ({
  x: 100 + toward * (100 - SHOULDER[0]! + far * Math.cos(angle)),
  y: SHOULDER[1]! - far * Math.sin(angle),
  k: Math.min(1, 3 * k),
  elbow,
});
/** 무릎에 얹은 손의 각과, 둘러 올라갈 때 어깨에서 떨어지는 거리 */
const FROM_LAP = { angle: -1.6, far: 60 } as const;

interface ILook {
  u: number;
  dt: number;
  on: number;
  /** 둘이 같이 바라보는 쪽 */
  toward: -1 | 1;
  /** 가리키거나 꽃잎을 받는 쪽인지 */
  isLead: boolean;
  t: number;
}
const look = ({ pose, emit, reach }: TCue, sight: TSight, { u, dt, on, toward, isLead, t }: ILook) => {
  const passed = (at: number) => u >= at && u - dt < at;
  const drift = Math.sin(t * 0.55);
  switch (sight) {
    case "stars": {
      pose.handHz = HAND_HZ;
      pose.turn = toward * 0.2 * on;
      pose.yaw = toward * (0.34 + 0.08 * drift) * on;
      pose.pitch = -0.55 * on;
      pose.headY = -1.5 * on;
      if (u > 1.6 && u < 5.5) pose.face = "smile";
      if (!isLead) break;
      const point = track(u, [[0.5, 0], [2, 1], [4.2, 1], [5.9, 0]]);
      // 별에서 별로 손끝을 옮겨 별자리를 그린다.
      const trace = track(u, [[2, 0], [2.6, 1], [3, 1], [3.6, 0.35]]);
      const angle = FROM_LAP.angle + 2.2 * point + 0.4 * trace;
      reach(toward, aroundHand(toward, angle, FROM_LAP.far - 12 * point, point, Math.max(0.16, angle + 0.8)));
      for (const at of [1.9, 2.7, 3.5]) if (passed(at)) emit("sparkle", 100 + toward * (66 - 10 * trace), 8 - 14 * trace, { vy: -8 });
      break;
    }
    case "petals": {
      const up = track(u, [[0.4, 0], [1.2, 1], [3.1, 1], [3.8, 0]]);
      const seen = track(u, [[3.1, 0], [3.8, 1], [6.6, 1], [7.4, 0]]);
      pose.turn = toward * 0.14 * on;
      pose.yaw = toward * 0.3 * on;
      pose.pitch = -0.5 * up + 0.42 * seen;
      if (seen > 0.5) pose.face = isLead ? "happy" : "smile";
      if (!isLead) break;
      const out = track(u, [[0.8, 0], [1.7, 1], [7, 1], [8, 0]]);
      reach(toward, { x: 100 + toward * 27, y: 92 + 3 * pulse(u, 3, 0.5), k: out, elbow: 0.3 });
      if (passed(3)) emit("flower", 100 + toward * 29, 82, { vy: -6, size: 0.55 });
      break;
    }
    case "frost": {
      // 두 손을 모아 입김을 불고, 비벼서 녹인다.
      const cup = track(u, [[0.3, 0], [1.1, 1], [3.9, 1], [4.6, 0.45], [7.2, 0.45], [8, 0]]);
      const rub = track(u, [[4.3, 0], [4.7, 1], [7, 1], [7.4, 0]]) * Math.sin(u * 11) * 2.2;
      for (const way of [-1, 1] as const) reach(way, { x: 100 + way * 4.5, y: MOUTH_Y + 12 + (1 - cup) * 46 + way * rub, k: ease(cup / 0.45), elbow: 0.34, layer: cup > 0.6 ? 1 : 0 });
      pose.bow = 4 * cup;
      pose.pitch = 0.2 * cup;
      pose.headY = cup;
      for (const at of [1.5, 2.7]) {
        pose.stretch += 0.02 * pulse(u, at - 0.5, 0.5);
        for (const puff of [at, at + 0.16]) if (passed(puff)) emit("dust", 100 + toward * 25, MOUTH_Y + 3, { vx: toward * 30, vy: -9, size: 0.5 });
      }
      if (u > 4.6 && u < 7.4) pose.face = "tender";
      break;
    }
    case "fire": {
      const warm = track(u, [[0.3, 0], [1.2, 1], [6.8, 1], [7.7, 0]]);
      const turnOver = Math.sin(u * 1.3) * 2;
      for (const way of [-1, 1] as const) reach(way, { x: 100 + way * 15, y: 104 + way * turnOver, k: warm, elbow: 0.2, layer: 1 });
      pose.bow = 4 * warm;
      pose.pitch = 0.22 * on;
      pose.yaw = toward * 0.16 * on;
      if (u > 2.5 && u < 6) pose.face = "tender";
      break;
    }
    case "water": {
      // 물결을 눈으로 천천히 따라간다.
      pose.turn = toward * 0.3 * on;
      pose.yaw = toward * (0.42 + 0.2 * drift) * on;
      pose.pitch = -0.12 * on;
      pose.kick = 0.9 * on;
      if (u > 3 && u < 6) pose.face = "smile";
      break;
    }
    case "sky":
    case "room": {
      const hum = Math.sin(t * 2.1);
      pose.turn = toward * 0.12 * on;
      pose.yaw = toward * (sight === "sky" ? 0.3 : 0.14) * on;
      pose.pitch = (sight === "sky" ? -0.36 : -0.06) * on;
      pose.tilt = 0.04 * hum * on;
      pose.sway = 0.014 * hum * on;
      pose.kick = 0.6 * on;
      for (const at of [2.4, 4.6, 6.8]) if (isLead && passed(at)) emit("note", 100 + toward * 26, CROWN + 6, { vx: toward * 12, vy: -34 });
      if (isLead && u > 2 && u < 7) pose.face = "tender";
      break;
    }
  }
};

/** 상대 그림판의 높이를 내 그림판의 높이로 옮긴다. 발이 같은 바닥에 있어서 키가 작으면 엉덩이도 낮다 */
export const levelOf = (y: number, drop: number, taller: number) => GROUND - drop - (GROUND - drop - y) * taller;

/** 앉으면서 엉덩이가 내려온 높이 */
export const dropIn = (kind: TSeatKind) => (kind === "floor" ? KNEEL_DROP : SEAT_DROP);
/** 작은 쪽이 기대고, 키가 같으면 자리마다 한쪽이 기댄다. 칸은 두 화면에서 같다 */
export const isLeanerOf = ({ seat, taller, slot }: Pick<ISeatedPair, "seat" | "taller" | "slot">) => (Math.abs(taller - 1) > 0.03 ? taller > 1 : seedOf(seat) % 2 === slot);

/** 나란히 앉은 둘 가운데 한 사람의 모습 */
export const pairedPose = (pair: ISeatedPair, dt: number): ISeatCue => {
  const { t, side, taller, apart, isClose } = pair;
  const cue = startCue(t);
  const { pose, emit, reach } = cue;
  const seed = seedOf(pair.seat);
  /** 닿게 앉은 둘의 가운데 사이 거리 */
  const want = HALF * (1 + taller);
  const drop = dropIn(pair.kind);

  if (isClose) {
    const gap = Math.max(0, apart - want);
    const moved = track(t, [[SCOOT.from, 0], [SCOOT.rest, 0.55], [SCOOT.again, 0.55], [SCOOT.to, 1]]);
    const hop = gap > 4 ? pulse(t, SCOOT.from, SCOOT.rest - SCOOT.from) + pulse(t, SCOOT.again, SCOOT.to - SCOOT.again) : 0;
    cue.nudge = (side * gap * moved) / 2;
    pose.stretch += 0.035 * hop;
    pose.sway = -side * 0.02 * hop;
    // 양갈래처럼 넓은 머리가 붙어 앉은 상대의 얼굴을 덮지 않게 한다.
    pose.tuck = side * moved;
    // 다가앉기 전에 옆을 살짝 본다.
    pose.yaw = side * 0.4 * track(t, [[1.3, 0], [1.8, 1], [3.4, 1], [4.1, 0]]);
  }

  const isLeaner = isLeanerOf(pair);
  // 겹칠 때 큰 쪽이 앞에 오면 작은 쪽의 얼굴과 포갠 손을 가린다.
  pose.isFront = isLeaner;
  const beat = cozyBeatAt(t, pair.seat, isClose);
  if (!beat) return cue;
  const { kind, n, u, seconds } = beat;
  // 우산대가 상대의 얼굴을 가리지 않게 우산을 든 쪽이 뒤로 간다. 기대거나 감싸는 동안에는 기댄 얼굴이 상대의 어깨와 팔 뒤로 숨어서 그대로 둔다.
  if (pair.umbrella && kind !== "lean" && kind !== "wrap") pose.isFront = pair.umbrella === "other";
  const on = track(u, [[0, 0], [COME, 1], [seconds - LEAVE, 1], [seconds, 0]]);
  const breath = Math.sin(t * 1.15);
  const toward: -1 | 1 = roll(seed, n + 40) < 0.5 ? -1 : 1;
  /** 상대의 얼굴을 올려다보거나 내려다보는 정도 */
  const toFace = clamp((1 - taller) * 1.1, -0.36, 0.36);

  /** 기대는 쪽이 상대의 무릎에 손을 얹고, 상대는 그 밑에서 마주 잡는다 */
  const clasp = (k: number) => {
    const hand = isLeaner ? { x: want - 13 * taller, y: levelOf(M.yc - 3, drop, taller) } : { x: 15, y: M.yc };
    reach(side, { x: 100 + side * hand.x, y: hand.y, k, elbow: isLeaner ? 0.3 : 0.16 });
  };
  /** 기대는 쪽은 상대의 어깨에 볼이 닿게 낮추고, 받는 쪽은 그 머리 위로 고개를 기울인다 */
  const lean = () => {
    if (isLeaner) {
      const low = clamp(levelOf(M.ys, drop, taller) - 36, 0, 20);
      pose.tilt = side * (0.3 + 0.012 * breath) * on;
      pose.headX = side * (5 - low * 0.14) * on;
      pose.headY = (1 + low * 0.35) * on;
      pose.bow = low * 0.65 * on;
      pose.bend = side * 3 * on;
      pose.sway = side * 0.02 * on;
      pose.yaw = -side * 0.1 * on;
      return;
    }
    const rest = clamp((62 - levelOf(CROWN, drop, taller)) / 24, 0, 1);
    pose.tilt = side * (0.08 + 0.06 * rest + 0.01 * breath) * on;
    pose.headX = -side * 4 * rest * on;
    pose.headY = -1.5 * rest * on;
    pose.bend = side * 0.8 * on;
    pose.yaw = side * (0.16 - 0.3 * rest) * on;
    pose.pitch = 0.14 * (1 - rest) * on;
  };
  if (kind === "wrap") pose.handHz = HAND_HZ;
  const isDozing = u > 3.2 && u < seconds - 2.6;

  if (pair.isTalking) {
    Object.assign(pose, { turn: side * 0.34, yaw: side * 0.42, pitch: toFace });
    if (isClose && kind !== "view") clasp(on);
    return cue;
  }
  switch (kind) {
    case "lean":
      lean();
      clasp(on);
      if (isLeaner ? isDozing : u > 2 && u < 5) pose.face = "tender";
      break;
    case "wrap": {
      lean();
      if (isLeaner) {
        if (u > 1.4 && u < 3.2) pose.face = "shy";
        else if (isDozing) pose.face = "tender";
        break;
      }
      // 팔을 상대의 등 뒤로 둘러 먼 쪽 어깨를 감싼다. 기댄 쪽을 앞에 그려서 손은 등 뒤로 숨는다.
      const [dx, dy] = [want - 2 * taller - (100 - SHOULDER[0]!), SHOULDER[1]! - levelOf(M.ys + 14, drop, taller)];
      const around = track(u, [[0, 0], [1.7, 1], [seconds - 1.7, 1], [seconds, 0]]);
      // 둘러 올린 다음에 당겨야 팔꿈치가 상대의 어깨 위로 솟지 않는다.
      const [swing, pull] = [ease(around / 0.65), ease((around - 0.5) / 0.5)];
      reach(side, aroundHand(side, FROM_LAP.angle + (Math.atan2(dy, dx) - FROM_LAP.angle) * swing, FROM_LAP.far + (Math.hypot(dx, dy) - FROM_LAP.far) * pull, around, 0.5));
      if (u > 1.6 && u < 6) pose.face = "smile";
      break;
    }
    case "hands": {
      // 큰 쪽이 먼저 보고, 작은 쪽은 조금 뒤에 마주 본다.
      const seen = isLeaner ? track(u, [[3.1, 0], [3.7, 1], [5.1, 1], [5.8, 0]]) : track(u, [[2.4, 0], [3, 1], [4.8, 1], [5.5, 0]]);
      clasp(on);
      pose.yaw = side * 0.4 * seen;
      pose.pitch = toFace * 0.85 * seen;
      pose.tilt = side * 0.05 * on;
      pose.sway = 0.012 * Math.sin(t * 1.5) * on;
      pose.kick = 0.7 * on;
      if (seen > 0.7) pose.face = "tender";
      break;
    }
    case "eyes": {
      // 마주 보다가 한쪽이 먼저 수줍게 고개를 숙인다.
      const shy = isLeaner ? track(u, [[4.8, 0], [5.4, 1], [7.2, 1], [8, 0]]) : 0;
      if (isClose) clasp(track(u, [[1.2, 0], [2.3, 1], [seconds - LEAVE, 1], [seconds, 0]]));
      pose.turn = side * (0.42 * on - 0.2 * shy);
      pose.yaw = side * (0.45 * on - 0.5 * shy);
      pose.pitch = toFace * on + 0.4 * shy;
      pose.tilt = -side * 0.05 * on;
      pose.kick = 0.8 * shy;
      if (shy > 0.4) pose.face = "shy";
      else if (u > 1.6 && u < 7.5) pose.face = u > 2.6 && u < 4.8 ? "tender" : "smile";
      if (isLeaner && u >= 3 && u - dt < 3) emit("heart", 100 + side * (Math.min(want, apart) / 2), CROWN - 8, { vy: -36, size: 0.8 });
      break;
    }
    case "view": {
      // 팔이 상대의 얼굴을 지나지 않게, 바라보는 쪽에 앉은 사람이 가리킨다.
      look(cue, pair.sight, { u, dt, on, toward, isLead: toward !== side, t });
      if (!isClose) break;
      pose.tilt += side * 0.06 * on;
      if (!pose[side > 0 ? "right" : "left"]) clasp(on);
      break;
    }
  }
  return cue;
};

/** 혼자 앉아 있으면 바라보다 쉬기를 되풀이한다(초) */
const ALONE = { from: 5, every: 15, hold: 9 } as const;
/** 옆자리를 권하고 나서 다시 권하기까지(초) */
const INVITE_EVERY = 8;

/** 혼자 앉은 사람의 모습. 비우면 actor의 앉은 동작이 다리를 흔들고 둘러본다 */
export const alonePose = ({ seat, kind, sight, t, invite }: ISeatedAlone, dt: number): ISeatCue | undefined => {
  const cue = startCue(t);
  const { pose, reach } = cue;
  if (invite) {
    const u = invite.t % INVITE_EVERY;
    const on = track(u, [[0.3, 0], [0.8, 1], [3.2, 1], [3.9, 0]]);
    const pat = pulse(u, 1, 0.36) + pulse(u, 1.38, 0.36);
    pose.turn = invite.to * 0.22 * on;
    pose.yaw = invite.to * 0.5 * ease(invite.t / 0.5);
    pose.pitch = 0.1 * pat;
    pose.tilt = invite.to * 0.06 * on;
    pose.bend = invite.seat * 2 * on;
    // 탈것과 그네에서는 손을 떼지 않고 쳐다보기만 한다.
    if (!LOOSE.has(kind)) reach(invite.seat, { x: 100 + invite.seat * 32, y: M.yc - 3 - 9 * pat, k: on, elbow: 0.3 });
    if (on > 0.5) pose.face = "happy";
    return cue;
  }
  const turn = Math.floor((t - ALONE.from) / ALONE.every);
  const u = t - ALONE.from - turn * ALONE.every;
  if (t < ALONE.from || u > ALONE.hold) return undefined;
  const on = track(u, [[0, 0], [COME, 1], [ALONE.hold - LEAVE, 1], [ALONE.hold, 0]]);
  look(cue, sight, { u, dt, on, toward: roll(seedOf(seat), turn) < 0.5 ? -1 : 1, isLead: !LOOSE.has(kind), t });
  return cue;
};
