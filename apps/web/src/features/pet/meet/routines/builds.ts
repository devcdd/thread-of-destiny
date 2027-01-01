import { CAIRN_BASE, CAIRN_SPARES, CAIRN_STONES } from "@/features/pet/meet/venueArtShore";
import type { IPoint } from "@/features/pet/ink";
import type { IMoves, IRoutine, IStance } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { mixPoints, sumOf } from "./pick";
import { FLAG, FLAG_UP, HAT, HAT_UP, SAND_LUMP, SNOW_HEAD, STONES } from "./things";

/**
 * 쌓고 만드는 놀 것의 안무. 놀 것의 값이 다음 단계라서, 단계마다 다른 동작을 적는다.
 * 그림은 hit에 다음 단계로 바뀐다. 그 순간 손이 바뀌는 자리에 닿아 있어야 손이 만든 것으로 보인다
 */
type TStage = Pick<IRoutine, "seconds" | "hit" | "play">;

/** 놀 것의 가운데에서 잰 점(장소 좌표). dx는 나에게서 먼 쪽이 양수다 */
const on = (m: IMoves, dx: number, up: number) => m.spot(m.toy.x + m.side * dx, m.toy.ground - up);

/**
 * 단계마다 다른 안무. 몸이 돌아선 동안과 아닌 동안의 팔꿈치가 반대쪽에 놓여서, 손이 가슴 앞에 있을 때 몸을 돌리면 팔이 뒤집힌다.
 * 그래서 turn은 두 손이 내려갈 때까지 지킨다
 */
const stagesOf = (stand: IRoutine["stand"], stages: readonly TStage[]): IRoutine => ({ ...stages[1]!, stand, by: value => ({ ...stages[value], onlook: reactionTo(value, stages) }) });
/** 무너뜨리면 놀랐다가 웃고, 다 만들면 손뼉을 친다 */
const reactionTo = (value: number, stages: readonly TStage[]): IRoutine["onlook"] => {
  const hit = stages[value]?.hit ?? 0;
  if (value === 0) return [{ do: "startle", from: hit, to: hit + 0.9 }, { do: "laugh", from: hit + 0.9 }];
  return value === stages.length - 1 ? [{ do: "clap", from: hit + 0.8 }] : undefined;
};

/** 다 만든 뒤 한 걸음 물러나 바라본다. 끝나기 전에 제자리로 돌아온다 */
const stepBack = (m: IMoves, from: number, until: number, far = 13): IStance => {
  const { t } = m;
  const gone = (at: number) => track(t, [[at, 0], [at + 0.22, 1], [until, 1], [until + 0.24, 0]]);
  const lifted = (at: number, k: number) => 5 * m.hold(at + 0.02, at + 0.12, 0.08, 0.1) * k;
  const [first, second] = [gone(from), track(t, [[from + 0.16, 0], [from + 0.38, 1], [until - 0.1, 1], [until + 0.14, 0]])];
  m.step("far", { x: -far * first, y: lifted(from, 1) + lifted(until, 1) });
  m.step("near", { x: -far * second, y: lifted(from + 0.16, 1) + lifted(until - 0.1, 1) });
  return { shift: (-far * (first + second)) / 2, lean: -0.03 * m.hold(from + 0.2, until, 0.3, 0.3) };
};

const RUB_PACE = 19;
/** 손바닥을 부딪쳐 터는 두 손. 가슴 앞에서 위아래로 엇갈린다 */
const dustOff = (m: IMoves, at: number): { near: IPoint; far: IPoint } => {
  const rub = Math.sin((m.t - at) * RUB_PACE);
  return { near: m.body(7, 98 - 5 * rub), far: m.body(-1, 99 + 5 * rub) };
};
/** dustOff(m, at)에서 두 손바닥이 스쳐 지나는 때 */
export const dustBeats = (at: number) => [1, 2].map(beat => at + (beat * Math.PI) / RUB_PACE);

/** 마치고 손을 터는 때 */
const WIPES = { flatten: 1.45, heap: 2.1, topple: 1.4 } as const;

const CASTLE_STAND = { out: 40, front: 8 };
const castleStages: readonly TStage[] = [
  {
    // 두 손바닥으로 꼭대기를 눌러 납작하게 무너뜨린다.
    seconds: 2.2,
    hit: 0.62,
    play(m) {
      const { t } = m;
      const up = m.hold(0.06, 0.34, 0.28, 0.2);
      const down = m.hold(0.44, 0.98, 0.3, 0.42);
      m.pose(sumOf([{ rise: 4, stretch: 0.02, headY: -2, lean: -0.03 }, up], [{ crouch: 38, bow: 22, knees: 0.5, bend: 9, shift: 5, tilt: 0.05 }, down], [{ turn: 0.6 }, m.hold(0, 1.92, 0.24, 0.24)]), 9);
      const wipe = dustOff(m, WIPES.flatten);
      m.hand("near", m.path([[0.02, m.hang("near")], [0.34, on(m, 6, 70)], [0.6, on(m, 5, 42), easeIn], [0.86, on(m, 2, 10), easeOut], [1, on(m, 2, 9)], [1.42, wipe.near], [1.86, wipe.near], [2.16, m.hang("near")]]), { hz: 12 });
      m.hand("far", m.path([[0.02, m.hang("far")], [0.4, on(m, -15, 72)], [0.62, on(m, -14, 40), easeIn], [0.9, on(m, -16, 9), easeOut], [1.04, on(m, -16, 8)], [1.46, wipe.far], [1.86, wipe.far], [2.16, m.hang("far")]]), { hz: 12, layer: t > 1.2 && t < 2 ? 1 : 0 });
      for (const [at, dx] of [[0.66, -10], [0.76, 8], [0.88, -2]] as const) if (m.passed(at)) m.emit("dust", on(m, dx, 12), { vx: dx * 4, vy: -20, size: 0.8 });
      for (const at of dustBeats(WIPES.flatten)) if (m.passed(at)) {
        m.sound("tap", { loudness: 0.35 });
        m.emit("crumb", m.body(4, 104), { vy: 10, color: "#e9cf9c", size: 0.4 });
      }
      m.look({ x: m.toy.x, y: m.toy.ground - 20 }, m.hold(0, 1.2, 0.2, 0.4));
      m.face(t > 0.1 && t < 0.62 ? "focus" : t > 0.9 ? "happy" : undefined);
    },
  },
  {
    // 모래를 두 번 밀어 모으고, 쌓인 언덕을 손을 바꿔 가며 다진다.
    seconds: 2.75,
    hit: 1.16,
    play(m) {
      const { t } = m;
      const low = m.hold(0.06, 2.05, 0.34, 0.4);
      const push = m.hold(0.52, 0.66, 0.14, 0.14) + m.hold(0.98, 1.16, 0.16, 0.2);
      const pats = [1.42, 1.62, 1.82].map(at => m.hold(at - 0.02, at + 0.03, 0.07, 0.09));
      const nearPat = pats[0]! + pats[2]!;
      const wipe = dustOff(m, WIPES.heap);
      m.pose(sumOf([{ rise: 2, shift: -3, headY: -1 }, m.hold(0, 0.08, 0.08, 0.16)], [{ crouch: 42, bow: 20, knees: 0.55, bend: 6, shift: 2, tilt: 0.04 }, low], [{ turn: 0.6 }, m.hold(0, 2.48, 0.24, 0.24)], [{ bend: 5, shift: 4, bow: 4, headX: 2 }, push], [{ bow: 2.5, tilt: 0.04 }, nearPat], [{ bow: 2.5, tilt: -0.05 }, pats[1]!]), 9);
      m.hand("near", m.path([[0.04, m.hang("near")], [0.44, on(m, -16, 5)], [0.68, on(m, 1, 9), easeIn], [0.92, on(m, -14, 4)], [1.14, on(m, 1, 16), easeIn], [1.3, on(m, 3, 25)], [1.42, on(m, 3, 17), easeIn], [1.48, on(m, 3, 17)], [1.66, on(m, 5, 27)], [1.82, on(m, 4, 17), easeIn], [1.9, on(m, 4, 17)], [2.2, wipe.near], [2.45, wipe.near], [2.72, m.hang("near")]]), { hz: 11 });
      m.hand("far", m.path([[0.06, m.hang("far")], [0.46, on(m, -28, 4)], [0.72, on(m, -13, 7), easeIn], [0.94, on(m, -28, 4)], [1.16, on(m, -13, 13), easeIn], [1.48, on(m, -14, 12)], [1.55, on(m, -11, 24)], [1.62, on(m, -11, 15), easeIn], [1.7, on(m, -12, 14)], [1.92, on(m, -14, 12)], [2.22, wipe.far], [2.45, wipe.far], [2.72, m.hang("far")]]), { hz: 11, layer: t > 2.06 && t < 2.6 ? 1 : 0 });
      // 두 번째로 밀 때의 소리는 hit가 낸다.
      if (m.passed(0.6)) m.sound("rustle", { loudness: 0.5 });
      for (const at of dustBeats(WIPES.heap)) if (m.passed(at)) m.sound("tap", { loudness: 0.3 });
      for (const at of [0.6, 1.08]) if (m.passed(at)) {
        m.emit("dust", on(m, -2, 8), { vx: 16, vy: -14, size: 0.6 });
      }
      if (m.passed(1.16)) for (const dx of [-16, 2, 20]) m.emit("dust", on(m, dx, 8), { vx: dx * 2, vy: -14, size: 0.8 });
      for (const at of [1.42, 1.62, 1.82]) if (m.passed(at)) {
        m.sound("thud", { loudness: 0.35 });
        m.haptic("soft");
      }
      m.look({ x: m.toy.x, y: m.toy.ground - 12 }, m.hold(0, 2.1, 0.2, 0.4));
      m.face(t > 2.1 ? "smile" : t > 0.3 ? "focus" : undefined);
    },
  },
  {
    // 모래를 한 움큼 떠서 꼭대기에 얹고, 한 손으로 받친 채 다른 손으로 두드린다.
    seconds: 2.95,
    hit: 1.12,
    play(m) {
      const { t } = m;
      const scoop = m.hold(0.06, 0.62, 0.34, 0.4);
      const work = m.hold(0.72, 2.2, 0.3, 0.42);
      const taps = [1.5, 1.74, 1.98].map(at => m.hold(at - 0.02, at + 0.03, 0.08, 0.1));
      const tap = taps.reduce((sum, each) => sum + each, 0);
      m.pose(sumOf([{ rise: 2, shift: -3, headY: -1 }, m.hold(0, 0.08, 0.08, 0.16)], [{ crouch: 43, bow: 24, knees: 0.55, bend: 3, tilt: 0.04 }, scoop], [{ crouch: 24, bow: 15, knees: 0.4, bend: 7, shift: 5, tilt: 0.05 }, work], [{ turn: 0.6 }, m.hold(0, 2.2, 0.24, 0.4)], [{ bow: 2, tilt: 0.04, headX: 1 }, tap]), 8);
      const top = on(m, 0, 30);
      const under = (dx: number, up: number) => on(m, dx, up);
      m.hand("near", m.path([[0.04, m.hang("near")], [0.46, under(-14, 3)], [0.62, under(-17, 4)], [0.9, under(-10, 27)], [1.1, top, easeIn], [1.16, top], [1.38, on(m, 7, 52)], [1.5, on(m, 6, 42), easeIn], [1.56, on(m, 6, 42)], [1.64, on(m, 3, 53)], [1.74, on(m, 2, 43), easeIn], [1.8, on(m, 2, 43)], [1.88, on(m, 5, 53)], [1.98, on(m, 5, 42), easeIn], [2.06, on(m, 5, 42)], [2.3, m.body(26, 96)], [2.9, m.hang("near")]]), { hz: 11, layer: t > 0.62 && t < 1.16 ? 1 : 0 });
      const brace = { x: 0.6 * Math.sin(t * 9), y: 0 };
      const held = on(m, -14, 24);
      const steady = { x: held.x + brace.x, y: held.y - 2 * tap };
      m.hand("far", m.path([[0.06, m.hang("far")], [0.48, under(-27, 3)], [0.62, under(-21, 4)], [0.9, under(-16, 26)], [1.1, on(m, -9, 29), easeIn], [1.34, steady], [2.12, steady], [2.42, m.body(-20, 104)], [2.9, m.hang("far")]]), { hz: 11 });
      if (t > 0.54 && t < 1.12) m.carry("near", SAND_LUMP, { follow: 0, grip: "rest", x: 2, y: -2, scale: track(t, [[0.54, 0.35], [0.7, 1]]) / m.scale });
      if (m.passed(0.56)) m.sound("rustle", { loudness: 0.5 });
      if (m.passed(1.14)) for (const vx of [-26, 22]) m.emit("crumb", on(m, vx / 3, 34), { vx, vy: -30, color: "#e9cf9c", size: 0.6 });
      for (const at of [1.5, 1.74, 1.98]) if (m.passed(at)) {
        m.sound("thud", { loudness: 0.35 });
        m.haptic("soft");
      }
      m.look({ x: m.toy.x, y: m.toy.ground - 34 }, m.hold(0, 2.3, 0.2, 0.4));
      m.face(t > 2.15 ? "smile" : t > 0.3 ? "focus" : undefined);
    },
  },
  {
    // 주머니에서 깃발을 꺼내 꼭대기에 살살 꽂고, 물러나서 바라본다.
    seconds: 3.55,
    hit: 1.16,
    play(m) {
      const { t } = m;
      const work = m.hold(0.44, 1.5, 0.4, 0.34);
      const press = m.hold(1.02, 1.24, 0.14, 0.14);
      const joy = m.hold(1.95, 2.75, 0.22, 0.3);
      const hop = Math.max(0, Math.sin((t - 2) * 11)) * m.hold(2, 2.5, 0.05, 0.1);
      m.pose(sumOf([{ crouch: 13, bow: 13, knees: 0.3, bend: 7, shift: 4, tilt: 0.05 }, work], [{ turn: 0.6 }, m.hold(0.2, 1.6, 0.3, 0.4)], [{ bow: 3, headX: 1.5 }, press], [stepBack(m, 1.5, 3.05), 1], [{ tilt: 0.07, rise: 2 + 2 * hop, headY: -1 }, joy]), 8);
      const pocket = m.body(18, 126);
      const stuck = on(m, 0, FLAG_UP);
      m.hand("near", m.path([[0.02, m.hang("near")], [0.22, pocket], [0.34, pocket], [0.62, m.body(30, 92)], [0.9, on(m, 0, FLAG_UP + 16)], [1.14, stuck, easeIn], [1.24, stuck], [1.44, on(m, -6, FLAG_UP + 8)], [1.9, m.body(24, 84)], [2.14, m.body(35, 62 - 5 * hop)], [2.7, m.body(35, 65 - 5 * hop)], [3.4, m.hang("near")]]), { hz: 10, layer: t > 0.2 && t < 0.5 ? 1 : 0 });
      const brace = on(m, -14, 30);
      m.hand("far", m.path([[0.3, m.hang("far")], [0.84, brace], [1.34, brace], [1.9, m.body(-16, 96)], [2.2, m.body(-32, 76 - 4 * hop)], [2.66, m.body(-32, 79 - 4 * hop)], [3.4, m.hang("far")]]), { hz: 9 });
      if (t > 0.3 && t < 1.16) m.carry("near", FLAG, { follow: 0, angle: 0.5 * m.hold(0.3, 0.7, 0.1, 0.25), scale: track(t, [[0.3, 0.6], [0.56, 1]]) / m.scale });
      if (m.passed(2)) m.emit("star", m.body(30, 40), { vx: 20, vy: -50, size: 0.8 });
      if (m.passed(2.22)) m.emit("heart", m.body(-24, 26), { vx: -14, vy: -46, size: 0.8 });
      m.look({ x: m.toy.x, y: m.toy.ground - 50 }, m.hold(0.4, 3, 0.3, 0.4));
      m.face(t > 0.5 && t < 1.2 ? "focus" : t > 1.6 ? "proud" : undefined);
    },
  },
];
/** 모래성 */
export const castle = stagesOf(CASTLE_STAND, castleStages);

const SNOW_STAND = { out: 60, front: 8 };
const ROLL = { from: 0.42, hit: 1.62, small: 9, big: 29 };
const snowStages: readonly TStage[] = [
  {
    // 머리를 두 손으로 밀어 허문다.
    seconds: 2.2,
    hit: 0.66,
    play(m) {
      const { t } = m;
      const back = m.hold(0.08, 0.36, 0.26, 0.18);
      const push = m.hold(0.48, 0.86, 0.18, 0.4);
      m.pose(sumOf([{ shift: -5, lean: -0.05, bend: -3, crouch: 5 }, back], [{ shift: 9, lean: 0.08, bend: 9, crouch: 9, bow: 6, headX: 2 }, push], [{ turn: 0.7 }, m.hold(0, 1.9, 0.24, 0.24)]), 10);
      const wipe = dustOff(m, WIPES.topple);
      m.hand("near", m.path([[0.02, m.hang("near")], [0.4, m.body(24, 66)], [0.64, on(m, -17, 72), easeIn], [0.84, on(m, -10, 46), easeOut], [1.36, wipe.near], [1.8, wipe.near], [2.14, m.hang("near")]]), { hz: 12 });
      m.hand("far", m.path([[0.02, m.hang("far")], [0.44, m.body(12, 78)], [0.68, on(m, -24, 58), easeIn], [0.88, on(m, -20, 36), easeOut], [1.4, wipe.far], [1.8, wipe.far], [2.14, m.hang("far")]]), { hz: 12, layer: t > 1.16 && t < 2 ? 1 : 0 });
      for (const [at, dx, up] of [[0.68, 14, 74], [0.74, 24, 50], [0.84, 4, 24]] as const) if (m.passed(at)) m.emit("dust", on(m, dx, up), { vx: 24 + dx * 2, vy: -10, size: 1 });
      if (m.passed(0.66)) m.sound("thud", { loudness: 0.5 });
      for (const at of dustBeats(WIPES.topple)) if (m.passed(at)) m.sound("tap", { loudness: 0.35 });
      m.look({ x: m.toy.x, y: m.toy.ground - 50 }, m.hold(0, 1.1, 0.2, 0.4));
      m.face(t > 0.1 && t < 0.7 ? "focus" : t > 1 ? "happy" : undefined);
    },
  },
  {
    // 발 앞에서 눈을 뭉쳐 굴린다. 구르는 만큼 눈이 붙어 커진다.
    seconds: 3,
    hit: ROLL.hit,
    play(m) {
      const { t } = m;
      // 세 번에 나눠 민다. 밀 때마다 몸이 먼저 나가고 공이 따라 구른다.
      const rolled = track(t, [[ROLL.from, 0], [0.8, 0.28], [0.9, 0.31], [1.2, 0.64], [1.3, 0.67], [ROLL.hit, 1]]);
      const shove = [0.6, 1, 1.42].reduce((sum, at) => sum + m.hold(at, at + 0.12, 0.16, 0.14), 0);
      const r = track(rolled, [[0, ROLL.small], [1, ROLL.big]]);
      const startX = m.stood.x + m.side * (26 * m.scale + 2);
      const x = startX + (m.toy.x - startX) * rolled;
      const low = m.hold(0.04, 1.72, 0.34, 0.5);
      m.pose(sumOf([{ rise: 2, shift: -3, headY: -1 }, m.hold(0, 0.08, 0.08, 0.16)], [{ crouch: 43 - 15 * rolled, bow: 23 - 8 * rolled, knees: 0.4, bend: 2 + 7 * rolled, shift: 2 + 7 * rolled, tilt: 0.05, turn: 0.75 }, low], [{ bend: 3, lean: 0.03, headX: 1.5 }, shove]), 8);
      const ballAt = (dx: number, up: number) => m.spot(x + m.side * r * dx, m.toy.ground - r * up);
      // 공을 미는 두 손은 번갈아 위로 옮겨 짚는다.
      const walk = Math.sin(rolled * Math.PI * 3);
      const near = ballAt(-0.15 + 0.3 * walk, 1.9);
      const far = ballAt(-0.8 - 0.1 * walk, 1.25 - 0.25 * walk);
      const pat = m.hold(1.98, 2.02, 0.1, 0.1) + m.hold(2.2, 2.24, 0.1, 0.1);
      const brow = m.body(13, 26);
      m.hand("near", t < ROLL.from ? m.path([[0.04, m.hang("near")], [ROLL.from, near]]) : m.path([[ROLL.from, near], [ROLL.hit, near], [1.84, on(m, -14, 60)], [2.24, { ...on(m, -14, 60), y: on(m, -14, 60).y + 5 * pat - 3 }], [2.4, brow], [2.66, { x: brow.x - m.side * 12, y: brow.y + 1 }], [2.96, m.hang("near")]]), { hz: 12, layer: t > 2.26 ? 1 : 0 });
      m.hand("far", t < ROLL.from ? m.path([[0.06, m.hang("far")], [ROLL.from, far]]) : m.path([[ROLL.from, far], [ROLL.hit, far], [2, on(m, -30, 40)], [2.3, m.body(-18, 104)], [2.9, m.hang("far")]]), { hz: 12 });
      if (t > ROLL.from - 0.1 && t < ROLL.hit) m.tell({ x, r: r * m.span(ROLL.from - 0.1, ROLL.from + 0.04), turn: (m.side * (x - startX) * m.side) / (ROLL.small + 6) });
      for (const at of [0.62, 1.04, 1.44]) if (m.passed(at)) {
        m.sound("rustle", { loudness: 0.45 });
        m.emit("dust", m.spot(x, m.toy.ground - 4), { vx: -10, vy: -16, size: 0.5 });
        m.haptic("soft");
      }
      if (m.passed(2.5)) m.emit("sweat", m.body(18, 22), { vx: 16, vy: -14, size: 0.7 });
      m.look({ x: x, y: m.toy.ground - r }, m.hold(0, 2.2, 0.2, 0.4));
      m.face(t > 2.3 ? "smile" : t > 0.3 ? "focus" : undefined);
    },
  },
  {
    // 눈을 뭉쳐 머리를 만들고, 끙차 들어 올려 얹은 뒤 이음매를 다진다.
    seconds: 3.3,
    hit: 1.66,
    play(m) {
      const { t } = m;
      const pack = m.hold(0.06, 0.92, 0.34, 0.4);
      const lift = m.hold(0.9, 1.7, 0.45, 0.4);
      const heave = m.hold(0.84, 0.98, 0.12, 0.2);
      const size = track(t, [[0.36, 0.25], [0.56, 0.55], [0.64, 0.6], [0.86, 1]]);
      const radius = (24 / m.scale) * size;
      const place = on(m, 0, 76);
      const pats = [2.12, 2.34, 2.56].map(at => m.hold(at - 0.02, at + 0.03, 0.08, 0.1));
      m.pose(
        sumOf(
          [{ rise: 2, shift: -3, headY: -1 }, m.hold(0, 0.08, 0.08, 0.16)],
          [{ crouch: 42, bow: 20, knees: 0.6, tilt: 0.04, shift: 2 }, pack],
          [{ crouch: 4, bow: -2, headY: 2 }, heave],
          [{ bend: 9, shift: 7, lean: 0.04, rise: 5, headY: -1 }, lift],
          [{ bend: 7, shift: 6, bow: 4 }, m.hold(1.8, 2.66, 0.2, 0.3)],
          [{ bow: 1.5, tilt: 0.04 }, pats[0]! + pats[2]!],
          [{ turn: 0.55 }, m.hold(0, 2.7, 0.24, 0.4)],
        ),
        7,
      );
      // 공의 가운데가 가는 길. 손은 공의 겉을 잡는다.
      const ball = m.path([[0.3, m.floor(24, radius)], [0.9, m.floor(24, radius)], [1.2, m.body(46, 104)], [1.48, { x: place.x - m.side * 2, y: place.y - 12 }], [1.66, place, easeIn]]);
      // 한 손바닥에 올려놓고 다른 손으로 위를 다독여 뭉친다.
      const packed = Math.sin((t - 0.4) * 17) * m.hold(0.4, 0.78, 0.06, 0.1);
      const around = (angle: number) => ({ x: ball.x + m.side * Math.cos(angle) * radius * 0.94, y: ball.y + Math.sin(angle) * radius * 0.94 });
      const nearHold = { x: ball.x, y: ball.y + radius };
      const farHold = around(track(t, [[0.76, -1.9], [0.98, -3.7]]) + 0.4 * packed);
      const joint = (at: number) => 4 * (1 - 2 * pats[at]!);
      m.hand("near", t < 1.72 ? m.path([[0.04, m.hang("near")], [0.36, nearHold], [1.74, nearHold]]) : m.path([[1.72, nearHold], [1.98, on(m, -12, 62 + joint(0))], [2.22, on(m, -12, 60 + joint(0))], [2.46, on(m, -8, 62 + joint(2))], [2.66, on(m, -8, 60 + joint(2))], [2.84, m.body(25, 92)], [3.26, m.hang("near")]]), { hz: 12, layer: t > 0.3 && t < 1.7 ? 1 : 0 });
      m.hand("far", t < 1.72 ? m.path([[0.06, m.hang("far")], [0.38, farHold], [1.74, farHold]]) : m.path([[1.72, farHold], [2.02, on(m, -24, 54)], [2.24, on(m, -24, 54 + joint(1))], [2.46, on(m, -24, 54 + joint(1))], [2.9, m.body(-19, 106)], [3.26, m.hang("far")]]), { hz: 12, layer: t > 0.3 && t < 1.7 ? 1 : 0 });
      if (t > 0.34 && t < 1.66) m.carry("near", SNOW_HEAD, { follow: 0, grip: "rest", scale: size / m.scale });
      for (const at of [0.42, 0.6, 0.78]) if (m.passed(at)) m.sound("rustle", { loudness: 0.4 });
      if (m.passed(1.02)) m.emit("sweat", m.body(-20, 20), { vx: -14, vy: -16, size: 0.7 });
      if (m.passed(1.66)) m.sound("thud", { loudness: 0.5 });
      if (m.passed(1.68)) for (const vx of [-24, 24]) m.emit("dust", on(m, vx / 2, 56), { vx, vy: -6, size: 0.6 });
      for (const at of [2.12, 2.34, 2.56]) if (m.passed(at)) {
        m.sound("tap", { loudness: 0.5 });
        m.haptic("soft");
      }
      m.look({ x: m.toy.x, y: m.toy.ground - (t < 0.9 ? 10 : 70) }, m.hold(0, 2.7, 0.2, 0.4));
      m.face(t > 0.86 && t < 1.66 ? "wince" : t > 2.6 ? "smile" : "focus");
    },
  },
  {
    // 등 뒤에 감춰 둔 모자를 꺼내 씌우고, 코를 톡 눌러 준 뒤 물러난다.
    seconds: 3.9,
    hit: 1.24,
    play(m) {
      const { t } = m;
      const wear = m.hold(0.5, 1.34, 0.44, 0.3);
      const poke = m.hold(1.72, 1.86, 0.2, 0.2);
      const joy = m.hold(2.36, 3.1, 0.24, 0.3);
      const hop = Math.max(0, Math.sin((t - 2.4) * 11)) * m.hold(2.4, 2.9, 0.05, 0.1);
      m.pose(sumOf([{ tilt: -0.05, bend: -2 }, m.hold(0.04, 0.3, 0.2, 0.25)], [{ bend: 9, shift: 7, rise: 7, lean: 0.03, headY: -2, tilt: -0.02 }, wear], [{ turn: 0.55 }, m.hold(0, 1.9, 0.2, 0.4)], [{ bend: 7, shift: 6, tilt: 0.08, headX: 2 }, poke], [stepBack(m, 1.98, 3.4), 1], [{ tilt: 0.07, rise: 2 + 2 * hop, headY: -1 }, joy]), 7);
      const nose = m.spot(m.toy.x + 9, m.toy.ground - 76);
      const brim = on(m, -12, HAT_UP);
      const behind = m.body(4, 112);
      const nudge = 1.5 * Math.sin((t - 1.24) * 26) * m.hold(1.26, 1.4, 0.03, 0.08);
      const settled = { x: brim.x + nudge, y: brim.y };
      m.hand("near", m.path([[0.02, m.hang("near")], [0.26, behind], [0.36, behind], [0.66, m.body(36, 78)], [0.98, { x: brim.x, y: brim.y - 20 }], [1.22, settled, easeIn], [1.46, settled], [1.66, mixPoints(m.body(30, 60), nose, 0.55)], [1.78, nose, easeIn], [1.86, nose], [2.06, m.body(30, 74)], [2.5, m.body(35, 60 - 5 * hop)], [3.05, m.body(35, 63 - 5 * hop)], [3.76, m.hang("near")]]), { hz: 11, layer: t > 0.5 && t < 2 ? 1 : 0 });
      const farBrim = on(m, -27, HAT_UP - 1);
      // 먼 팔은 머리 뒤로 지나간다. 앞에 그리면 모자를 씌우는 동안 얼굴을 가린다.
      m.hand("far", m.path([[0.3, m.hang("far")], [0.7, m.body(10, 84)], [0.98, { x: farBrim.x, y: farBrim.y - 20 }], [1.24, farBrim, easeIn], [1.4, farBrim], [1.62, m.body(0, -2)], [1.8, m.body(-31, 14)], [2.06, m.body(-38, 78)], [2.56, m.body(-32, 74 - 4 * hop)], [3.02, m.body(-32, 77 - 4 * hop)], [3.76, m.hang("far")]]), { hz: 11, layer: t > 0.6 && t < 2.05 ? -1 : 0 });
      if (t > 0.34 && t < 1.24) m.carry("near", HAT, { follow: 0, angle: 0.35 * m.hold(0.3, 0.7, 0.1, 0.4), x: 0, scale: track(t, [[0.34, 0.35], [0.66, 1]]) / m.scale });
      if (m.passed(1.78)) {
        m.sound("pop", { loudness: 0.5 });
        m.haptic("soft");
        m.emit("sparkle", m.spot(m.toy.x + 16, m.toy.ground - 84), { vy: -20, size: 0.6 });
      }
      if (m.passed(2.42)) m.emit("heart", m.body(28, 34), { vx: 18, vy: -48, size: 0.9 });
      if (m.passed(2.62)) m.emit("heart", m.body(-24, 28), { vx: -14, vy: -44, size: 0.7 });
      m.look({ x: m.toy.x, y: m.toy.ground - 84 }, m.hold(0.3, 3.3, 0.3, 0.4));
      m.face(t > 2 ? "proud" : t > 0.6 && t < 1.3 ? "focus" : undefined);
    },
  },
];
/** 눈사람 */
export const snowman = stagesOf(SNOW_STAND, snowStages);

const CAIRN_STAND = { out: 38, front: 14 };

/** 돌 하나를 집어 얹는다. 위의 돌일수록 작아서 오래 가만히 내려놓는다 */
const putStone = (index: number): TStage => {
  const spare = CAIRN_SPARES[index]!;
  const { x, y, ry } = CAIRN_STONES[index + CAIRN_BASE]!;
  const art = STONES[index]!;
  const isLast = index === CAIRN_SPARES.length - 1;
  const grab = 0.56;
  const hit = 1.66 + index * 0.1;
  const free = hit + 0.34;
  const seconds = isLast ? free + 2.05 : free + 1.05;
  return {
    seconds,
    hit,
    play(m) {
      const { t } = m;
      const down = m.hold(0.06, grab + 0.06, grab - 0.14, 0.46);
      const work = m.hold(grab + 0.3, free + 0.1, 0.44, 0.42);
      // 돌이 닿은 뒤 손끝으로 흔들림을 느끼며 아주 조금씩 맞춘다.
      const feel = m.hold(hit - 0.1, free - 0.06, 0.1, 0.1) * Math.sin((t - hit) * 15);
      const breath = m.hold(hit - 0.3, free, 0.3, 0.3);
      const joy = isLast ? m.hold(free + 0.55, free + 1.3, 0.24, 0.3) : 0;
      m.pose(
        sumOf(
          [{ rise: 2, shift: -3, headY: -1 }, m.hold(0, 0.08, 0.08, 0.16)],
          [{ crouch: 44, bow: 25, knees: 0.5, bend: 8, shift: 5, tilt: 0.05, headX: 2 }, down],
          [{ crouch: 11 - 3 * index, bow: 13 - 2 * index, knees: 0.3, bend: 5, shift: 3, tilt: 0.05 }, work],
          [{ turn: 0.6 }, m.hold(0, seconds - 0.42, 0.24, 0.24)],
          [{ stretch: 0.008, headY: -1, bend: 0.5 * feel }, breath],
          isLast ? [stepBack(m, free + 0.16, seconds - 0.5), 1] : [{ bow: 3, headY: 1.5, tilt: 0.05 }, m.hold(free + 0.22, free + 0.5, 0.2, 0.3)],
          [{ tilt: 0.06, headY: -1 }, joy],
        ),
        t < grab ? 9 : 6,
      );
      const top = y - ry + 1;
      const lying = m.spot(m.toy.x + spare.x, m.toy.ground + spare.front - 2 * ry + 1);
      const set = m.spot(m.toy.x + x, m.toy.ground + top);
      const over = { x: set.x, y: set.y - 15 };
      const settled = { x: set.x + 0.5 * feel, y: set.y };
      const chest = m.body(24, 108);
      const claps = isLast ? m.hold(free + 0.6, free + 1.2, 0.2, 0.2) * Math.abs(Math.sin((t - free - 0.6) * 10)) : 0;
      const proud = isLast ? [m.body(5 + 11 * claps, 102), m.body(1 - 11 * claps, 104)] : [m.body(20, 104), m.body(-14, 108)];
      m.hand("near", m.path([[0.04, m.hang("near")], [0.34, m.body(34, 122), easeIn], [grab - 0.03, lying, easeOut], [grab + 0.07, lying], [grab + 0.5, chest], [hit - 0.28, over], [hit - 0.04, set], [free - 0.1, settled], [free + 0.12, { x: set.x, y: set.y - 9 }], [free + 0.52, proud[0]!], [seconds - 0.5, proud[0]!], [seconds - 0.06, m.hang("near")]]), { hz: 11, layer: t > grab && t < hit ? 1 : 0 });
      // 반대쪽 손은 돌의 밑을 받치다가, 얹을 때 탑의 옆에서 쓰러질까 봐 감싸고 있는다.
      const half = 2 * ry * (1 / m.scale);
      const support = (at: IPoint) => ({ x: at.x - m.side * 7, y: at.y + half });
      const guard = m.spot(m.toy.x - m.side * 20, m.toy.ground + y + ry + 4);
      m.hand("far", m.path([[0.06, m.hang("far")], [grab, m.body(-6, 142)], [grab + 0.12, m.body(-4, 140)], [grab + 0.5, support(chest)], [hit - 0.3, guard], [free - 0.04, guard], [free + 0.2, { x: guard.x - m.side * 7, y: guard.y }], [free + 0.54, proud[1]!], [seconds - 0.5, proud[1]!], [seconds - 0.06, m.hang("far")]]), { hz: 9, layer: isLast && t > free + 0.4 && t < seconds - 0.4 ? 1 : 0 });
      if (t >= grab && t < hit) {
        m.carry("near", art, { follow: 0, angle: 0.12 * m.hold(grab + 0.1, hit - 0.5, 0.2, 0.3), scale: 1 / m.scale });
        m.tell({ lifted: 1 });
      }
      if (m.passed(grab)) {
        m.sound("tap", { loudness: 0.5 });
        m.haptic("soft");
      }
      if (m.passed(free + 0.02)) m.sound("tap", { loudness: 0.25 });
      if (isLast) for (const at of [0.6 + Math.PI / 10, 0.6 + Math.PI / 5]) if (m.passed(free + at)) m.sound("tap", { loudness: 0.35 });
      if (isLast && m.passed(free + 0.7)) m.emit("sparkle", m.body(30, 50), { vx: 10, vy: -30, size: 0.8 });
      m.look({ x: m.toy.x, y: m.toy.ground + (t < grab ? 8 : y) }, m.hold(0, seconds - 0.5, 0.2, 0.4));
      m.face(t > hit - 0.4 && t < free ? "focus" : t > free + 0.3 ? "smile" : undefined);
    },
  };
};

const SCATTER = 0.44;
const cairnStages: readonly TStage[] = [
  {
    // 위의 돌을 옆에서 밀어 떨어뜨린다. 떨어진 돌은 쌓기 전에 있던 자리에 놓인다.
    seconds: 2,
    hit: 0.6,
    play(m) {
      const { t } = m;
      const back = m.hold(0.06, 0.34, 0.26, 0.16);
      const push = m.hold(0.46, 0.72, 0.16, 0.36);
      const startle = m.hold(0.78, 1.1, 0.12, 0.3);
      m.pose(sumOf([{ shift: -4, lean: -0.03, bend: -3 }, back], [{ shift: 6, bend: 9, bow: 10, crouch: 8, headX: 2 }, push], [{ shift: -4, headY: -2, rise: 3, tilt: -0.04 }, startle], [{ turn: 0.6 }, m.hold(0, 1.66, 0.24, 0.24)]), 10);
      const top = on(m, -12, 56);
      m.hand("near", m.path([[0.02, m.hang("near")], [0.36, m.body(22, 82)], [0.58, top, easeIn], [0.76, on(m, 6, 50), easeOut], [1.02, m.body(22, 88)], [1.4, m.body(22, 92)], [1.94, m.hang("near")]]), { hz: 12 });
      m.hand("far", m.path([[0.1, m.hang("far")], [0.5, m.body(-16, 112)], [0.98, m.body(-15, 90)], [1.4, m.body(-15, 94)], [1.94, m.hang("far")]]));
      if (m.passed(0.6))
        CAIRN_SPARES.forEach((spare, index) =>
          m.toss("near", STONES[index]!, { x: m.toy.x + spare.x, ground: m.toy.ground + spare.front - CAIRN_STONES[index + CAIRN_BASE]!.ry * 2 }, { arc: 10 + index * 7, seconds: SCATTER, scale: 1 / m.scale, follow: 0, tail: 0, isEffect: false }),
        );
      if (t >= 0.6 && t < 0.6 + SCATTER) m.tell({ scattered: 1 });
      if (m.passed(0.6 + SCATTER)) {
        m.sound("clack", { loudness: 0.6 });
        m.emit("dust", on(m, 0, -12), { vy: -10, size: 0.7 });
      }
      m.look({ x: m.toy.x, y: m.toy.ground - (t < 0.7 ? 50 : 0) }, m.hold(0, 1.5, 0.2, 0.4));
      m.face(t > 0.72 && t < 1.15 ? "surprised" : t > 1.15 ? "happy" : undefined);
    },
  },
  ...CAIRN_SPARES.map((_, index) => putStone(index)),
];
/** 돌탑 */
export const cairn = stagesOf(CAIRN_STAND, cairnStages);
