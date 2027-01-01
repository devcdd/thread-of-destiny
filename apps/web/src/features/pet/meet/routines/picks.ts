import { APPLE_SPOTS } from "@/features/pet/meet/venueArtField";
import type { IMoves, IRoutine } from "@/features/pet/routine";
import { clamp, easeOut, track } from "@/features/pet/timing";
import { pickUp } from "./pick";
import { ACORN, APPLE, BERRIES, BERRIES_LEFT, BERRY, SHELLS } from "./things";

/** 줍고 따는 놀 것의 안무. 장소의 파일이 놀 것의 id마다 하나씩 가져다 쓴다 */

const SHELL_GRAB = 0.56;
const SHELL_RAISED = 1.06;
/** 조개를 귀에 대는 때. 가슴 앞에 가져온 때부터 잰다 */
const LISTEN = 0.46;
const LISTENED = 1.3;

/** 조개 줍기. 쪼그려 모래에서 집어 들고, 모래를 털어 보고, 귀에 대고 파도 소리를 듣는다 */
export const shell = (id: keyof typeof SHELLS) =>
  pickUp({
    grab: SHELL_GRAB,
    raised: SHELL_RAISED,
    admires: 1.5,
    stand: { out: 34, front: -4 },
    art: SHELLS[id],
    small: 0.62,
    at: m => m.spot(m.toy.x - m.side * 3, m.toy.ground - 9),
    reach: (_, k) => ({ crouch: 42 * k, bow: 24 * k, knees: 0.5 * k, bend: 6 * k, shift: 4 * k, tilt: 0.06 * k, headX: 2 * k }),
    rest: m => m.body(-13, 140),
    through: m => m.body(36, 118),
    admire(m, at) {
      const shake = m.hold(SHELL_RAISED + 0.04, SHELL_RAISED + 0.26, 0.08, 0.1) * Math.sin(at * 42);
      const near = m.hold(SHELL_RAISED + LISTEN - 0.2, SHELL_RAISED + LISTENED, 0.28, 0.2);
      const sway = Math.sin((at - LISTEN) * 4.2) * near;
      const ear = m.body(30 + 1.2 * sway, 42);
      const front = m.body(15, 84);
      return {
        stance: { turn: 0.1, tilt: 0.05 + 0.13 * near + 0.03 * sway, bend: 2 + 1.5 * sway, headX: 1.5 * near, shift: 1.5 * sway, pitch: 0.1 },
        near: { x: track(at, [[LISTEN - 0.22, front.x], [LISTEN - 0.08, m.body(33, 64).x], [LISTEN + 0.1, ear.x], [LISTENED, ear.x], [LISTENED + 0.2, m.body(30, 70).x]]) + 2 * shake, y: track(at, [[LISTEN - 0.22, front.y], [LISTEN + 0.1, ear.y], [LISTENED, ear.y], [LISTENED + 0.2, m.body(30, 70).y]]) },
        nearShape: { elbow: 0.45 + 0.75 * near },
        how: { angle: 0.14 * shake + 1.25 * near },
        gaze: 1 - near,
      };
    },
    extra(m) {
      if (m.passed(SHELL_GRAB)) m.emit("dust", m.floor(30, 3), { vx: 20, vy: -20, size: 0.5 });
      if (m.passed(SHELL_RAISED + 0.12)) m.emit("crumb", m.body(16, 98), { vx: 10, vy: 10, color: "#e9cf9c", size: 0.4 });
      if (m.passed(SHELL_RAISED + 0.2)) m.emit("crumb", m.body(20, 98), { vx: 24, vy: 0, color: "#e9cf9c", size: 0.3 });
      const at = m.t - SHELL_RAISED;
      if (at > LISTEN + 0.12 && at < LISTENED) m.shut();
      if (m.passed(SHELL_RAISED + LISTEN + 0.18)) m.emit("note", m.body(38, 24), { vx: 16, vy: -36, size: 0.7 });
      if (m.passed(SHELL_RAISED + LISTEN + 0.62)) m.emit("note", m.body(34, 16), { vx: 22, vy: -40, size: 0.6 });
      m.face(at > LISTEN ? "smile" : undefined);
    },
  });

const ACORN_GRAB = 0.52;
const ACORN_RAISED = 0.98;

/** 도토리 줍기. 쪼그려 집어 들고, 두 손가락으로 돌려 보다가 햇빛에 비춰 본다 */
export const acorn = pickUp({
  grab: ACORN_GRAB,
  raised: ACORN_RAISED,
  admires: 1.2,
  stand: { out: 32, front: -4 },
  art: ACORN,
  small: 0.66,
  at: m => m.spot(m.toy.x - m.side * 2, m.toy.ground - 7),
  reach: (_, k) => ({ crouch: 42 * k, bow: 25 * k, knees: 0.45 * k, bend: 6 * k, shift: 4 * k, tilt: 0.05 * k, headX: 2 * k }),
  rest: m => m.body(-13, 140),
  through: m => m.body(34, 120),
  admire(m, at) {
    const up = m.hold(ACORN_RAISED + 0.42, ACORN_RAISED + 0.98, 0.26, 0.2);
    const front = m.body(13, 80);
    const high = m.body(30, 30);
    return {
      stance: { turn: 0.1, tilt: 0.06 - 0.12 * up, headY: -1.5 * up, rise: 2.5 * up, bend: 1 - 3 * up, lean: -0.03 * up, yaw: 0.25 * up, pitch: -0.2 * up },
      near: { x: track(at, [[0.3, front.x], [0.46, m.body(32, 58).x], [0.62, high.x]]), y: track(at, [[0.3, front.y], [0.62, high.y]]) },
      nearShape: { elbow: 0.45 + 0.75 * up },
      how: { angle: 0.55 * Math.sin(at * 9) * m.hold(ACORN_RAISED - 0.1, ACORN_RAISED + 1, 0.15, 0.2) },
      gaze: 1 - up,
    };
  },
  extra(m) {
    if (m.passed(ACORN_GRAB)) m.emit("leaf", m.floor(28, 4), { vx: 18, vy: -40, size: 0.5 });
    if (m.passed(ACORN_RAISED + 0.66)) m.emit("sparkle", m.body(38, 18), { vy: -12, size: 0.55 });
    m.face(m.t > ACORN_RAISED + 0.5 ? "proud" : undefined);
  },
});

const BERRY_GRAB = 0.72;
const BERRY_RAISED = 1.16;
const BERRY_TAKE = 0.36;
const BERRY_EAT = 0.72;

/** 산딸기 따기. 덤불 앞에 몸을 숙여 줄기를 잡고 한 줌 훑어 딴 뒤, 손바닥의 것을 하나 집어 먹어 본다 */
export const berry = pickUp({
  grab: BERRY_GRAB,
  raised: BERRY_RAISED,
  admires: 1.5,
  stand: { out: 40, front: 4 },
  art: BERRIES,
  small: 0.8,
  grip: "rest",
  isTurned: true,
  at: m => m.spot(m.toy.x - m.side * 4, m.toy.ground - 26),
  reach(m, k) {
    // 잡은 줄기에서 열매가 떨어질 때까지 두 번 당긴다.
    const tug = m.hold(0.5, 0.66, 0.08, 0.06) * Math.sin((m.t - 0.5) * 34);
    return { crouch: 26 * k, bow: 26 * k, knees: 0.35 * k, bend: 7 * k - 2 * tug, shift: 4 * k - 2 * tug, tilt: 0.06 * k, headX: 2 * k };
  },
  rest: m => m.spot(m.toy.x - m.side * 12, m.toy.ground - 10),
  through: m => m.body(40, 104),
  admire(m, at) {
    const bite = m.hold(BERRY_RAISED + BERRY_EAT - 0.08, BERRY_RAISED + BERRY_EAT + 0.06, 0.16, 0.18);
    const chew = m.hold(BERRY_RAISED + BERRY_EAT + 0.16, BERRY_RAISED + 1.4, 0.1, 0.15) * Math.sin(at * 19);
    const palm = m.body(16, 92);
    const lips = { x: m.mouth().x - m.side * 2, y: m.mouth().y + 4 };
    const off = { x: palm.x - m.side * 3, y: palm.y - 6 };
    const low = m.body(-14, 108);
    return {
      stance: { turn: 0.3, tilt: 0.06 - 0.1 * bite, headY: 1.5 * bite + 0.5 * chew, pitch: 0.2 - 0.2 * bite, bend: 1.5, bow: 2, mouth: 0.3 * bite },
      near: palm,
      far: {
        x: track(at, [[0, low.x], [BERRY_TAKE, off.x], [BERRY_TAKE + 0.06, off.x], [BERRY_EAT, lips.x], [BERRY_EAT + 0.1, lips.x], [BERRY_EAT + 0.4, low.x]]),
        y: track(at, [[0, low.y], [BERRY_TAKE, off.y], [BERRY_TAKE + 0.06, off.y], [BERRY_EAT, lips.y], [BERRY_EAT + 0.1, lips.y], [BERRY_EAT + 0.4, low.y]]),
      },
      farShape: { layer: 2, elbow: 0.5 },
      held: at > BERRY_TAKE ? BERRIES_LEFT : BERRIES,
      how: { y: -2 },
      gaze: 1 - bite,
    };
  },
  extra(m) {
    const at = m.t - BERRY_RAISED;
    if (at > BERRY_TAKE && at < BERRY_EAT) m.carry("far", BERRY, { follow: 0, scale: 0.8 / m.scale });
    if (m.passed(BERRY_GRAB)) for (const vx of [-20, 24]) m.emit("leaf", m.spot(m.toy.x, m.toy.ground - 30), { vx, vy: -50, size: 0.5 });
    if (m.passed(0.56)) m.sound("rustle", { loudness: 0.5 });
    if (m.passed(BERRY_RAISED + BERRY_EAT)) m.sound("eat", { loudness: 0.6 });
    if (m.passed(BERRY_RAISED + 1.15)) m.emit("heart", m.body(26, 20), { vx: 12, vy: -44, size: 0.7 });
    if (at > BERRY_EAT && at < 1.4) m.cheek(2);
    m.face(at > BERRY_EAT - 0.2 && at < BERRY_EAT + 0.06 ? "bite" : at > BERRY_EAT && at < 1.05 ? "munch" : at > 1.05 ? "happy" : undefined);
  },
});

const APPLE_GRAB = 1;
const APPLE_RAISED = 1.52;
/** 발을 바닥에 붙이고 팔을 곧게 들었을 때 손바닥이 닿는 높이(그림판 단위) */
export const OVERHEAD = 223;
export const TIPTOE = 9;
/** 뛰어올라 꼭대기에 닿기까지의 시간(초) */
const AIRBORNE = 0.24;
const RUBS = 3;

/**
 * 사과 따기. 딸 사과를 올려다보고 팔을 뻗어 손바닥으로 감싼 뒤, 비틀어서 딴다. 팔이 모자라면 발돋움하고, 그래도 모자라면 폴짝 뛴다.
 * 딴 사과는 가슴에 문질러 닦고 들어 본다
 */
export const apple: IRoutine = { ...pickUp({
  grab: APPLE_GRAB,
  raised: APPLE_RAISED,
  admires: 1.5,
  stand: { out: 17, front: 4, at: value => APPLE_SPOTS[value]?.[0] ?? 0 },
  target: (value, toy) => ({ x: toy.x + (APPLE_SPOTS[value]?.[0] ?? 0), ground: toy.ground }),
  faces: 0.5,
  isTurned: true,
  art: APPLE,
  small: 0.72,
  at: m => m.spot(m.target.x, appleY(m) + 3),
  reach(m) {
    const { t } = m;
    const lack = (m.stood.ground - appleY(m) - 3) / m.scale - OVERHEAD;
    const hop = Math.max(0, lack - TIPTOE);
    const isHopping = hop > 2;
    const flight = clamp((t - APPLE_GRAB) / AIRBORNE, -1, 1);
    const up = m.hold(0.3, APPLE_GRAB + 0.04, 0.5, 0.3);
    const load = isHopping ? m.hold(APPLE_GRAB - AIRBORNE - 0.22, APPLE_GRAB - AIRBORNE - 0.06, 0.16, 0.08) + 0.7 * m.hold(APPLE_GRAB + AIRBORNE, APPLE_GRAB + AIRBORNE + 0.08, 0.06, 0.2) : 0;
    const twist = m.hold(0.72, APPLE_GRAB - 0.04, 0.1, 0.06) * Math.sin((t - 0.72) * 24);
    return {
      // 공중에서는 용수철이 늦는 만큼 앞당겨 뜬다.
      rise: clamp(lack, 0, TIPTOE) * up + hop * (1 - flight * flight),
      crouch: 15 * load,
      bow: 5 * load,
      stretch: 0.03 * up - 0.03 * load,
      bend: 3 * up + (isHopping ? 0 : 1.5 * twist),
      tilt: -0.05 * up,
      headY: -2 * up,
      shift: 3 * up,
    };
  },
  rest: m => m.body(-25, 106),
  way: (m, thing, chest) =>
    m.path([
      [0.12, m.hang("near")],
      [0.34, m.body(36, 92)],
      [0.56, m.body(33, 40)],
      [0.74, m.body(25, 2)],
      [APPLE_GRAB - 0.05, thing, easeOut],
      [APPLE_GRAB + 0.05, thing],
      [APPLE_GRAB + 0.24, m.body(38, 34)],
      [APPLE_GRAB + 0.4, m.body(36, 70)],
      [APPLE_RAISED, chest],
    ]),
  admire(m, at) {
    const rub = m.hold(APPLE_RAISED, APPLE_RAISED + 0.62, 0.1, 0.12) * Math.sin((at / 0.62) * RUBS * Math.PI * 2);
    const show = m.hold(APPLE_RAISED + 0.66, APPLE_RAISED + 1.36, 0.24, 0.2);
    const chest = m.body(5, 92);
    const high = m.body(25, 62);
    return {
      stance: { turn: 0.3, tilt: 0.07 - 0.02 * rub, bend: 1 - 1.2 * rub, bow: 3 * (1 - show), pitch: 0.25 - 0.25 * show, headX: 1, rise: 2 * show },
      near: { x: chest.x + (high.x - chest.x) * show, y: chest.y + (high.y - chest.y) * show + 4.5 * rub },
      far: m.body(-14, 104),
      farShape: { elbow: 0.35 },
      how: { angle: 0.3 * rub - 0.15 * show },
    };
  },
  extra(m) {
    const at = m.t - APPLE_RAISED;
    if (m.passed(0.78)) m.sound("rustle", { loudness: 0.6 });
    for (const rub of [0.1, 0.3, 0.5]) if (m.passed(APPLE_RAISED + rub)) m.sound("tap", { loudness: 0.35 });
    if (m.passed(APPLE_RAISED + 0.86)) m.emit("sparkle", m.body(36, 50), { vy: -14, size: 0.7 });
    if (m.passed(APPLE_RAISED + 1.02)) m.emit("heart", m.body(-22, 18), { vx: -10, vy: -44, size: 0.7 });
    m.face(m.t > 0.3 && m.t < APPLE_GRAB ? "focus" : at > 0.7 ? "proud" : undefined);
  },
}), umbrella: "aside" };

const appleY = (m: IMoves) => m.toy.ground + (APPLE_SPOTS[m.value]?.[1] ?? 0);
