import type { IHandShape, IMoves, IRoutine } from "@/features/pet/routine";
import type { IPoint } from "@/features/pet/ink";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { SCOPE } from "@/features/pet/meet/venueArtHill";
import { SWITCH } from "@/features/pet/meet/venueArtShore";
import { WARMING } from "@/features/pet/meet/venueProps";
import { sumOf } from "./pick";
import { MATCH, MATCH_BOX, MATCH_LIT, MATCH_OUT, SAND, SAND_BITS } from "./toolThings";

/** 눈을 대고 보거나 불을 켜고 끄는 놀 것의 안무. 켜 둔 것을 끌 때는 놀 것의 값이 0이다 */
const switched = (on: IRoutine, { seconds, hit, play }: IRoutine): IRoutine => ({ ...on, by: value => (value ? {} : { seconds, hit, play, loop: undefined, onlook: undefined }) });

/** 선 자세에서 눈의 높이. 그림판 좌표다 */
const EYES = 38.5;
const FEET = 211;

/** 선 사람의 눈이 바닥에서 up(장소 좌표)만큼 뜬 데까지 내려갈 거리 */
const dropTo = (m: IMoves, y: number) => FEET - EYES - (m.stood.ground - y) / m.scale;

const EYE_AT = 0.72;
const SEEN = 1.75;
const AWAY = SEEN + 0.5;

/** 망원경의 몸통을 aim만큼 돌렸을 때 그 위의 한 점. 축에서 잰 거리를 받아 장소 좌표로 준다 */
const tubeAt = (m: IMoves, aim: number, { x, y }: IPoint): IPoint => ({ x: m.toy.x + SCOPE.pivot.x + x * Math.cos(aim) - y * Math.sin(aim), y: m.toy.ground + SCOPE.pivot.y + x * Math.sin(aim) + y * Math.cos(aim) });

/**
 * 망원경 보기. 통을 잡고 몸을 숙여 접안경에 눈을 대고, 통을 천천히 돌려 하늘을 훑는다. 무언가를 찾으면 멈췄다가 눈을 떼고 놀라서 하늘을 맨눈으로 본다.
 * 접안경이 키보다 높으면 발돋움하고 낮으면 무릎과 허리를 나눠 굽힌다
 */
export const scope: IRoutine = {
  seconds: 3.5,
  hit: SEEN,
  onlook: [{ do: "gaze", from: AWAY + 0.1, at: [240, 330] }],
  busy: AWAY + 0.6,
  stand: { out: 33, front: 4, from: -1, at: () => SCOPE.eye.x },
  play(m) {
    const { t } = m;
    const peer = m.hold(0.1, AWAY - 0.1, 0.5, 0.34);
    const aim = track(t, [[0.5, 0], [0.86, 0.05], [1.3, -0.13], [1.56, -0.05], [SEEN - 0.02, -0.075], [AWAY, -0.075], [AWAY + 0.7, 0]]);
    const eye = tubeAt(m, aim, SCOPE.eye);
    const drop = dropTo(m, eye.y);
    const crouch = clamp(drop * 0.5, 0, 32);
    const wow = m.hold(AWAY + 0.02, AWAY + 0.5, 0.14, 0.4);
    const glad = m.hold(AWAY + 0.4, 3.2, 0.24, 0.3);
    const found = m.hold(SEEN - 0.02, SEEN + 0.3, 0.08, 0.2);

    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 3.2, 0.24, 0.3) - 0.4 * glad],
        [{ crouch, bow: clamp(drop - crouch, -2, 42), rise: clamp(-drop, 0, 10), headX: 2, shift: 2 }, peer],
        [{ bend: -3, headX: 1.5 }, peer * (1 - found)],
        [{ headY: 1, crouch: 1.5 }, found],
        [{ bend: -6, shift: -5, lean: -0.03, headY: -3, rise: 3 }, wow],
        [{ rise: 2 + 2 * Math.abs(Math.sin((t - AWAY) * 7)), tilt: -0.05 }, glad],
      ),
    );
    const grip = m.spot(...xy(tubeAt(m, aim, { x: -25, y: 13 })));
    const knob = m.spot(...xy(tubeAt(m, aim, { x: -44, y: 12 })));
    const focus = { x: knob.x, y: knob.y + 1.5 * Math.sin(t * 9) * m.hold(0.8, 1.2, 0.1, 0.2) };
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.42, grip, easeOut], [AWAY + 0.05, grip], [AWAY + 0.3, m.body(42, 30)], [2.95, m.body(40, 22)], [3.15, m.body(50, 76)], [3.48, m.hang("near")]]), { hz: 12 });
    m.hand("far", m.path([[0.1, m.hang("far")], [EYE_AT - 0.08, focus], [AWAY - 0.1, focus], [AWAY + 0.16, m.body(8, 64)], [3.05, m.body(6, 74)], [3.45, m.hang("far")]]), { hz: 10, layer: t > AWAY ? 1 : 0 });
    if (t > 0.42 && t < AWAY + 0.06) m.tell({ aim });
    if (peer > 0.5) m.look({ x: m.toy.x + 200, y: eye.y + 4 }, 0.5);
    else if (t < 0.4) m.look(eye, m.span(0, 0.2));
    else m.look({ x: m.toy.x + 240, y: m.toy.ground - 330 }, m.hold(AWAY - 0.1, 3.1, 0.15, 0.3));
    m.face(t > 0.55 && t < SEEN ? "focus" : t < AWAY + 0.48 && t > SEEN + 0.05 ? "surprised" : t > AWAY && t < 3.3 ? "happy" : undefined);
    if (m.passed(0.42)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(0.95) || m.passed(1.1)) m.sound("tap", { loudness: 0.25 });
    if (m.passed(AWAY)) m.emit("surprise", m.body(6, -14), { vy: -18 });
    m.lens(0.25 * m.hold(0.1, AWAY, 0.5, 0.4), { x: eye.x, y: eye.y }, 0.8 * m.hold(0.1, AWAY, 0.5, 0.4));
  },
};

const xy = ({ x, y }: IPoint): [number, number] => [x, y];

const DRAWN = 0.72;
const LIT = 0.95;
const KINDLED = 1.55;
const PUFFS = [2.0, 2.55] as const;
const WARM = { from: 3.1, to: 5.9, rounds: 4 };
const UP = WARM.to + 0.15;

/** 쪼그려 앉아 불 앞에서 하는 자세 */
const SQUAT = { crouch: 40, bow: 17, knees: 0.25, ahead: 0.35, bend: 4, turn: 0.75 } as const;

/** 모닥불의 밑동에서 불꽃이 이는 데 */
const emberAt = (m: IMoves): IPoint => m.spot(m.toy.x - m.side * 13, m.toy.ground - 15);

/**
 * 불 피우기. 쪼그려 앉아 성냥을 그어 손으로 감싸 장작 밑에 대고, 불이 붙으면 성냥을 털어 끈 뒤 몸을 낮춰 두 번 길게 분다.
 * 불꽃이 커지면 두 손을 번갈아 뒤집고 비비며 쬔다
 */
const fireOn: IRoutine = {
  seconds: UP + 0.75,
  hit: KINDLED,
  stand: { out: 69, front: 3 },
  loop: WARM,
  play(m) {
    const { t } = m;
    const squat = m.hold(0.04, UP, 0.42, 0.5);
    const strike = track(t, [[DRAWN - 0.12, 0], [DRAWN, 1, easeIn], [DRAWN + 0.2, 0]]);
    const offer = m.hold(LIT + 0.1, KINDLED + 0.16, 0.34, 0.22);
    const puff = PUFFS.reduce((most, at) => Math.max(most, m.hold(at - 0.02, at + 0.28, 0.1, 0.14)), 0);
    const inhale = PUFFS.reduce((most, at) => Math.max(most, m.hold(at - 0.24, at - 0.06, 0.14, 0.08)), 0);
    const near = m.hold(PUFFS[0] - 0.24, PUFFS[1] + 0.34, 0.24, 0.3);
    const isWarm = t >= WARM.from && t < WARM.to;
    const turnOf = ((t - WARM.from) / (WARM.to - WARM.from)) * Math.PI * 2;
    const cycle = isWarm ? turnOf : 0;
    const sway = isWarm ? Math.sin(cycle) : 0;

    m.pose(
      sumOf(
        [SQUAT, squat],
        [{ twist: 0.14, headY: 1 }, strike],
        [{ bow: 7, bend: 5, shift: 3 }, offer],
        [{ bow: 10, bend: 8, headX: 3, crouch: 3, pitch: 0.2 }, near],
        [{ bend: -3, headY: -2, stretch: 0.012 }, inhale],
        [{ bend: 2, headX: 2, mouth: 0.5 }, puff],
        [{ crouch: -3 * (1 - Math.cos(cycle * 2)) * 0.5, tilt: 0.05 * sway, shift: 1.6 * sway, headY: 0.7 * Math.sin(cycle * 2) }, squat],
      ),
    );

    const ember = emberAt(m);
    const [boxAt, matchAt] = [m.body(13, 98), m.body(20, 97)];
    const cup = { x: ember.x - m.side * 13, y: ember.y - 9 };
    const rub = isWarm ? track((cycle / (Math.PI * 2)) % 1, [[0, 0], [0.5, 0], [0.6, 1], [0.84, 1], [0.97, 0], [1, 0]]) : 0;
    const chafe = Math.sin((t - WARM.from) * 17) * rub;
    const { near: warmNear, far: warmFar } = warmHands(m, cycle, rub, chafe);
    const shake = Math.sin((t - KINDLED) * 46) * 5 * m.hold(KINDLED + 0.24, KINDLED + 0.38, 0.05, 0.06);
    const shape: IHandShape = { hz: 12, layer: 1 };
    m.hand(
      "near",
      m.path([
        [0, m.hang("near")],
        [0.1, m.hang("near")],
        [0.28, m.body(14, 112)],
        [0.5, m.body(9, 100)],
        [DRAWN - 0.12, m.body(7, 101)],
        [DRAWN, m.body(24, 92), easeIn],
        [LIT, matchAt],
        [LIT + 0.1, matchAt],
        [KINDLED - 0.06, { x: ember.x - m.side * 9, y: ember.y + 1 }],
        [KINDLED + 0.12, { x: ember.x - m.side * 9, y: ember.y + 1 }],
        [KINDLED + 0.3, { x: m.body(34, 92).x + shake, y: m.body(34, 92).y - Math.abs(shake) * 0.4 }],
        [PUFFS[0] - 0.1, m.body(26, 116)],
        [PUFFS[1] + 0.3, m.body(26, 116)],
        [WARM.from, warmNear],
        [WARM.to, warmNear],
        [UP + 0.2, m.body(26, 118)],
        [UP + 0.66, m.hang("near")],
      ]),
      shape,
    );
    m.hand(
      "far",
      m.path([
        [0, m.hang("far")],
        [0.12, m.hang("far")],
        [0.46, boxAt],
        [LIT, boxAt],
        [LIT + 0.08, { x: matchAt.x + m.side * 8, y: matchAt.y - 11 }],
        [KINDLED - 0.06, cup],
        [KINDLED + 0.1, cup],
        [PUFFS[0] - 0.14, m.body(31, 70)],
        [PUFFS[1] + 0.3, m.body(31, 70)],
        [WARM.from, warmFar],
        [WARM.to, warmFar],
        [UP + 0.2, m.body(12, 118)],
        [UP + 0.66, m.hang("far")],
      ]),
      { ...shape, layer: t > LIT && t < PUFFS[0] ? 2 : 1 },
    );
    if (t > 0.28 && t < LIT + 0.02) m.carry("far", MATCH_BOX, { grip: "wrap", follow: 0, angle: 0.25 });
    if (t > 0.34 && t < PUFFS[0] - 0.16) {
      const art = t < DRAWN ? MATCH : t < KINDLED + 0.3 ? MATCH_LIT[Math.floor(t * 11) % 2]! : MATCH_OUT;
      m.carry("near", art, { grip: "pinch", follow: 0, angle: track(t, [[DRAWN - 0.1, -0.9], [DRAWN, 0.5], [LIT + 0.1, 0.2], [KINDLED - 0.1, 1.15], [KINDLED + 0.1, 1.15], [KINDLED + 0.3, 0.3]]), y: 3 });
    }
    if (t >= KINDLED - 0.02) m.tell({ flame: t < UP + 0.3 ? track(t, [[KINDLED, 0.3], [PUFFS[0], 0.42], [PUFFS[0] + 0.3, 0.85], [PUFFS[1] - 0.05, 0.66], [PUFFS[1] + 0.26, 1.15], [WARM.from + 0.1, 1]]) : 1 });

    const fire = { x: m.toy.x, y: m.toy.ground - 18 };
    if (t < DRAWN) m.look({ x: m.stood.x + m.side * 30 * m.scale, y: m.stood.ground - 40 * m.scale }, m.span(0.1, 0.4));
    else m.look(fire, m.hold(DRAWN, UP, 0.2, 0.3) * (1 - 0.35 * rub));
    if (m.passed(DRAWN)) {
      m.sound("whisk", { loudness: 0.7 });
      m.haptic("light");
      for (const vx of [20, 50]) m.emit("sparkle", m.body(26, 92), { vx, vy: -30, size: 0.35 });
    }
    if (m.passed(KINDLED + 0.32)) m.emit("dust", m.body(34, 88), { vy: -30, size: 0.45 });
    for (const at of PUFFS) {
      if (m.passed(at)) m.sound("whisk", { loudness: 0.4 });
      if (m.passed(at + 0.05) || m.passed(at + 0.16)) m.emit("dust", m.mouth(), { vx: 90, vy: 34, size: 0.35 });
    }
    if (puff > 0.3) m.shut();
    m.face(puff > 0.3 ? "surprised" : t > 0.4 && t < KINDLED + 0.1 ? "focus" : isWarm ? "tender" : t > PUFFS[1] + 0.4 && t < UP + 0.5 ? "proud" : undefined);
    if (isWarm && m.every(2.8)) m.emit("heart", m.body(-16, 26), { vx: -8, size: 0.7 });
    m.lens(0.4 * m.hold(0.1, UP, 0.7, 0.6), { x: m.toy.x - m.side * 22, y: m.toy.ground - 42 });
  },
};

const SCOOPS = [0.55, 1.3] as const;
const THROWS = [0.95, 1.7] as const;
const DOUSED = THROWS[1];

/** 불 끄기. 쪼그려 앉아 두 손으로 모래를 퍼서 끼얹는다. 한 번에 불이 작아지고 두 번째에 꺼진다. 연기를 손으로 젓고 손을 턴다 */
const fireOff: IRoutine = {
  seconds: 3.3,
  hit: DOUSED,
  stand: fireOn.stand,
  play(m) {
    const { t } = m;
    const squat = m.hold(0.02, 2.5, 0.4, 0.45);
    const scoop = SCOOPS.reduce((most, at) => Math.max(most, m.hold(at - 0.14, at + 0.05, 0.16, 0.16)), 0);
    const fling = THROWS.reduce((most, at) => Math.max(most, m.hold(at - 0.03, at + 0.1, 0.1, 0.18)), 0);
    const wave = m.hold(DOUSED + 0.28, DOUSED + 0.72, 0.12, 0.14);
    const dustOff = m.hold(2.62, 3.0, 0.14, 0.14);
    m.pose(
      sumOf(
        [SQUAT, squat],
        [{ bow: 9, twist: -0.14, bend: -2, crouch: 4, headY: 2 }, scoop],
        [{ twist: 0.16, bend: 6, bow: -5, crouch: -5, shift: 4 }, fling],
        [{ bend: -6, tilt: -0.07, headX: -2, twist: -0.06 }, wave],
        [{ bow: 4, turn: 0.3, headY: 1 }, dustOff],
      ),
      7,
    );
    const ground = (out: number) => m.floor(out, 7);
    const keys = (out: number, lift: number, hand: "near" | "far") =>
      m.path([
        [0, m.hang(hand)],
        [0.1, m.hang(hand)],
        [SCOOPS[0] - 0.06, ground(out - 6)],
        [SCOOPS[0] + 0.06, ground(out + 3)],
        [THROWS[0] - 0.12, m.body(out - 2, 112 + lift)],
        [THROWS[0], m.body(out + 24, 90 + lift), easeIn],
        [THROWS[0] + 0.12, m.body(out + 26, 84 + lift), easeOut],
        [SCOOPS[1] - 0.06, ground(out - 6)],
        [SCOOPS[1] + 0.06, ground(out + 3)],
        [THROWS[1] - 0.12, m.body(out - 2, 112 + lift)],
        [THROWS[1], m.body(out + 24, 88 + lift), easeIn],
        [THROWS[1] + 0.12, m.body(out + 26, 82 + lift), easeOut],
        [DOUSED + 0.34, hand === "near" ? m.body(30 + 9 * Math.sin(t * 17), 56 + 3 * Math.cos(t * 17)) : m.body(10, 100)],
        [DOUSED + 0.72, hand === "near" ? m.body(30 + 9 * Math.sin(t * 17), 56 + 3 * Math.cos(t * 17)) : m.body(10, 100)],
        [2.66, m.body(15 + (hand === "near" ? 5 : 1), 102 + (hand === "near" ? -4 : 4) * Math.sin(t * 24))],
        [2.98, m.body(15 + (hand === "near" ? 5 : 1), 102 + (hand === "near" ? -4 : 4) * Math.sin(t * 24))],
        [3.28, m.hang(hand)],
      ]);
    m.hand("near", keys(27, 0, "near"), { hz: 12, layer: 1 });
    m.hand("far", keys(17, 2, "far"), { hz: 12, layer: 1 });
    SCOOPS.forEach((at, i) => {
      if (t > at + 0.02 && t < THROWS[i]!) m.carry("near", SAND, { grip: "rest", follow: 0, x: 5, y: -3 });
      if (m.passed(at)) {
        m.sound("rustle", { loudness: 0.5 });
        m.emit("dust", ground(24), { size: 0.5 });
      }
    });
    THROWS.forEach((at, i) => {
      if (!m.passed(at)) return;
      m.toss("near", SAND_BITS[i]!, { x: m.toy.x, ground: m.toy.ground - 4 }, { arc: 12, seconds: 0.2, isEffect: false, tail: 0.1 });
      m.sound("whisk", { loudness: 0.6 });
      for (const [vx, vy, size] of [[70, -70, 0.5], [105, -40, 0.35], [85, -95, 0.4]] as const) m.emit("crumb", m.palm("near"), { vx, vy, color: "#d8b98c", size });
    });
    if (t < DOUSED) m.tell({ flame: track(t, [[THROWS[0] + 0.08, 1], [THROWS[0] + 0.22, 0.4, easeOut], [THROWS[1], 0.55]]) });
    m.look({ x: m.toy.x, y: m.toy.ground - 14 }, m.hold(0, 2.5, 0.2, 0.3));
    m.face(wave > 0.3 ? "pinched" : t > 0.4 && t < DOUSED + 0.2 ? "focus" : undefined);
    if (m.passed(DOUSED)) m.haptic("light");
    if (m.passed(2.72) || m.passed(2.9)) {
      m.sound("clap", { loudness: 0.3 });
      m.emit("dust", m.body(18, 104), { size: 0.35 });
    }
    m.lens(0.3 * m.hold(0.1, 2.4, 0.6, 0.6), { x: m.toy.x - m.side * 22, y: m.toy.ground - 42 });
  },
};

const HEAT = { from: 0.72, to: 3.52, rounds: 5 };
const HEATED = HEAT.to + 0.15;

/** 이미 타는 불 쬐기. 쪼그려 앉아 두 손을 번갈아 뒤집고 비빈다. 둘이 마주 앉으면 손이 엇갈려 움직인다 */
const warm: Pick<IRoutine, "seconds" | "hit" | "busy" | "loop" | "onlook" | "play"> = {
  seconds: HEATED + 0.75,
  hit: 0.56,
  loop: HEAT,
  play(m) {
    const { t } = m;
    const squat = m.hold(0.04, HEATED, 0.5, 0.5);
    const isIn = t >= HEAT.from && t < HEAT.to;
    const cycle = isIn ? ((t - HEAT.from) / (HEAT.to - HEAT.from)) * Math.PI * 2 : 0;
    const sway = Math.sin(cycle) * m.side;
    m.pose(sumOf([SQUAT, squat], [{ crouch: -1.5 * (1 - Math.cos(cycle * 2)), tilt: 0.05 * sway, shift: 1.6 * sway, headY: 0.7 * Math.sin(cycle * 2) }, squat]));
    const rub = isIn ? track(cycle / (Math.PI * 2), [[0, 0], [0.5, 0], [0.6, 1], [0.84, 1], [0.97, 0], [1, 0]]) : 0;
    const { near, far } = warmHands(m, cycle, rub, Math.sin((t - HEAT.from) * 17) * rub);
    const shape: IHandShape = { hz: 12, layer: 1 };
    m.hand("near", m.path([[0, m.hang("near")], [0.1, m.hang("near")], [0.4, m.body(24, 116)], [HEAT.from, near], [HEAT.to, near], [HEATED + 0.2, m.body(26, 118)], [HEATED + 0.66, m.hang("near")]]), shape);
    m.hand("far", m.path([[0, m.hang("far")], [0.12, m.hang("far")], [0.42, m.body(12, 116)], [HEAT.from, far], [HEAT.to, far], [HEATED + 0.2, m.body(12, 118)], [HEATED + 0.66, m.hang("far")]]), shape);
    m.look({ x: m.toy.x, y: m.toy.ground - 18 }, m.hold(0, HEATED, 0.2, 0.3) * (1 - 0.35 * rub));
    m.face(t > 0.4 && t < HEATED + 0.4 ? "tender" : undefined);
    if (isIn && m.every(2.8)) m.emit("heart", m.body(-16, 26), { vx: -8, size: 0.7 });
    m.lens(0.4 * m.hold(0.1, HEATED, 0.7, 0.6), { x: m.toy.x - m.side * 22, y: m.toy.ground - 42 });
  },
};

/** 불을 쬐는 두 손. 가까운 손과 먼 손이 앞뒤로 엇갈리고, 반 바퀴마다(rub) 손을 모아 비빈다(chafe) */
const warmHands = (m: IMoves, cycle: number, rub: number, chafe: number) => {
  const toward = { x: 42 + 3.5 * Math.sin(cycle * 2), y: 96 - 2.5 * Math.cos(cycle * 2) + 2.5 };
  return {
    near: m.body(toward.x + (28 - toward.x) * rub + 3.5 * chafe, toward.y + (92 - toward.y) * rub - 2 * chafe),
    far: m.body(31 - 3.5 * Math.sin(cycle * 2) + (26 - 31) * rub - 3.5 * chafe, 102 + (95 - 102) * rub + 2 * chafe),
  };
};

/** 모닥불. 꺼져 있으면 피워서 쬐고, 타고 있으면 쬐기만 한다. 쬐는 동안 누르면 그 자리에서 끈다 */
export const fire: IRoutine = {
  ...switched(fireOn, fireOff),
  by: value => (value === WARMING ? warm : value ? {} : { seconds: fireOff.seconds, hit: fireOff.hit, play: fireOff.play, loop: undefined }),
  next: { verb: "모닥불 끄기", value: 0 },
  isOver: state => state === 0,
  join: { verb: "같이 모닥불 쬐기", value: WARMING },
};

/** 등불걸이에 걸린 랜턴의 고리에서 바닥판까지, 유리 가운데까지의 길이. 장소 좌표다 */
const LANTERN = { x: 22, up: 112, base: 26, glass: 15.5, wide: 7.5 } as const;
const TURNED = 1.2;
const TWISTS = [0.62, 0.9, 1.18] as const;

const lanternAt = (m: IMoves, swing: number, down: number, out: number): IPoint => {
  const x = m.toy.x + LANTERN.x - m.side * out;
  return m.spot(x - down * Math.sin(swing), m.toy.ground - LANTERN.up + down * Math.cos(swing));
};

/** 발돋움할 높이. 키가 작으면 고리까지 손이 닿지 않는다 */
const tiptoe = (m: IMoves) => clamp(-dropTo(m, m.toy.ground - LANTERN.up + LANTERN.glass) * 0.3, 0, 10);

const isHigh = (m: IMoves) => dropTo(m, m.toy.ground - LANTERN.up + LANTERN.glass) < -40;

/** 랜턴이 얼굴 높이로 오는 큰 키가 물러설 정도(0에서 1). 물러서지 않으면 머리가 랜턴을 가린다 */
const asideOf = (m: IMoves) => clamp((dropTo(m, m.toy.ground - LANTERN.up + LANTERN.glass) + 6) / 20, 0, 1);

/** 랜턴 켜기. 한 손으로 밑을 받치고 다른 손으로 손잡이를 세 번 돌린다. 켜지면 눈이 부셔 물러났다가 올려다본다 */
const lanternOn: IRoutine = {
  seconds: 2.9,
  hit: TURNED,
  umbrella: "aside",
  onlook: [{ do: "gaze", from: TURNED + 0.1, at: [LANTERN.x, LANTERN.up] }],
  busy: 2.0,
  stand: { out: 30, front: 6, from: 1, at: () => LANTERN.x },
  play(m) {
    const { t } = m;
    const reach = m.hold(0.06, 1.6, 0.4, 0.3);
    const aside = asideOf(m);
    const dazzle = m.hold(TURNED + 0.05, TURNED + 0.42, 0.1, 0.24);
    const admire = m.hold(TURNED + 0.5, 2.5, 0.26, 0.3);
    const twist = TWISTS.reduce((sum, at) => sum + track(t, [[at - 0.14, 0], [at, 1, easeOut], [at + 0.1, 0]]), 0);
    const swing = 0.05 * m.hold(0.44, 0.5, 0.1, 0.3) + 0.045 * twist * (t < 1.3 ? 1 : 0);
    m.pose(
      sumOf(
        [{ turn: 0.8 }, m.hold(0, 2.5, 0.24, 0.3)],
        [{ rise: tiptoe(m), bend: 4 - 7 * aside, stretch: 0.01, tilt: -0.05, pitch: -0.2, shift: 2 - 14 * aside }, reach],
        [{ twist: 0.05, tilt: 0.03 }, twist * reach],
        [{ bend: -8 + 4 * aside, lean: -0.05 * (1 - aside), shift: -5, headX: -3, tilt: -0.07, headY: 1 }, dazzle],
        [{ tilt: 0.06, headY: -1, rise: 1.5 }, admire],
      ),
      dazzle > 0.02 ? 7 : 5,
    );
    const base = lanternAt(m, swing, LANTERN.base + 1, 1);
    const knob = lanternAt(m, swing, LANTERN.base - 3, -LANTERN.wide + 1.5 * twist);
    const palm = { x: knob.x, y: knob.y + 4 * twist - 2 };
    // 랜턴이 머리보다 한참 높으면 먼 손은 밑에 닿지 않아서 뻗은 팔을 받친다.
    const steady = isHigh(m) ? m.body(24, 50) : base;
    m.hand("far", m.path([[0, m.hang("far")], [0.06, m.hang("far")], [0.22, m.body(6, 104)], [0.42, steady, easeOut], [1.62, steady], [2.0, m.body(-25, 96)], [2.5, m.body(-26, 95)], [2.85, m.hang("far")]]), { hz: 12, layer: t < 1.7 ? 1 : 0 });
    m.hand("near", m.path([[0.1, m.hang("near")], [0.26, m.body(44, 92)], [0.5, palm, easeOut], [TURNED + 0.04, palm], [TURNED + 0.2, m.body(24, 32)], [TURNED + 0.44, m.body(24, 32)], [TURNED + 0.72, m.body(24, 88)], [2.5, m.body(23, 92)], [2.85, m.hang("near")]]), { hz: 12, layer: t < TURNED + 0.6 ? 2 : 0 });
    if (t > 0.44 && t < 1.62) m.tell({ swing: -m.side * swing });
    m.look({ x: m.toy.x + LANTERN.x, y: m.toy.ground - LANTERN.up + LANTERN.glass }, m.hold(0, 2.5, 0.2, 0.3) * (1 - 0.6 * dazzle));
    TWISTS.forEach((at, i) => {
      if (m.passed(at - 0.05)) m.sound("tap", { loudness: 0.35, step: i * 2 });
    });
    if (m.passed(TURNED)) m.haptic("light");
    if (dazzle > 0.4) m.shut();
    m.face(t > 0.4 && t < TURNED ? "focus" : dazzle > 0.2 ? "wince" : t > TURNED && t < 2.7 ? "happy" : undefined);
    m.lens(0.3 * m.hold(0.1, 2.3, 0.5, 0.5), { x: m.toy.x + LANTERN.x + 8, y: m.toy.ground - 90 });
  },
};

const BLOWN = 1.15;

/** 랜턴 끄기. 한 손으로 랜턴의 밑을 잡아 얼굴 쪽으로 기울이고, 다른 손은 가슴에 얹은 채 숨을 모아 훅 분다 */
const lanternOff: IRoutine = {
  seconds: 2.5,
  hit: BLOWN + 0.06,
  stand: lanternOn.stand,
  play(m) {
    const { t } = m;
    const reach = m.hold(0.06, 1.55, 0.42, 0.34);
    const inhale = m.hold(0.72, BLOWN - 0.12, 0.24, 0.1);
    const puff = m.hold(BLOWN - 0.04, BLOWN + 0.28, 0.08, 0.18);
    const aside = asideOf(m);
    const swing = track(t, [[0.4, 0], [0.66, -0.16], [BLOWN, -0.16], [BLOWN + 0.16, 0.02], [1.55, 0]]);
    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 2.15, 0.24, 0.3)],
        [{ rise: tiptoe(m) * 1.2, bend: 5 - 8 * aside, shift: 3 - 17 * aside, tilt: -0.08, pitch: -0.25, headY: -2 }, reach],
        [{ bend: -7, headX: -2, stretch: 0.02, headY: -1 }, inhale],
        [{ bend: 6, headX: 3, shift: 3, mouth: 0.5 }, puff],
      ),
      7,
    );
    const base = lanternAt(m, swing, LANTERN.base + 1, 0);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.2, m.body(44, 96)], [0.42, base, easeOut], [1.5, base], [1.9, m.body(40, 92)], [2.45, m.hang("near")]]), { hz: 12 });
    m.hand("far", m.path([[0.14, m.hang("far")], [0.5, m.body(2, 96)], [1.0, m.body(3, 90)], [BLOWN + 0.1, m.body(0, 100)], [1.95, m.body(-12, 108)], [2.45, m.hang("far")]]), { hz: 12 });
    if (t > 0.42 && t < 1.55) m.tell({ swing });
    m.look({ x: m.toy.x + LANTERN.x, y: m.toy.ground - LANTERN.up + LANTERN.glass }, m.hold(0, 2.1, 0.2, 0.3));
    if (m.passed(BLOWN)) m.sound("whisk", { loudness: 0.5 });
    if (m.passed(BLOWN) || m.passed(BLOWN + 0.1)) m.emit("dust", { x: m.mouth().x + m.side * 9, y: m.mouth().y - 2 }, { vx: 110, vy: -46, size: 0.2 });
    for (const at of [0.3, 0.55]) if (m.passed(BLOWN + at)) m.emit("dust", lanternAt(m, 0, 2, 0), { vy: -36, size: 0.45 });
    if (puff > 0.3) m.shut();
    m.face(puff > 0.3 ? "surprised" : t > BLOWN + 0.3 && t < 2.3 ? "happy" : undefined);
    m.lens(0.3 * m.hold(0.1, 1.9, 0.5, 0.5), { x: m.toy.x + LANTERN.x + 8, y: m.toy.ground - 90 });
  },
};

export const lantern = switched(lanternOn, lanternOff);

/** 등대 손잡이의 끝. turn은 곧게 선 데에서 왼쪽으로 기운 각이다 */
const leverAt = (m: IMoves, turn: number, arm: number = SWITCH.arm): IPoint => m.spot(m.toy.x + SWITCH.x - arm * Math.sin(turn), m.toy.ground - 1 - SWITCH.pivot - arm * Math.cos(turn));

const LEVER_STAND = { out: 82, front: 5, from: -1, at: () => SWITCH.x } as const;
/** 한 번 당겨 본 손잡이가 걸려서 멈추는 때 */
const TESTED = 0.66;
const PULLED = 1.25;

/** 등대 켜기. 위로 선 손잡이를 두 손으로 잡아 한 번 당겨 보고, 뒤로 체중을 실어 끌어내린다. 불이 켜지면 손차양을 하고 올려다본다 */
const lightOn: IRoutine = {
  seconds: 2.95,
  hit: PULLED,
  onlook: [{ do: "gaze", from: PULLED + 0.25, at: [0, 280] }],
  busy: 1.9,
  stand: LEVER_STAND,
  play(m) {
    const { t } = m;
    const test = m.hold(0.56, 0.7, 0.1, 0.12);
    const coil = m.hold(0.82, 0.92, 0.14, 0.12);
    const pull = track(t, [[0.95, 0], [PULLED, 1, easeIn], [1.5, 0.9], [1.9, 0]]);
    const gaze = m.hold(1.8, 2.5, 0.28, 0.28);
    const turn = track(t, [[0.5, SWITCH.off], [TESTED, SWITCH.off + 0.14], [0.8, SWITCH.off + 0.04], [0.95, SWITCH.off + 0.06], [PULLED, SWITCH.on + 0.08, easeIn], [PULLED + 0.1, SWITCH.on - 0.06], [PULLED + 0.2, SWITCH.on]]);
    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 2.5, 0.24, 0.3) - 0.25 * gaze],
        [{ bend: 7, shift: 7, bow: 3 }, m.hold(0.06, 0.95, 0.34, 0.24)],
        [{ bend: -4, shift: -3, crouch: 3 }, test],
        [{ rise: 3, bend: 3, twist: 0.1, headY: -1 }, coil],
        [{ bend: -7.5, lean: -0.085, shift: -7.5, crouch: 20, bow: 9, twist: -0.18, tilt: 0.04 }, pull],
        [{ tilt: -0.07, headY: -2, rise: 1.5 }, gaze],
      ),
      t > 0.9 && t < 1.5 ? 9 : 5,
    );
    const knob = leverAt(m, turn);
    const below = leverAt(m, turn, SWITCH.arm - 4);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.2, m.body(44, 102)], [0.44, knob, easeOut], [1.56, knob], [1.86, m.body(20, 27)], [2.42, m.body(20, 27)], [2.62, m.body(46, 74)], [2.92, m.hang("near")]]), { hz: 32, elbowHz: 12, layer: 1 });
    m.hand("far", m.path([[0.06, m.hang("far")], [0.54, below, easeOut], [1.5, below], [1.9, m.body(-16, 98)], [2.5, m.body(-16, 98)], [2.9, m.hang("far")]]), { hz: 32 });
    if (t > 0.44 && t < 1.56) m.tell({ lever: turn });
    m.step("far", { x: track(t, [[0.9, 0], [1.06, -10], [1.6, -10], [1.9, 0]]), y: 5 * m.hold(0.92, 1.02, 0.06, 0.08) + 3 * m.hold(1.66, 1.8, 0.08, 0.08) });
    if (m.passed(0.44)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(TESTED)) m.sound("clack", { loudness: 0.3 });
    if (m.passed(PULLED)) {
      m.sound("clack");
      m.haptic("medium");
    }
    const lamp = { x: m.toy.x, y: m.toy.ground - 280 };
    m.look(t < 1.45 ? { x: m.toy.x + SWITCH.x, y: m.toy.ground - 50 } : lamp, m.hold(0, 2.5, 0.2, 0.3));
    m.face(t > 0.55 && t < PULLED + 0.1 ? (pull > 0.2 ? "wince" : "focus") : t > 1.6 && t < 2.7 ? "happy" : undefined);
    const up = m.hold(PULLED + 0.1, 2.4, 0.5, 0.45);
    m.lens(0.1 * up, { x: m.toy.x - 30, y: m.toy.ground - 150 }, 0.8 * up);
  },
};

const PUSHED = 1.0;

/** 등대 끄기. 내려간 손잡이 밑에 한 손을 받치고 무릎을 펴면서 밀어 올린다. 제자리에 걸리면 손을 턴다 */
const lightOff: IRoutine = {
  seconds: 2.3,
  hit: PUSHED,
  stand: LEVER_STAND,
  play(m) {
    const { t } = m;
    const sink = m.hold(0.06, 0.66, 0.36, 0.3);
    const push = track(t, [[0.66, 0], [PUSHED, 1, easeOut], [1.2, 0.85], [1.5, 0]]);
    const dust = m.hold(1.5, 1.86, 0.16, 0.16);
    const turn = track(t, [[0.6, SWITCH.on], [0.7, SWITCH.on + 0.05], [PUSHED, SWITCH.off - 0.06, easeIn], [PUSHED + 0.1, SWITCH.off]]);
    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 1.95, 0.24, 0.3) - 0.3 * dust],
        [{ crouch: 24, bow: 10, bend: -2, shift: -4, twist: -0.08 }, sink],
        [{ rise: 5, bend: 8, shift: 8, lean: 0.03, twist: 0.16, headY: -1 }, push],
        [{ bow: 3, headY: 1, tilt: 0.04 }, dust],
      ),
      7,
    );
    const knob = leverAt(m, turn);
    const rub = 4 * Math.sin(t * 24);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.46, { x: knob.x, y: knob.y + 3 }, easeOut], [1.16, { x: knob.x, y: knob.y + 3 }], [1.5, m.body(31, 97 - rub)], [1.9, m.body(31, 97 - rub)], [2.25, m.hang("near")]]), { hz: 32, layer: 1 });
    m.hand("far", m.path([[0.06, m.hang("far")], [0.46, m.body(4, 128)], [0.66, m.body(4, 128)], [PUSHED, m.body(-14, 104)], [1.2, m.body(-14, 104)], [1.5, m.body(24, 101 + rub)], [1.9, m.body(24, 101 + rub)], [2.25, m.hang("far")]]), { hz: 12, layer: dust > 0.2 ? 1 : 0 });
    if (t > 0.46 && t < 1.16) m.tell({ lever: turn });
    if (m.passed(0.46)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(PUSHED)) {
      m.sound("clack");
      m.haptic("light");
    }
    if (m.passed(1.58) || m.passed(1.8)) m.sound("clap", { loudness: 0.25 });
    m.look(t < 1.05 ? { x: m.toy.x + SWITCH.x, y: m.toy.ground - 50 } : { x: m.toy.x, y: m.toy.ground - 230 }, m.hold(0, 1.4, 0.2, 0.4));
    m.face(t > 0.5 && t < PUSHED + 0.1 ? "focus" : t > 1.3 && t < 2.1 ? "happy" : undefined);
  },
};

export const light = switched(lightOn, lightOff);
