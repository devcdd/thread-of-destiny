import type { IWorld } from "@/features/pet/actor";
import { CHEEK, CROWN, M, MOUTH_Y } from "@/features/pet/body.js";
import type { ISeatHand, ISeatPose } from "@/features/pet/seatPose";
import { clamp, ease, easeIn, easeOut, pulse, track } from "@/features/pet/timing";
import { dropIn, HALF, isLeanerOf, levelOf, startCue, type ISeatCue, type ISeatedPair } from "./seatLife";

/**
 * 앉은 채로 하는 동작의 모습. 앉아 있던 모습(seatLife) 위에 얹었다가 걷어서, 끝나면 앉아 있던 모습으로 이어진다.
 * 상대에게는 서서 할 때와 같은 동작 이름만 가고, 두 화면이 저마다 둘이 앉아 있는지를 보고 이 모습을 고른다
 */

export const SEAT_DUOS = ["embrace", "kiss", "stroke"] as const;
export type TSeatDuo = (typeof SEAT_DUOS)[number];
export const SEAT_EMOTES = ["wave", "love"] as const;
export type TSeatEmote = (typeof SEAT_EMOTES)[number];
export const isSeatDuo = (name: string): name is TSeatDuo => (SEAT_DUOS as readonly string[]).includes(name);
export const isSeatEmote = (name: string): name is TSeatEmote => (SEAT_EMOTES as readonly string[]).includes(name);

/** 동작의 길이와, 움직임을 줄였을 때 머물 모습의 때(초) */
export const SEAT_ACTS: Record<TSeatDuo | TSeatEmote, { seconds: number; still: number }> = {
  embrace: { seconds: 3.5, still: 1.6 },
  kiss: { seconds: 3.6, still: 0.95 },
  stroke: { seconds: 3.6, still: 1.3 },
  wave: { seconds: 2.4, still: 0.9 },
  love: { seconds: 2.8, still: 1.3 },
};
/** 안거나 입술이 닿거나 손이 머리에 얹히는 때(초) */
export const SEAT_TOUCH: Record<TSeatDuo, number> = { embrace: 0.7, kiss: 0.8, stroke: 0.78 };
const KISS_AGAIN = 0.52;
const PAT_EVERY = 0.38;
/** 뽀뽀할 때 더 붙는 거리 */
const KISS_CLOSER = 2;
/** 쓰다듬는 팔이 상대의 얼굴을 가리지 않게 벌어지는 거리 */
const STROKE_APART = 28;
/** 우산을 든 채로 쓰다듬을 때 벌어지는 거리. 더 벌어지면 먼 손이 닿지 않는다 */
const SHELTER_APART = 2;
/** 상대에게 맞춰 허리를 숙이는 한도. 더 숙이면 몸통이 납작해 보인다 */
const STOOP = 18;
/** 손을 자리로 옮기는 빠르기 */
const HAND_HZ = 5;
/** 하기 전의 모습에서 옮겨 오고, 끝나고 되돌아가는 시간(초) */
const COME = 0.3;
const LEAVE = 0.6;

interface ISeatTouch {
  sound?: readonly [sound: Parameters<NonNullable<IWorld["sound"]>>[0], options?: { loudness?: number; step?: number }];
  haptic?: Parameters<IWorld["haptic"]>[0];
}
export interface ISeatActCue extends ISeatCue {
  /** 몸이 닿은 프레임에 낼 소리와 진동 */
  touches: ISeatTouch[];
}
export interface ISeatAct {
  /** 시작한 지 지난 시간(초) */
  u: number;
  variant: number;
  isStill: boolean;
}
const MIXED = ["turn", "yaw", "pitch", "tilt", "headX", "headY", "bend", "bow", "sway", "stretch", "kick"] as const;

/** 무릎에서 잰 자리라서 k를 무게로 섞으면 두 손의 자리를 그대로 섞은 것과 같다 */
const mixHands = (from: ISeatHand | undefined, to: ISeatHand | undefined, w: number): ISeatHand | undefined => {
  const [a, b] = [(from?.k ?? 0) * (1 - w), (to?.k ?? 0) * w];
  const k = a + b;
  if (k < 0.001) return undefined;
  const mixed = (key: "x" | "y") => ((from?.[key] ?? 0) * a + (to?.[key] ?? 0) * b) / k;
  const elbow = ((from?.elbow ?? 0.16) * a + (to?.elbow ?? 0.16) * b) / k;
  return { x: mixed("x"), y: mixed("y"), k, elbow, layer: (b > a ? to : from)?.layer, isSwappable: to?.isSwappable };
};

const mix = (base: ISeatPose, act: ISeatPose, w: number): ISeatPose => ({
  ...base,
  ...Object.fromEntries(MIXED.map(key => [key, base[key] + (act[key] - base[key]) * w])),
  tuck: Math.abs(act.tuck) > Math.abs(base.tuck) ? base.tuck + (act.tuck - base.tuck) * w : base.tuck,
  headTurn: (act.headTurn ?? 0) * w,
  rise: (act.rise ?? 0) * w,
  hz: act.hz,
  left: mixHands(base.left, act.left, w),
  right: mixHands(base.right, act.right, w),
  face: act.face ?? base.face,
  isShut: act.isShut,
  isClasping: act.isClasping,
  dent: act.dent,
  handHz: HAND_HZ,
  // 둘이 바로 앉아 덜 겹치는 동안에 앞뒤를 바꾼다.
  isFront: w > 0.6 ? act.isFront : base.isFront,
});

const begin = (beat: number, { u, isStill }: ISeatAct, name: TSeatDuo | TSeatEmote, dt: number) => {
  const cue = startCue(beat);
  const touches: ISeatTouch[] = [];
  return { ...cue, touches, t: isStill ? SEAT_ACTS[name].still : u, passed: (at: number) => u >= at && u - dt < at };
};
const weigh = (name: TSeatDuo | TSeatEmote, { u, isStill }: ISeatAct) => (isStill ? 1 : ease(u / COME) * (1 - ease((u - SEAT_ACTS[name].seconds + LEAVE) / LEAVE)));

/** 나란히 앉은 둘이 하는 동작에서 한 사람의 모습. isLead는 청한 쪽이고, isArmFull이면 청한 쪽이 상대 쪽 손에 우산을 들고 있다 */
export const seatDuoPose = (base: ISeatCue, pair: ISeatedPair, name: TSeatDuo, act: ISeatAct & { isLead: boolean; isArmFull: boolean }, dt: number): ISeatActCue => {
  const { side, taller, apart } = pair;
  const { isLead, variant, isArmFull } = act;
  const { pose, marks, touches, emit, reach, t, passed } = begin(base.pose.beat, act, name, dt);
  const want = HALF * (1 + taller);
  const level = (y: number) => levelOf(y, dropIn(pair.kind), taller);
  const at = SEAT_TOUCH[name];
  const far = side > 0 ? -1 : 1;
  const middle = 100 + side * (want / 2);
  /** 다가앉은 데서 더 붙는 정도. 둘이 반씩 나눈다 */
  let closer = 0;
  pose.hz = 3.4;
  pose.tuck = side;

  if (name === "embrace") {
    const isSmall = isLeanerOf(pair);
    const facing = track(t, [[0, 0], [0.34, 1], [2.72, 1], [3.3, 0]]);
    const held = track(t, [[at - 0.28, 0], [at + 0.06, 1, easeOut], [2.6, 1], [3.1, 0]]);
    const squeeze = held * (pulse(t, at + 0.06, 0.7) + 0.7 * pulse(t, 1.9, 0.6));
    const open = track(t, [[0.05, 0], [0.34, 1], [at, 0]]);
    pose.isFront = isSmall;
    pose.isClasping = true;
    pose.turn = side * 0.72 * facing;
    closer = 12 * held;
    pose.bend = side * (3 + squeeze) * held;
    // 둘이 같은 쪽으로 천천히 흔들린다.
    pose.sway = (side * 0.035 + Math.sin((t - at) * 2.5) * 0.022) * held;
    pose.stretch -= 0.03 * squeeze;
    if (isSmall) {
      const low = clamp(level(M.ys) - 34, 0, 22);
      pose.headTurn = -side * 0.5 * held;
      pose.tilt = side * 0.2 * held;
      pose.headY = (2 + low * 0.2) * held;
      pose.bow = low * 0.7 * held;
      pose.pitch = 0.16 * held;
    } else {
      const over = clamp((66 - level(CROWN)) / 30, 0, 1);
      pose.headTurn = -side * (0.3 + 0.4 * over) * held;
      pose.tilt = side * 0.1 * held;
      pose.headX = -side * 9 * over * held;
      pose.headY = -2 * over * held;
      pose.pitch = 0.3 * held;
    }
    const rub = 2.6 * Math.sin((t - at) * 4.4) * held;
    const around = (inward: number, y: number) => ({ x: 100 + side * (want - closer - inward * taller), y: clamp(level(y), M.ys - 8, M.yw + 12) });
    const away = (way: -1 | 1) => ({ x: 100 + way * 34, y: M.ys + 24 });
    for (const way of [-1, 1] as const) {
      const back = way === far ? around(-5, isSmall ? M.yw - 2 : M.ys + 17) : around(4, isSmall ? M.yw - 8 : M.ys + 22);
      const from = away(way);
      const round = ease((t - 0.34) / (at - 0.3));
      reach(way, {
        x: from.x + (back.x - from.x) * round,
        y: from.y + (back.y - from.y) * round + (way === far ? rub : 0),
        k: Math.max(open, held),
        elbow: 0.45,
      });
    }
    pose.face = t < at ? "happy" : t < 2.7 ? "tender" : isLead ? "smile" : "shy";
    if (passed(at)) {
      touches.push({ haptic: "medium", ...(isLead && { sound: ["cuddle"] as const }) });
      if (isLead) for (const out of [-1, 1]) emit("heart", middle, CROWN + 4, { vx: out * 70, vy: -110, size: 0.9 });
    }
    if (isLead) for (const each of [1.3, 1.9]) if (passed(each)) emit("heart", middle, CROWN - 6, { vy: -40 });
  }

  if (name === "kiss") {
    const pecks = variant % 3 === 0 ? [at, at + KISS_AGAIN] : [at];
    const last = pecks.at(-1)!;
    const stay = pecks.length > 1 ? 0.14 : 0.4;
    /** 받는 쪽의 키를 하는 쪽의 키로 나눈 값. 많이 작으면 이마에, 많이 크면 턱 옆에 닿는다 */
    const ratio = isLead ? taller : 1 / taller;
    const spot = CHEEK[1] + (ratio > 1 ? 12 * clamp((ratio - 1) / 0.4, 0, 1) : -17 * clamp((1 - ratio) / 0.25, 0, 1));
    const gap = levelOf(spot, dropIn(pair.kind), ratio) - MOUTH_Y;
    const near = track(t, [[0.06, 0], [at - 0.1, 1], [last + stay, 1], [last + stay + 0.5, 0]]);
    const press = Math.max(...pecks.map(peck => ease((t - peck + 0.06) / 0.08) * (1 - ease((t - peck - stay) / 0.18))));
    pose.isFront = isLead;
    closer = (KISS_CLOSER - 4 * Math.min(1, Math.abs(1 - ratio) / 0.3)) * near;
    if (isLead) {
      // 얼굴이 몸보다 먼저 나가고, 두 번 할 때는 사이에 조금만 뗀다.
      const lips = track(t, [[0.1, 0], [0.3, -0.15], [at, 1, easeIn], ...pecks.slice(1).flatMap(peck => [[peck - 0.34, 1], [peck - 0.18, 0.5], [peck, 1, easeIn]] as const), [last + stay, 1], [last + stay + 0.26, 0]]);
      const up = Math.max(0, -gap - Math.min(STOOP, (-gap * 0.7) / ratio) * ratio);
      const down = Math.max(0, gap) * 0.75;
      pose.turn = side * 0.95 * near;
      pose.yaw = side * (0.3 + 0.2 * lips) * near;
      pose.bend = side * (4 + 4 * lips) * near;
      pose.headX = side * 5 * lips;
      pose.sway = side * (0.03 + 0.03 * lips) * near;
      pose.rise = Math.min(up, 16) * near;
      pose.bow = Math.min(down, 21) * near;
      pose.headY = clamp(down - 21, 0, 6) * near - clamp(up - 16, 0, 4) * near;
      pose.tilt = side * (gap < -3 ? -0.08 : 0.06) * near;
      pose.pitch = clamp(gap * 0.02, -0.4, 0.4) * near;
      // 가까운 손은 둘 사이에 두고 먼 손을 상대의 팔에 얹는다.
      reach(far, { x: 100 + side * (want - closer - 13 * taller), y: clamp(level(M.yw - 10), M.ys + 10, M.yw + 20), k: near, elbow: 0.4, layer: 1 });
      pose.face = t < at - 0.3 ? "smile" : t < last + stay + 0.12 ? "kiss" : t < last + 1.2 ? "happy" : "tender";
      pose.isShut = t > at - 0.14 && t < last + stay + 0.06;
      for (const peck of pecks) {
        if (!passed(peck)) continue;
        touches.push({ haptic: "soft", sound: ["smooch", peck === at ? {} : { loudness: 0.8, step: 1 }] });
        emit("heart", 100 + side * (want / 2), Math.min(level(CROWN), CROWN) - 4, { vx: -side * 14, vy: -80, size: peck === at ? 1 : 0.75 });
      }
    } else {
      const down = Math.min(STOOP, Math.max(0, -gap * 0.7) / ratio);
      const shy = track(t, [[last + stay + 0.5, 0], [last + stay + 0.85, 1]]);
      // 볼을 내주려고 고개를 조금 돌리고 낮춘다.
      pose.headTurn = -side * 0.3 * near;
      pose.turn = side * 0.12 * near;
      pose.tilt = side * (0.05 + down * 0.008) * near - side * 0.05 * press + Math.sin((t - last) * 7) * 0.03 * shy;
      pose.bend = side * (1 + down * 0.16) * near;
      pose.bow = down * near;
      pose.headY = Math.min(5, down * 0.25) * near;
      pose.rise = clamp(gap * 0.25, 0, 7) / ratio * near;
      pose.headX = -side * 1.4 * press;
      pose.pitch = 0.3 * shy;
      if (press > 0.02 && ratio > 0.85) pose.dent = { x: 100 + side * M.a * 0.72, y: spot, dx: -side * 2.4 * press, dy: 0, reach: M.a * 0.6 };
      // 두근거리는 가슴에 손을 얹는다.
      reach(far, { x: 100 - side * 2, y: 82, k: shy, elbow: 0.35, layer: 1 });
      pose.face = t < at ? undefined : t < last + 0.5 ? "surprised" : t < last + 1 ? "happy" : "shy";
      for (const peck of pecks) if (passed(peck)) touches.push({ haptic: "soft" });
      for (const each of [last + 0.8, last + 1.2]) if (passed(each)) emit("heart", 100 + (each > last + 1 ? 14 : -10), CROWN - 6, { vy: -46, size: 0.65 });
    }
  }

  if (name === "stroke") {
    const until = 2.3;
    const isPat = variant % 3 === 1;
    const on = track(t, [[0.05, 0], [0.42, 1], [until + 0.3, 1], [until + 0.9, 0]]);
    const ratio = isLead ? taller : 1 / taller;
    const top = levelOf(14, dropIn(pair.kind), ratio);
    // 큰 상대는 고개를 숙여 주고, 그래도 높으면 손을 옆머리에 얹는다.
    const down = Math.min(STOOP, Math.max(0, 16 - top) / ratio);
    const rest = clamp((16 - top) / ratio - down, 0, 20);
    const rub = isPat ? 0 : Math.sin((t - at) * 6.6) * ease((t - at) / 0.15) * (1 - ease((t - until + 0.1) / 0.1));
    const beat = (t - at) / PAT_EVERY;
    const lift = isPat && t > at && t < until ? Math.abs(Math.sin(beat * Math.PI)) : 0;
    // 우산대가 상대의 얼굴 앞을 지나지 않게, 우산을 든 쪽이 뒤로 간다.
    pose.isFront = isLead !== isArmFull;
    // 우산을 들고 있으면 먼 손으로 상대의 옆얼굴을 쓰다듬는다. 먼 손은 정수리까지 닿지 않는다.
    // 팔을 내릴 때까지 벌어져 있어야 팔꿈치가 상대의 얼굴에 걸리지 않는다.
    closer = (isArmFull ? -SHELTER_APART : -STROKE_APART) * track(t, [[0, 0], [0.3, 1], [until + 0.6, 1], [until + 1.2, 0]]);
    if (isLead) {
      const out = track(t, [[0.18, 0], [0.66, 1], [until + 0.08, 1], [until + 0.7, 0]]);
      // 가까운 손은 내 쪽으로 물러난 뒤에 내려서 상대의 얼굴을 비킨다.
      const isLowering = !isArmFull && t > at;
      const across = isLowering ? track(t, [[until + 0.02, 1], [until + 0.48, 0]]) : out;
      const up = isLowering ? track(t, [[until + 0.16, 1], [until + 0.74, 0]]) : out;
      const swerve = isLowering ? 0 : 40 * out * (1 - out);
      const over = track(t, [[0.3, 14], [at, 0, easeIn], [until, 0], [until + 0.2, 10, easeOut]]);
      // 정수리의 내 쪽에 얹는다. 상대가 많이 크면 팔을 다 뻗어야 닿아서 덜 당긴다.
      const inward = 4 + rest * 0.4 + 15 * clamp((1.43 - taller) / 0.3, 0, 1);
      const chest = { x: 100 + side * (isArmFull ? 8 : 42), y: 92 };
      // 키가 비슷할 때 먼 손을 더 올리면 팔이 닿는 끝을 넘나들어서 팔꿈치가 안팎으로 뒤집힌다. 상대가 더 크면 늘 바깥으로 나와 있어서 괜찮다.
      const head = isArmFull ? { x: 100 + side * (Math.min(want - closer - 19 * taller, 31) + rub * 2), y: Math.max(M.chin - (taller > 1.07 ? 14 : 5), level(CHEEK[1] + 2)) + rub * 3 - lift * 4 } : { x: 100 + side * (want - closer - inward * taller + rub * 5), y: level(14 + rest) + down * taller + Math.abs(rub) * 1.4 - lift * 7 - over };
      reach(isArmFull ? far : side, { x: chest.x + (head.x - chest.x) * across + side * swerve, y: chest.y + (head.y - chest.y) * up, k: on, elbow: isArmFull ? 0.3 : taller < 0.92 ? (isLowering ? 0.2 + 0.8 * across : 1) : 0.5, layer: 1 });
      pose.turn = side * 0.34 * on;
      pose.yaw = side * 0.4 * on;
      pose.pitch = clamp(0.1 + (1 - taller), -0.3, 0.5) * on;
      pose.tilt = side * 0.05 * on;
      pose.bend = side * (2 + rub * 0.8) * on;
      pose.rise = Math.min(rest * 1.1, 15) * on;
      pose.sway = side * 0.02 * on;
      pose.face = t > until + 0.3 ? "smile" : "tender";
      if (passed(at)) touches.push({ haptic: "light", sound: ["cuddle"] });
      if (isPat) for (let n = 1; at + n * PAT_EVERY < until; n += 1) if (passed(at + n * PAT_EVERY)) touches.push({ haptic: "light", sound: ["tap", { loudness: 0.5, step: n % 2 }] });
    } else {
      const leaned = track(t, [[at - 0.3, 0], [at, 1], [until, 1], [until + 0.4, 0]]);
      pose.turn = side * 0.16 * on;
      pose.tilt = side * (0.12 * leaned + 0.05 * rub);
      pose.headX = side * 2.4 * rub;
      pose.headY = (2 + 2 * (isPat && leaned > 0.9 ? 1 - lift : 0)) * leaned;
      pose.bow = down * leaned;
      pose.bend = side * (1 + down * 0.1) * leaned;
      pose.pitch = -0.2 * pulse(t, 0.2, 0.4) + 0.26 * leaned;
      pose.isShut = leaned > 0.6;
      pose.face = t < at ? "smile" : t < until + 0.1 ? "tender" : "shy";
      if (passed(at)) touches.push({ haptic: "light" });
      if (passed(until + 0.2)) emit("heart", 100, CROWN - 8, { vy: -60, size: 0.9 });
    }
  }

  const gap = Math.max(0, apart - want);
  const w = weigh(name, act);
  const { nudge } = base;
  // 다가앉기 전에 시작했어도 붙어서 한다.
  const sat = nudge + ((side * gap) / 2 - nudge) * ease(t / (at - 0.1));
  return { pose: mix(base.pose, pose, w), nudge: sat, closer: ((side * closer) / 2) * w, marks, touches };
};

/** 곁의 사람이 표현하는 동안에는 기댄 몸을 일으켜 쳐다본다. 기댄 채로 있으면 표현하는 얼굴을 가린다 */
export const seatWatchPose = (base: ISeatCue, { side, taller }: ISeatedPair, name: TSeatEmote, act: ISeatAct, dt: number): ISeatCue => {
  const { pose } = begin(base.pose.beat, act, name, dt);
  Object.assign(pose, { hz: 2.6, turn: side * 0.22, yaw: side * 0.45, pitch: clamp((1 - taller) * 1.1, -0.36, 0.36), tuck: side, face: "smile", isFront: base.pose.isFront } satisfies Partial<ISeatPose>);
  return { ...base, pose: mix(base.pose, pose, weigh(name, act)) };
};

/** 앉은 채로 하는 표현. toward는 상대가 있는 쪽이고 혼자면 0이다. isClose면 둘이 붙어 앉아 있다 */
export const seatEmotePose = (base: ISeatCue, name: TSeatEmote, { toward, isClose, ...act }: ISeatAct & { toward: -1 | 0 | 1; isClose: boolean }, dt: number): ISeatActCue => {
  const { pose, marks, touches, emit, reach, t, passed } = begin(base.pose.beat, act, name, dt);
  pose.hz = 3.2;
  pose.isFront = base.pose.isFront;
  pose.tuck = base.pose.tuck;
  if (name === "wave") {
    // 상대의 얼굴을 가리지 않게 바깥쪽 손을 든다.
    const out = toward > 0 ? -1 : 1;
    const on = track(t, [[0, 0], [0.26, 1], [1.8, 1], [2.1, 0]]);
    const up = track(t, [[0.16, 0], [0.62, 1], [1.44, 1], [1.88, 0]]);
    const flap = Math.sin((t - 0.56) * 13) * Math.exp(-0.7 * Math.max(0, t - 0.56)) * ease((t - 0.5) / 0.12) * (1 - ease((t - 1.4) / 0.16));
    // 무릎에 얹은 팔은 팔꿈치가 바깥에 있어서, 옆으로 곧게 편 뒤에 들어야 팔꿈치가 손 아래로 온다.
    reach(out, { x: 100 + out * (54 - 16 * up + 8 * flap), y: 122 - 88 * up + 2 * Math.abs(flap), k: on, elbow: 0.3 + 0.7 * up, isSwappable: true });
    pose.turn = toward * 0.2 * on;
    pose.yaw = toward * 0.45 * on;
    pose.tilt = -out * (0.05 + 0.02 * flap) * on;
    pose.bend = -out * 1.5 * on;
    pose.face = t > 1.6 ? "smile" : t > 0.2 ? "happy" : undefined;
    return { pose: mix(base.pose, pose, weigh(name, act)), nudge: base.nudge, closer: 0, marks, touches };
  }
  const on = track(t, [[0.1, 0], [0.5, 1], [2.1, 1], [2.6, 0]]);
  const thump = on * (pulse(t % 0.72, 0, 0.2) + 0.6 * pulse(t % 0.72, 0.2, 0.2));
  const rock = Math.sin((t - 0.6) * 4.2) * on;
  for (const way of [-1, 1] as const) {
    if (isClose) {
      // 붙어 앉으면 팔꿈치가 상대의 얼굴에 닿아서, 가슴 앞에서 두 손으로 만든다.
      reach(way, { x: 100 + way * 4, y: 76 - 3 * thump, k: on, elbow: 0.55, layer: 1 });
      continue;
    }
    const up = track(t, [[0.3, 0], [0.56, 0.5], [0.8, 1], [1.9, 1], [2.16, 0.5], [2.4, 0]]);
    const side = { x: 100 + way * 38, y: 34 };
    const chest = { x: 100 + way * 15, y: 62 };
    const over = { x: 100 + way * 3, y: CROWN - 1 - 2 * thump };
    const [from, to, k] = up < 0.5 ? [chest, side, up * 2] : [side, over, up * 2 - 1];
    reach(way, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, k: on, elbow: 0.42 + up, layer: up > 0.3 ? 1 : 0 });
  }
  pose.turn = toward * 0.16 * on;
  pose.yaw = toward * 0.34 * on;
  pose.tilt = 0.07 * rock;
  pose.sway = 0.025 * rock;
  pose.stretch += 0.02 * thump;
  pose.face = t < 0.3 ? "smile" : t > 2.1 ? "shy" : "happy";
  for (const [n, each] of [0.8, 1.1, 1.4, 1.7].entries()) if (passed(each)) emit("heart", 100 + (n % 2 ? 22 : -22), isClose ? 62 : CROWN + 4, { vx: n % 2 ? 46 : -46, vy: -80, size: 0.7 });
  return { pose: mix(base.pose, pose, weigh(name, act)), nudge: base.nudge, closer: 0, marks, touches };
};
