import type { IMoves, IRoutine } from "@/features/pet/routine";
import type { IPoint } from "@/features/pet/ink";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { BELL_CORD } from "@/features/pet/meet/venueArtHill";
import { WINDMILL_HUB } from "@/features/pet/meet/venueArtField";
import { sumOf } from "./pick";

/** 몸무게를 실어 밀거나 당기는 놀 것의 안무. 팔이 먼저 닿고 몸이 뒤따르며, 놓고 나면 반동을 몸이 받는다 */

/** 날개에서 손으로 미는 데. 축에서 살을 따라 잰 거리다 */
const BLADE_GRIP = 149;
const PUSHED = 1.42;

/** 아래로 온 날개의 한 점. blade는 곧게 내려온 데에서 오른쪽으로 벌어진 각이고, wide는 날개의 살에서 천 쪽(왼쪽)으로 잰 거리다 */
const bladeAt = (m: IMoves, blade: number, long: number, wide: number): IPoint => m.spot(m.toy.x + long * Math.sin(blade) - wide * Math.cos(blade), m.toy.ground - WINDMILL_HUB + long * Math.cos(blade) + wide * Math.sin(blade));

/**
 * 풍차 돌리기. 아래로 온 날개를 두 손으로 받쳐 잡고 한 번 밀어 보지만 조금만 돈다. 무릎을 굽혀 힘을 모았다가 발로 땅을 밀며 온몸으로 밀어 보낸다.
 * 날개가 시계 방향으로 돌아서 늘 오른쪽에 서서 왼쪽으로 민다
 */
export const windmill: IRoutine = {
  seconds: 3.1,
  hit: PUSHED,
  umbrella: "aside",
  onlook: [{ do: "gaze", from: PUSHED + 0.15, at: [0, 230] }],
  busy: PUSHED + 0.8,
  stand: { out: 76, front: 10, from: 1 },
  play(m) {
    const { t } = m;
    const grip = m.hold(0.08, PUSHED + 0.02, 0.42, 0.18);
    const test = m.hold(0.66, 0.78, 0.14, 0.14);
    const coil = m.hold(0.92, 1.1, 0.2, 0.14);
    const shove = track(t, [[1.12, 0], [PUSHED, 1, easeIn], [PUSHED + 0.14, 0.9], [PUSHED + 0.5, 0]]);
    const back = m.hold(PUSHED + 0.34, 2.6, 0.3, 0.3);
    const gust = m.hold(PUSHED + 0.5, 2.45, 0.2, 0.25);
    // 날개가 머리보다 높으면 발돋움하고, 얼굴 높이로 오면 몸을 뒤로 빼서 팔이 얼굴을 가리지 않게 한다.
    const high = clamp((WINDMILL_HUB - BLADE_GRIP) / m.scale - 168, -40, 46);
    const aside = clamp(-high / 24, 0, 1);
    const blade = track(t, [[0.5, 0.3], [0.62, 0.3], [0.78, 0.235], [0.96, 0.285], [1.12, 0.29], [PUSHED, 0.03 + 0.09 * clamp((high - 18) / 24, 0, 1), easeIn]]);
    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 2.65, 0.24, 0.3) - 0.2 * back],
        [{ rise: clamp(high * 0.33, 0, 13), bend: 4, shift: clamp(72 - 33 / m.scale, -8, 8) + 11 * clamp((high - 6) / 24, 0, 1) - 18 * aside, lean: -0.05 * aside, tilt: -0.04 }, grip],
        [{ bend: 5, shift: 5, lean: 0.03 }, test],
        [{ bend: 2, shift: -2, crouch: 11, bow: 4, twist: -0.1 }, coil * (1 - 0.6 * clamp((high - 6) / 24, 0, 1))],
        [{ bend: 8, shift: 26, lean: 0.11, crouch: 4, bow: 5, twist: 0.18, rise: 3, headY: 2 }, shove],
        [{ bend: -4, shift: -3, lean: -0.03, tilt: -0.05, headY: -1 }, back],
        [{ tilt: 0.03 * Math.sin(t * 9), headX: -1.5 }, gust],
      ),
      t > 1.05 && t < PUSHED + 0.1 ? 9 : 5,
    );
    const edge = bladeAt(m, blade, BLADE_GRIP - 2, 20 + 14 * aside);
    const spar = bladeAt(m, blade, BLADE_GRIP, -2 + 18 * aside);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.22, m.body(44, 96)], [0.5, edge, easeOut], [PUSHED + 0.02, edge], [PUSHED + 0.14, m.body(56, 56)], [PUSHED + 0.36, m.body(48, 34)], [PUSHED + 0.66, m.body(24, 20)], [2.45, m.body(24, 19)], [2.72, m.body(46, 76)], [3.05, m.hang("near")]]), { hz: t > PUSHED ? 9 : 24, layer: 1 });
    m.hand("far", m.path([[0.06, m.hang("far")], [0.24, m.body(-34, 88)], [0.38, m.body(-24, 40)], [0.56, spar, easeOut], [PUSHED, spar], [PUSHED + 0.18, m.body(10, 12)], [PUSHED + 0.36, m.body(-30, 16)], [PUSHED + 0.6, m.body(-46, 62)], [PUSHED + 0.9, m.body(-27, 92)], [2.5, m.body(-27, 90)], [3.0, m.hang("far")]]), { hz: t > PUSHED ? 9 : 24, layer: t < PUSHED ? 2 : 0, elbow: t > PUSHED ? track(t, [[PUSHED, 1.5], [PUSHED + 0.34, 1.5], [PUSHED + 0.62, 0.7], [PUSHED + 0.9, 0.3]]) : undefined });
    if (t > 0.14 && t < PUSHED) m.tell({ blade: blade, grip: t > 0.56 ? 1 : 0 });
    m.step("far", { x: track(t, [[0.9, 0], [1.04, -11], [PUSHED + 0.3, -11], [PUSHED + 0.6, -4], [2.6, -4], [2.84, 0]]), y: 5 * m.hold(0.92, 1.0, 0.07, 0.08) + 4 * m.hold(PUSHED + 0.34, PUSHED + 0.5, 0.1, 0.1) });
    m.step("near", { x: track(t, [[1.14, 0], [PUSHED - 0.06, 25], [PUSHED + 0.42, 25], [PUSHED + 0.68, 0]]), y: 6 * m.hold(1.14, PUSHED - 0.1, 0.08, 0.08) + 5 * m.hold(PUSHED + 0.44, PUSHED + 0.58, 0.1, 0.1) });
    const hub = { x: m.toy.x, y: m.toy.ground - WINDMILL_HUB };
    m.look(t < PUSHED + 0.1 ? { x: m.toy.x + 20, y: m.toy.ground - 92 } : hub, m.hold(0, 2.6, 0.2, 0.3));
    if (m.passed(0.5)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(0.66)) m.sound("clack", { loudness: 0.25 });
    if (m.passed(1.2)) m.sound("whisk", { loudness: 0.6 });
    if (m.passed(PUSHED)) m.haptic("medium");
    if (m.passed(1.3)) m.emit("dust", m.floor(-12, 4), { vx: -30, size: 0.6 });
    m.face(t > 0.58 && t < 1.12 ? "focus" : t > 1.1 && t < PUSHED + 0.14 ? "wince" : t > PUSHED + 0.3 && t < 2.8 ? "happy" : undefined);
    const up = m.hold(PUSHED, 2.3, 0.4, 0.45);
    m.lens(0.08 * up, { x: m.toy.x + 20, y: m.toy.ground - 150 }, 0.7 * up);
  },
};

const LET_GO = 1.34;
/** 종이 울리는 간격(초). 놀 것의 그림이 음표를 내는 때와 같다 */
const RING = 0.45;

/**
 * 사랑의 종 치기. 줄 끝의 하트를 잡아 가볍게 한 번 당겨 보고, 무릎을 굽히며 뒤로 체중을 실어 당겼다가 놓는다.
 * 놓은 손은 줄을 따라 위로 올라가고, 세 번 울리는 동안 점점 작게 몸이 따라 흔들린다
 */
export const bell: IRoutine = {
  seconds: 3.2,
  hit: LET_GO,
  umbrella: "aside",
  onlook: [{ do: "startle", from: LET_GO + 0.1, to: LET_GO + 1.1, at: [0, 130] }, { do: "clap", from: LET_GO + 1.1, at: [0, 130] }],
  busy: LET_GO + 0.5,
  stand: { out: 44, front: 14 },
  play(m) {
    const { t, side } = m;
    const k = 1 / m.scale;
    const pull = track(t, [[0.54, 0], [0.7, 0.22], [0.84, 0.05], [0.94, 0.05], [1.24, 1, easeOut], [LET_GO, 0.94], [LET_GO + 0.14, 0, easeOut]]);
    const grab = m.hold(0.06, LET_GO, 0.36, 0.16);
    const listen = m.hold(LET_GO + 0.36, 2.75, 0.3, 0.3);
    const ringing = Math.exp(-Math.max(0, t - LET_GO) * 1.1) * (t > LET_GO ? 1 : 0);
    const sway = Math.sin(((t - LET_GO) / (RING * 2)) * Math.PI * 2) * ringing;
    m.pose(
      sumOf(
        [{ turn: 0.8 }, m.hold(0, 2.75, 0.24, 0.3) - 0.25 * listen],
        [{ bend: 4, shift: 3, bow: 2 }, grab],
        [{ crouch: 17, bow: 5, bend: -9, lean: -0.08, shift: -10, twist: -0.16, tilt: 0.05 }, pull],
        [{ rise: 4, bend: 4, shift: 4, headY: -2, tilt: -0.06 }, m.hold(LET_GO + 0.06, LET_GO + 0.24, 0.1, 0.24)],
        [{ shift: 3.5 * sway, tilt: 0.05 * sway, lean: 0.018 * sway }, listen],
      ),
      t > 0.9 && t < 1.6 ? 8 : 5,
    );
    // 줄에 매달린 하트는 당긴 만큼 내려오고 내 쪽으로 온다.
    const rest = m.spot(m.toy.x, m.toy.ground - 150 + BELL_CORD.heart);
    const heart = { x: rest.x - side * 9 * k * pull, y: rest.y + 12 * k * pull };
    const upper = { x: heart.x + side * 2 * k * pull, y: heart.y - 12 * k };
    const gone = m.body(34, 30);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.2, m.body(42, 104)], [0.42, upper, easeOut], [LET_GO, upper], [LET_GO + 0.18, gone, easeOut], [LET_GO + 0.5, m.body(25, 40)], [2.7, m.body(25, 40 + 1.5 * sway)], [3.1, m.hang("near")]]), { hz: t < LET_GO ? 20 : 11, layer: 1 });
    m.hand("far", m.path([[0.1, m.hang("far")], [0.52, heart, easeOut], [LET_GO, heart], [LET_GO + 0.2, m.body(18, 46), easeOut], [LET_GO + 0.64, m.body(-4, 84)], [2.7, m.body(-4, 84 + 1.5 * sway)], [3.1, m.hang("far")]]), { hz: t < LET_GO ? 20 : 11, layer: t < LET_GO + 0.3 ? 2 : 0 });
    if (t > 0.42 && t < LET_GO) m.tell({ ...(t > 0.52 ? { heart: m.held("far", { x: 0, y: 0 }) } : {}), bell: side * 0.16 * pull });
    m.step("far", { x: track(t, [[0.92, 0], [1.06, -9], [LET_GO + 0.1, -9], [LET_GO + 0.34, 0]]), y: 4 * m.hold(0.94, 1.02, 0.06, 0.08) + 3 * m.hold(LET_GO + 0.14, LET_GO + 0.26, 0.08, 0.08) });
    if (m.passed(0.42)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(LET_GO)) m.haptic("medium");
    for (const each of [1, 2]) if (m.passed(LET_GO + each * RING)) m.sound("bell", { loudness: 0.6 - each * 0.18 });
    m.look({ x: m.toy.x, y: m.toy.ground - (t < 0.9 ? 66 : 128) }, m.hold(0, 2.7, 0.2, 0.3) * (1 - 0.3 * listen));
    if (listen > 0.6 && t > 2.05) m.shut();
    m.face(pull > 0.4 ? "focus" : t > LET_GO + 0.1 && t < 2.9 ? "happy" : undefined);
    if (m.passed(2.1)) m.emit("heart", m.body(6, 12), { vy: -40, size: 0.8 });
    m.lens(0.22 * m.hold(0.1, 2.5, 0.5, 0.5), { x: m.toy.x - side * 14, y: m.toy.ground - 92 });
  },
};

/** 기둥을 미는 때마다의 시각. 세 번째에 꽃잎이 쏟아진다 */
const SHAKES = [0.72, 1.06, 1.4] as const;
const FALLS = SHAKES[2];
/** 손을 짚는 높이에서 기둥의 가운데와 반지름. 장소 좌표다 */
const TRUNK = { x: 0, wide: 13 } as const;

/**
 * 나무 흔들기. 두 손을 높이를 달리해 기둥에 대고 밀었다 당기기를 세 번 하면서 점점 세게 흔든다. 흔들리는 나무를 따라 몸도 앞뒤로 간다.
 * 꽃잎이 쏟아지면 한 걸음 물러나 올려다보면서 손바닥으로 받는다
 */
export const tree: IRoutine = {
  seconds: 3.85,
  hit: FALLS,
  umbrella: "aside",
  onlook: [{ do: "gaze", from: SHAKES[0], at: [0, 200] }],
  busy: FALLS + 0.6,
  stand: { out: 74, front: 6 },
  play(m) {
    const { t, side } = m;
    const brace = m.hold(0.06, FALLS + 0.26, 0.4, 0.24);
    // 당긴 데가 -1, 민 데가 1이다.
    const rock = track(t, [[0.46, 0], [0.56, -0.35], [SHAKES[0], 0.5], [0.88, -0.7], [SHAKES[1], 0.8], [1.23, -1], [FALLS, 1.15], [FALLS + 0.16, -0.2], [FALLS + 0.28, 0]]);
    const back = m.hold(FALLS + 0.4, 3.4, 0.34, 0.3);
    const catching = m.hold(FALLS + 0.62, 3.3, 0.3, 0.3);
    const lean = side * 0.055 * rock;
    m.pose(
      sumOf(
        [{ turn: 0.85 }, m.hold(0, 3.4, 0.24, 0.3) - 0.45 * back],
        [{ bow: 7, crouch: 11, bend: 5, shift: 4, lean: 0.03, headY: 2 }, brace],
        [{ bend: 6, shift: 8, lean: 0.045, crouch: -3, twist: 0.06 }, rock * brace],
        [{ bend: -4, shift: -5, tilt: -0.06, headY: -2 }, back],
        [{ tilt: 0.05 * Math.sin((t - 2) * 3.4), shift: 2 * Math.sin((t - 2) * 3.4) }, catching],
      ),
      t > 0.5 && t < FALLS + 0.2 ? 10 : 5,
    );
    const on = (up: number) => m.spot(m.toy.x + TRUNK.x - side * TRUNK.wide + lean * up, m.toy.ground - up);
    const [high, low] = [66 * m.scale * 2, 46 * m.scale * 2];
    const cup = 2 * Math.sin((t - 2) * 3.4);
    m.hand("near", m.path([[0, m.hang("near")], [0.06, m.hang("near")], [0.2, m.body(42, 108)], [0.44, on(high), easeOut], [FALLS + 0.2, on(high)], [FALLS + 0.7, m.body(40, 82 + cup)], [3.35, m.body(40, 80 - cup)], [3.75, m.hang("near")]]), { hz: t < FALLS + 0.2 ? 20 : 8, layer: t < FALLS + 0.3 ? 0 : 1 });
    m.hand("far", m.path([[0.06, m.hang("far")], [0.5, on(low), easeOut], [FALLS + 0.22, on(low)], [FALLS + 0.78, m.body(28, 90 - cup)], [3.35, m.body(28, 92 + cup)], [3.75, m.hang("far")]]), { hz: t < FALLS + 0.2 ? 20 : 8, layer: 1 });
    if (t > 0.44 && t < FALLS + 0.2) m.tell({ lean });
    m.step("far", { x: track(t, [[0.16, 0], [0.34, -9], [FALLS + 0.34, -9], [FALLS + 0.56, -4], [3.45, -4], [3.65, 0]]), y: 4 * m.hold(0.18, 0.28, 0.06, 0.08) + 4 * m.hold(FALLS + 0.36, FALLS + 0.48, 0.08, 0.08) + 2 * m.hold(3.47, 3.55, 0.06, 0.06) });
    if (m.passed(0.46)) m.sound("tap", { loudness: 0.5 });
    for (const at of SHAKES.slice(0, 2)) {
      if (!m.passed(at)) continue;
      m.sound("rustle", { loudness: 0.5 });
      m.emit("leaf", m.spot(m.toy.x - side * 40, m.toy.ground - 190), { vx: -20, size: 0.6 });
    }
    if (m.passed(FALLS)) m.haptic("medium");
    const crown = { x: m.toy.x - side * 30, y: m.toy.ground - 240 };
    if (t < FALLS) m.look(t < 0.5 ? { x: m.toy.x, y: m.toy.ground - 80 } : crown, m.span(0, 0.2) * 0.8);
    else m.look(catching > 0.5 && t > 2.4 ? { x: m.stood.x + side * 34 * m.scale, y: m.stood.ground - 130 * m.scale } : crown, m.hold(FALLS, 3.4, 0.1, 0.3));
    m.face(t > 0.5 && t < FALLS + 0.06 ? "focus" : t > FALLS + 0.06 && t < FALLS + 0.44 ? "surprised" : t > FALLS && t < 3.6 ? "happy" : undefined);
    const up = m.hold(FALLS, 3.0, 0.4, 0.4);
    m.lens(0.12 * up, { x: m.toy.x - side * 40, y: m.toy.ground - 120 }, 0.6 * up);
  },
};
