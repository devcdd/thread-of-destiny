import { cheerArm, JOINED, type IMoves, type IRoutine } from "@/features/pet/routine";
import type { IPoint } from "@/features/pet/ink";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { MALLET, MALLET_X, STRIKER_PAD } from "@/features/pet/meet/venueArtTown";
import { KITE_SKY } from "@/features/pet/meet/venuePropsShore";
import { REEL_AT } from "@/features/pet/meet/venueArtShore";
import { GUITAR } from "@/features/pet/meet/venueArtHill";
import { sumOf } from "./pick";
import { GUITAR_GRIP, GUITAR_HELD, LINE_KNOT, MALLET_GRIP, MALLET_HELD, REEL_HELD } from "./toolThings";

/** 도구를 들고 쓰는 놀 것의 안무. 도구는 놓여 있던 자리에서 집어 들고, 쓰고 나면 그 자리에 돌려놓는다 */

/** 쥔 손에 바로 붙어 다니는 빠르기. 도구와 두 손이 따로 놀지 않는다 */
const GRIP_HZ = 22;
/** 내려치는 동안 팔꿈치가 따라붙는 빠르기. 두 손이 자루를 놓치지 않는 데 든다 */
const SWING_HZ = 60;

/** 손에서 angle(곧게 내린 데에서 놀 것 쪽으로 든 각)로 long(그림판 단위)만큼 떨어진 점 */
const along = (m: IMoves, from: IPoint, angle: number, long: number): IPoint => ({ x: from.x + m.side * long * Math.sin(angle), y: from.y + long * Math.cos(angle) });

const LIFT = 0.44;
const RAISED = 0.98;
const WOUND = 1.46;
const SWING = 1.54;
const STRIKE = 1.74;
/** 추가 다 올라가 종이 울리는 때 */
const JUDGED = STRIKE + 0.4;
const SET_DOWN = 2.62;
const LET_GO = 3.1;

/**
 * 힘자랑 하기. 세워 둔 망치의 자루를 두 손으로 잡아 앞으로 들어 올리고, 기둥 꼭대기를 한 번 본 뒤 등 뒤로 크게 넘겼다가 판을 내려친다.
 * 내려칠 때 앞손이 자루 끝으로 미끄러지고, 튕긴 망치를 몸이 받은 채로 추가 올라가는 것을 좇는다
 */
export const striker: IRoutine = {
  seconds: 3.5,
  hit: STRIKE,
  umbrella: "aside",
  by: value => ({ onlook: [{ do: "startle", from: STRIKE, to: JUDGED + 0.1, at: [0, 180] }, { do: value >= 86 ? "clap" : value < 68 ? "laugh" : "watch", from: JUDGED + 0.1 }] }),
  busy: LET_GO,
  stand: { out: 112, front: 6, from: 1, at: () => STRIKER_PAD.x },
  target: (_, toy) => ({ x: toy.x + STRIKER_PAD.x, ground: toy.ground }),
  play(m) {
    const { t } = m;
    const k = 1 / m.scale;
    const isStrong = m.value >= 86;
    const isWeak = m.value < 68;
    const down = m.hold(0.02, LIFT + 0.08, 0.34, 0.42);
    const ready = m.hold(RAISED - 0.16, RAISED + 0.08, 0.2, 0.2);
    const back = track(t, [[RAISED + 0.04, 0], [WOUND, 1, easeOut], [SWING, 1.06], [STRIKE - 0.03, 0, easeIn]]);
    const through = track(t, [[SWING + 0.05, 0], [STRIKE, 1], [STRIKE + 0.12, 0.8], [JUDGED - 0.05, 0.72], [SET_DOWN - 0.1, 0]]);
    const settle = m.hold(SET_DOWN - 0.16, LET_GO - 0.02, 0.24, 0.3);
    const joy = isStrong ? m.hold(JUDGED + 0.04, SET_DOWN + 0.36, 0.16, 0.3) : 0;
    const sigh = isWeak ? m.hold(JUDGED + 0.1, SET_DOWN + 0.36, 0.3, 0.3) : 0;
    const hop = joy * Math.abs(Math.sin((t - JUDGED) * 8));

    m.pose(
      sumOf(
        [{ turn: 0.85 }, Math.max(m.hold(0, LET_GO + 0.1, 0.24, 0.3) - 0.35 * joy, 0)],
        [{ crouch: 16, bow: 18, bend: 5, shift: 3, headX: 2 }, down],
        [{ headY: -2, tilt: -0.05, pitch: -0.3, rise: 1 }, ready],
        // 뒷발에 무게를 싣고 가슴을 연다.
        [{ twist: -0.32, bend: -11, lean: -0.06, shift: -8, crouch: 7, tilt: -0.06, headX: -1 }, back],
        [{ twist: 0.26, bow: 24, crouch: 30, bend: 9, lean: 0.06, shift: 9, headX: 3, tilt: 0.04 }, through],
        [{ crouch: 7, bow: 8, bend: 3 }, settle],
        [{ rise: 4 * hop, stretch: 0.02 * hop, headY: -1, tilt: -0.04 }, joy],
        [{ bow: 7, tilt: 0.07, headY: 2, shift: -3 }, sigh],
      ),
      t > WOUND && t < STRIKE + 0.1 ? 12 : t > STRIKE && t < JUDGED ? 7 : 5,
    );

    // 자루가 곧게 내려온 데(0)에서 앞으로 들려 머리 위(π)를 지나 등 뒤까지 넘어갔다가, 같은 길로 돌아와 판을 친다.
    const swing = track(t, [
      [LIFT + 0.02, 0],
      [RAISED, 2.5],
      [RAISED + 0.1, 2.5],
      [WOUND, 4.15, easeOut],
      [SWING, 4.25],
      [STRIKE, 1.42, v => v ** 1.5],
      [STRIKE + 0.1, 1.72, easeOut],
      [STRIKE + 0.24, 1.46],
      [STRIKE + 0.32, 1.52],
      [STRIKE + 0.42, 1.46],
      [JUDGED + 0.12, 1.4],
      [SET_DOWN, 0],
    ]);
    const head = { x: m.target.x, y: m.target.ground + STRIKER_PAD.y - 15 };
    const standing = m.spot(m.toy.x + MALLET_X, m.toy.ground - MALLET.head - MALLET_GRIP.end);
    /** 뒷손이 판에서 자루만큼 떨어진 자리 */
    const hitting = m.spot(head.x - m.side * MALLET_GRIP.end * Math.sin(1.42), head.y - MALLET_GRIP.end * Math.cos(1.42));
    const end = m.path([
      [0, m.hang("far")],
      [0.12, m.hang("far")],
      [LIFT, standing, easeOut],
      [LIFT + 0.05, standing],
      [RAISED, m.body(8, 112)],
      [RAISED + 0.1, m.body(8, 110)],
      [WOUND - 0.16, m.body(24, 52)],
      [WOUND, m.body(18, 28), easeOut],
      [SWING, m.body(17, 26)],
      [SWING + 0.08, m.body(44, 60), v => v],
      [STRIKE, hitting, v => v],
      [JUDGED + 0.1, hitting],
      [SET_DOWN, standing],
      [LET_GO, standing],
      [LET_GO + 0.3, m.hang("far")],
    ]);
    const isHeld = t >= LIFT && t < LET_GO;
    const swift = t > SWING - 0.1 && t < JUDGED ? { elbowHz: SWING_HZ } : {};
    const overhead = t > WOUND - 0.2 && t < SWING + 0.07;
    m.hand("far", end, { hz: t > LIFT - 0.1 && t < LET_GO ? GRIP_HZ : 8, ...swift, layer: overhead ? -1 : 0, elbow: t > RAISED + 0.1 && t < SWING ? 1.2 : t > SWING + 0.05 && t < SET_DOWN ? 0.3 : undefined });
    // 앞손은 머리 가까이 잡고 들었다가, 내려치는 동안 자루 끝으로 미끄러진다.
    const slide = track(t, [[LIFT, MALLET_GRIP.near], [WOUND - 0.2, MALLET_GRIP.near], [WOUND, MALLET_GRIP.far], [STRIKE - 0.02, MALLET_GRIP.far], [SET_DOWN, MALLET_GRIP.far]]);
    const near = along(m, end, swing, (MALLET_GRIP.end - slide) * k);
    const free = isStrong ? m.body(33, 8 - 5 * hop) : isWeak ? m.body(17, 28 + 2 * Math.sin(t * 11)) : m.body(12, 96);
    m.hand(
      "near",
      t < JUDGED + 0.1
        ? m.path([[0, m.hang("near")], [0.1, m.hang("near")], [LIFT, along(m, standing, 0, (MALLET_GRIP.end - slide) * k), easeOut], [LIFT + 0.02, near]])
        : m.path([[JUDGED + 0.1, near], [JUDGED + 0.26, m.body(32, 74)], [JUDGED + 0.44, free], [LET_GO - 0.2, free], [LET_GO + 0.02, m.body(46, 72)], [LET_GO + 0.34, m.hang("near")]]),
      { hz: t > LIFT - 0.1 && t < JUDGED + 0.1 ? GRIP_HZ : 8, ...swift, layer: overhead ? -1 : t > JUDGED + 0.2 && isWeak ? 1 : 0 },
    );
    if (isHeld) {
      m.carry("far", MALLET_HELD, { follow: 0, angle: -swing, scale: k, grip: "wrap" });
      m.tell({ mallet: 1 });
    }

    m.step("near", { x: track(t, [[RAISED, 0], [WOUND - 0.06, -5], [SWING + 0.05, -5], [STRIKE - 0.02, 9], [SET_DOWN, 9], [SET_DOWN + 0.3, 0]]), y: 9 * m.hold(WOUND - 0.3, SWING + 0.04, 0.2, 0.08) + 3 * m.hold(SET_DOWN + 0.04, SET_DOWN + 0.16, 0.1, 0.12) });
    m.step("far", { y: 4 * m.hold(SWING + 0.06, JUDGED, 0.1, 0.3) });

    const top = { x: m.toy.x, y: m.toy.ground - 250 };
    if (t < RAISED - 0.2) m.look({ x: m.toy.x + MALLET_X, y: m.toy.ground - 20 }, m.span(0, 0.2));
    else if (t < RAISED + 0.16) m.look(top);
    else if (t < STRIKE + 0.08) m.look(head);
    else if (t < SET_DOWN - 0.1) m.look({ x: m.toy.x, y: m.toy.ground - 48 - m.value * 1.9 * m.span(STRIKE + 0.05, JUDGED, easeOut) }, 1 - 0.6 * sigh);
    if (m.passed(LIFT)) m.sound("tap", { loudness: 0.7 });
    if (m.passed(SWING)) m.sound("whisk");
    if (m.passed(STRIKE)) m.haptic("heavy");
    if (m.passed(JUDGED) && isStrong) {
      m.sound("bell");
      m.haptic("medium");
    }
    if (m.passed(JUDGED + 0.3) && isWeak) m.emit("sweat", m.body(26, 18), { vx: 20, vy: -20, size: 0.7 });
    if (m.passed(SET_DOWN)) m.sound("tap", { loudness: 0.6 });
    m.face(t > RAISED - 0.1 && t < STRIKE - 0.04 ? "focus" : t < STRIKE + 0.12 && t > STRIKE - 0.05 ? "wince" : joy > 0.3 || (!isWeak && t > JUDGED + 0.1 && t < LET_GO) ? "happy" : undefined);
    m.lens(0.1 * m.hold(0.2, 2.9, 0.6, 0.5), { x: m.toy.x + 40, y: m.toy.ground - 120 }, 0.7 * m.hold(0.2, 2.9, 0.6, 0.5));
  },
};

const REEL_GRAB = 0.46;
const REEL_UP = 0.95;
const YANK = 1.32;
const KITE_LOOP = { from: 2.3, to: 5.3, rounds: 4 };
const WIND_END = KITE_LOOP.to + 1.7;
const REEL_DOWN = WIND_END + 0.42;

/** 한 바퀴에서 줄을 당기기 시작하는 때(0에서 1) */
const TUGS = [0, 0.56, 0.72] as const;
/** 떠 있는 연의 줄을 당긴 정도. 한 바퀴에 길게 한 번, 짧게 두 번 당긴다 */
const tugAt = (beat: number) => track((beat % 2) / 2, [[TUGS[0], 0], [0.16, 1, easeOut], [0.24, 0.9], [0.48, 0], [TUGS[1], 0], [0.64, 0.62, easeOut], [TUGS[2], 0.2], [0.8, 0.7, easeOut], [0.97, 0], [1, 0]]);
const kiteBeat = (t: number) => ((t - KITE_LOOP.from) / (KITE_LOOP.to - KITE_LOOP.from)) * 2;

const BESIDE = { from: 0.95, to: 3.95, rounds: 99 };

/** 같이 연 날리기. 곁에 바짝 붙어 한 손으로 얼레를 같이 잡고, 상대가 줄을 당길 때마다 같이 버틴다. 남은 손은 흔든다 */
const kiteTogether: Pick<IRoutine, "seconds" | "hit" | "busy" | "loop" | "onlook" | "play"> = {
  seconds: BESIDE.to + 1,
  hit: 0.6,
  loop: BESIDE,
  play(m) {
    const { t } = m;
    const on = m.hold(0.05, BESIDE.to + 0.3, 0.5, 0.5);
    const beat = kiteBeat(m.lead);
    const tug = beat > 0 && beat < 2 ? tugAt(beat) * on : 0;
    const sway = Math.sin(beat * Math.PI) * on;
    m.pose(sumOf([{ turn: 0.6, headY: -1.5, rise: 1, bend: 3 }, on], [{ bend: -9, lean: -0.035, shift: -5, crouch: 6, twist: -0.1 }, tug], [{ shift: 1.5, tilt: 0.03 }, sway]));
    const reel = m.touch("reel");
    m.hand("near", m.path([[0, m.hang("near")], [0.1, m.hang("near")], [0.5, reel, easeOut], [BESIDE.to + 0.1, reel], [BESIDE.to + 0.6, m.hang("near")]]), { hz: 14, layer: 1 });
    const turnOf = (t - BESIDE.from) / (BESIDE.to - BESIDE.from);
    // 남은 팔은 연이 솟을 때 번쩍 들어 흔든다.
    const cheer = t < BESIDE.to ? track(turnOf, [[0.08, 0], [0.26, 1], [0.66, 1], [0.86, 0]]) : 0;
    m.arm("far", cheerArm(cheer, Math.sin(t * 9) * cheer), { hz: 4 });
    m.look({ x: m.toy.x + 6 + KITE_SKY.x, y: m.toy.ground - 30 - KITE_SKY.up }, on);
    m.face(tug > 0.85 ? "surprised" : "happy");
    if (t >= BESIDE.from && t < BESIDE.to && m.passed(BESIDE.from + 1.9)) m.emit("heart", m.body(-20, 20), { vx: -10, vy: -40, size: 0.8 });
    m.lens(0, { x: m.stood.x + KITE_SKY.x * 0.45, y: m.stood.ground - 100 * m.scale - 110 }, on);
  },
};

/**
 * 연 날리기. 얼레와 줄을 집어 들고 뒤로 물러서며 줄을 채서 연을 띄운다. 떠 있는 동안에는 줄을 당겨 솟게 했다가 바람이 받으면 풀어 준다.
 * 그만하면 얼레에 줄을 감아 내리고 제자리에 놓는다
 */
export const kite: IRoutine = {
  seconds: REEL_DOWN + 0.5,
  hit: YANK,
  umbrella: "aside",
  onlook: [{ do: "gaze", from: YANK + 0.15, to: WIND_END, at: [6 + KITE_SKY.x, KITE_SKY.up] }],
  busy: Infinity,
  stand: { out: 36, from: -1, at: () => REEL_AT.x },
  loop: KITE_LOOP,
  join: { verb: "같이 연 날리기", value: JOINED, back: () => 52 },
  by: value => (value === JOINED ? kiteTogether : {}),
  play(m) {
    const { t } = m;
    const k = 1 / m.scale;
    const beat = kiteBeat(t);
    const isFlying = t >= KITE_LOOP.from && t < KITE_LOOP.to;
    const tug = isFlying ? tugAt(beat) : 0;
    const sway = isFlying ? Math.sin(beat * Math.PI) : 0;
    const down = Math.max(m.hold(0.02, REEL_GRAB + 0.06, 0.34, 0.36), m.hold(REEL_DOWN - 0.36, REEL_DOWN + 0.05, 0.34, 0.34));
    const coil = m.hold(REEL_UP + 0.02, YANK - 0.14, 0.2, 0.1);
    const yank = track(t, [[YANK - 0.14, 0], [YANK + 0.06, 1, easeOut], [YANK + 0.3, 0.75], [KITE_LOOP.from, 0]]);
    const winding = m.hold(KITE_LOOP.to + 0.16, WIND_END - 0.06, 0.2, 0.2);
    const aloft = m.hold(REEL_UP, WIND_END, 0.3, 0.3);

    m.pose(
      sumOf(
        [{ turn: 0.72 }, m.hold(0, REEL_DOWN + 0.1, 0.24, 0.3)],
        [{ crouch: 38, bow: 22, knees: 0.3, bend: 6, shift: 4, tilt: 0.05, headX: 2 }, down],
        [{ bend: 7, bow: 5, crouch: 8, shift: 6 }, coil],
        [{ bend: -10, lean: -0.07, shift: -9, crouch: 9, twist: -0.24, tilt: -0.04 }, yank],
        [{ bend: -6, lean: -0.035, shift: -5, crouch: 5, twist: -0.16 }, tug],
        [{ shift: 1.5 * sway, tilt: 0.02 * sway, headY: -1.5, rise: 1 }, aloft],
        [{ bow: 3, bend: 2 }, winding],
      ),
      t > YANK - 0.16 && t < YANK + 0.1 ? 9 : 5,
    );

    const resting = m.spot(m.toy.x + REEL_AT.x, m.toy.ground + REEL_AT.y);
    const chest = m.body(2, 104 - 3 * tug);
    m.hand("far", m.path([[0, m.hang("far")], [0.1, m.hang("far")], [REEL_GRAB, resting, easeOut], [REEL_GRAB + 0.06, resting], [REEL_UP, chest], [WIND_END, chest], [REEL_DOWN, resting], [REEL_DOWN + 0.04, resting], [REEL_DOWN + 0.4, m.hang("far")]]), { hz: 12 });

    // 줄을 잡은 손은 당길 때 가슴까지 오고, 풀 때 앞으로 길게 나간다.
    const reached = m.body(42, 58);
    const pulled = m.body(18, 86);
    const line = { x: reached.x + (pulled.x - reached.x) * tug, y: reached.y + (pulled.y - reached.y) * tug + 2 * sway };
    const turn = (t - KITE_LOOP.to) * 15;
    const crank = { x: chest.x + m.side * (17 + 6 * Math.cos(turn)), y: chest.y - 3 + 7 * Math.sin(turn) };
    m.hand(
      "near",
      m.path([
        [0, m.hang("near")],
        [REEL_GRAB, m.body(25, 126)],
        [REEL_UP, m.body(20, 92)],
        [YANK - 0.12, m.body(45, 72)],
        [YANK + 0.06, m.body(8, 76), easeOut],
        [YANK + 0.2, m.body(9, 78)],
        [KITE_LOOP.from, line],
        [KITE_LOOP.to, line],
        [KITE_LOOP.to + 0.24, crank],
        [WIND_END - 0.04, crank],
        [WIND_END + 0.2, m.body(22, 118)],
        [REEL_DOWN, m.body(25, 128)],
        [REEL_DOWN + 0.4, m.hang("near")],
      ]),
      { hz: 12, layer: t > REEL_UP && t < WIND_END ? 1 : 0 },
    );
    if (t >= REEL_GRAB && t < REEL_DOWN) {
      m.carry("far", REEL_HELD, { follow: 0, scale: k, grip: "wrap", angle: 0.3 * m.hold(REEL_GRAB, REEL_DOWN - 0.3, 0.4, 0.3) + 0.16 * Math.sin(turn) * winding });
      if (t > REEL_UP - 0.25) m.carry("near", LINE_KNOT, { grip: "pinch" });
      m.tell({
        rise: t < YANK ? 0 : track(t, [[YANK, 0.3], [YANK + 0.5, 1], [KITE_LOOP.to + 0.1, 1], [WIND_END - 0.25, 0]]),
        pull: tug + yank * 0.8,
        hand: t > REEL_UP - 0.25 ? m.held("near", { x: 0, y: 0 }) : m.held("far", { x: 0, y: 0 }),
        reel: m.held("far", { x: 0, y: 0 }),
      });
    }
    m.step("far", { x: track(t, [[YANK - 0.14, 0], [YANK + 0.06, -9], [KITE_LOOP.to, -9], [KITE_LOOP.to + 0.3, 0]]), y: 5 * m.hold(YANK - 0.12, YANK - 0.02, 0.08, 0.08) + 3 * m.hold(KITE_LOOP.to + 0.04, KITE_LOOP.to + 0.2, 0.1, 0.1) });

    if (m.passed(REEL_GRAB) || m.passed(REEL_DOWN)) m.sound("tap", { loudness: 0.6 });
    if (m.passed(YANK - 0.1)) m.sound("whisk");
    for (const [i, at] of TUGS.entries()) if (isFlying && m.passed(KITE_LOOP.from + at * (KITE_LOOP.to - KITE_LOOP.from))) m.sound("whisk", { loudness: i ? 0.16 : 0.3, step: i });
    if (winding > 0.5 && m.every(0.21)) m.sound("tap", { loudness: 0.25 });
    if (m.passed(YANK + 0.9)) m.emit("note", m.body(-24, 14), { vx: -12, vy: -40, size: 0.8 });
    const sky = { x: m.toy.x + 6 + KITE_SKY.x, y: m.toy.ground - KITE_SKY.up };
    const risen = track(t, [[YANK, 0], [YANK + 0.9, 1], [KITE_LOOP.to + 0.2, 1], [WIND_END, 0]]);
    if (down > 0.3) m.look({ x: m.toy.x + REEL_AT.x, y: m.toy.ground }, down);
    else m.look({ x: m.toy.x + 6 + KITE_SKY.x * risen, y: m.toy.ground - 30 - KITE_SKY.up * risen }, aloft);
    m.face(t > REEL_UP && t < YANK + 0.06 ? "focus" : (t > YANK + 0.5 && t < KITE_LOOP.to) || t > WIND_END ? "happy" : undefined);
    const watch = m.hold(YANK, WIND_END - 0.5, 0.9, 0.9);
    m.lens(0.25 * m.hold(0.1, YANK - 0.1, 0.5, 0.6), { x: m.stood.x + (sky.x - m.stood.x) * 0.45 * watch, y: m.stood.ground - 100 * m.scale - 110 * watch }, watch);
  },
};

const TAKEN = 0.5;
const SETTLED = 1.16;
const FIRST = 1.4;
/** 한 박의 길이(초) */
const BEAT = 0.56;
const GUITAR_LOOP = { from: FIRST + BEAT * 2, to: FIRST + BEAT * 10, rounds: 3 };
const LAST_STRUM = GUITAR_LOOP.to + 0.1;
const PUT_BACK = LAST_STRUM + 1.3;
/** 내려치는 박. 한 바퀴 8박에 두 마디고, 올려치는 것은 반 박 뒤에 온다 */
const DOWNS = [0, 1, 2, 3, 4, 5, 6, 7];
const UPS = [1.5, 2.5, 5.5, 6.5];
/** 목을 잡은 손이 코드마다 머리 쪽으로 옮겨 가는 거리(그림판 단위) */
const CHORDS = [0, 7, -6, 3];

const CHORUS = { from: 0.9, to: 0.9 + BEAT * 8, rounds: 99 };
const BRAVO = CHORUS.to + 0.2;
/** 연주가 끝나고 크게 치는 손뼉의 간격(초) */
const BRAVO_GAP = 0.25;

/** 기타에 맞춰 노래하기. 상대의 박자에 맞춰 두 박마다 손뼉을 치고 몸을 흔들며 노래하다가, 연주가 끝나면 크게 손뼉을 친다 */
const sing: Pick<IRoutine, "seconds" | "hit" | "busy" | "loop" | "onlook" | "play"> = {
  seconds: BRAVO + 2.2,
  hit: 0.6,
  loop: CHORUS,
  play(m) {
    const { t } = m;
    const on = m.hold(0.05, BRAVO + 1.5, 0.5, 0.5);
    const isSinging = t < CHORUS.to;
    const beat = (m.lead - FIRST) / BEAT;
    const bob = isSinging ? Math.sin(beat * Math.PI * 2) : 0;
    const sway = isSinging ? Math.sin((beat * Math.PI) / 2) : 0;
    // 두 박에 한 번, 뒷박에서 손이 마주친다.
    const meet = isSinging ? Math.max(0, Math.cos((beat - 1) * Math.PI)) ** 2 : Math.abs(Math.cos(((t - BRAVO) / BRAVO_GAP) * Math.PI));
    const voice = isSinging ? Math.max(0, Math.sin(beat * Math.PI)) * on : 0;
    m.pose(
      sumOf(
        [{ turn: 0.3, tilt: 0.05, headX: 1 }, on],
        // 마주 보고 흔들리게 화면의 같은 쪽으로 기운다.
        [{ shift: m.side * 4 * sway, lean: m.side * 0.022 * sway, tilt: m.side * 0.07 * sway, crouch: 2 + 2 * bob, headY: -1 + 1.2 * bob, mouth: 1 + 0.7 * voice }, on],
        [{ rise: 2.5 * meet, bow: 2 }, m.hold(BRAVO, BRAVO + 1.3, 0.2, 0.3)],
      ),
    );
    const open = 2 + 13 * (1 - meet);
    const [near, far] = [m.body(9 + open, 86), m.body(9 - open, 88)];
    for (const [hand, to] of [["near", near], ["far", far]] as const) m.hand(hand, m.path([[0, m.hang(hand)], [0.1, m.hang(hand)], [0.6, to], [BRAVO + 1.4, to], [BRAVO + 1.95, m.hang(hand)]]), { hz: 12, layer: 1 });
    if (isSinging && t > 0.7 && m.every(BEAT * 3)) m.emit("note", m.body(-24, 22), { vx: -18, vy: -46, size: 0.75 });
    if (isSinging && t > 0.7 && m.leadEvery(BEAT * 2, FIRST + BEAT)) m.sound("clap", { loudness: 0.16 });
    for (let each = 1; each < 6; each += 1) if (m.passed(BRAVO + each * BRAVO_GAP)) m.sound("clap", { loudness: each % 2 ? 0.3 : 0.24 });
    if (m.passed(BRAVO + 0.3)) m.emit("heart", m.body(20, 20), { vx: 20, vy: -44, size: 0.9 });
    m.look({ x: m.target.x, y: m.target.ground - 150 * m.scale }, 0.7 * on);
    if (isSinging && (((beat % 8) + 8) % 8) > 5.2) m.shut();
    m.face("happy");
    m.lens(0.4 * m.hold(0.1, BRAVO + 1, 0.7, 0.6), { x: m.stood.x + m.side * 34 * m.scale, y: m.stood.ground - 112 * m.scale });
  },
};

/**
 * 기타 치기. 받침대에서 목을 잡아 들어 몸에 안고, 왼손으로 코드를 짚으며 오른손으로 줄을 친다. 발끝으로 박자를 타고 마디마다 코드를 옮긴다.
 * 그만하면 마지막 한 번을 길게 울리고 받침대에 돌려놓는다. 어느 쪽에서 와도 목이 화면 오른쪽으로 간다
 */
export const guitar: IRoutine = {
  seconds: PUT_BACK + 0.55,
  hit: FIRST,
  onlook: [{ do: "listen", from: FIRST, to: LAST_STRUM + 0.7 }, { do: "clap", from: LAST_STRUM + 0.7 }],
  busy: Infinity,
  stand: { out: 46, front: 6 },
  loop: GUITAR_LOOP,
  // 늘 화면 오른쪽에 선다. 왼쪽에는 캠핑 의자가 있어서 그 뒤에 가린다. 기타의 목이 오른쪽으로 나가서 그만큼 떨어진다.
  join: { verb: "같이 노래하기", value: JOINED, back: side => side * -116 },
  by: value => (value === JOINED ? sing : {}),
  play(m) {
    const { t, side } = m;
    const k = 1 / m.scale;
    /** 화면 오른쪽이 1인 x를 놀 것 쪽이 양수인 x로 바꾼다 */
    const on = (x: number, y: number) => m.body(side * x, y);
    const [fret, strum] = side > 0 ? (["near", "far"] as const) : (["far", "near"] as const);
    const isIn = t >= FIRST && t < GUITAR_LOOP.to;
    const beat = (t - FIRST) / BEAT;
    const loopBeat = ((beat - 2) % 8 + 8) % 8;
    const held = m.hold(TAKEN, PUT_BACK - 0.42, SETTLED - TAKEN, 0.4);
    const reach = Math.max(m.hold(0.02, TAKEN + 0.04, 0.34, 0.36), m.hold(PUT_BACK - 0.34, PUT_BACK + 0.04, 0.34, 0.34));
    const play = isIn ? 1 : 0;
    const bob = play * Math.sin(beat * Math.PI * 2);
    const sway = play * Math.sin((beat * Math.PI) / 2);
    const ring = m.hold(LAST_STRUM, LAST_STRUM + 0.8, 0.16, 0.4);

    m.pose(
      sumOf(
        [{ turn: 0.8, bow: 12, crouch: 14, bend: 6, shift: 4, headX: 2 }, reach],
        // 몸을 기타의 목 쪽으로 조금 돌려 왼손을 내려다본다.
        [{ turn: side * 0.2, tilt: side * 0.06, bow: 2 }, held],
        [{ shift: side * 4 * sway, lean: side * 0.018 * sway, tilt: side * 0.05 * sway, crouch: 2 + 2 * bob, headY: 1.2 * bob, bow: 0.8 * bob }, 1],
        [{ bow: 4, tilt: side * 0.05, headY: 2, crouch: 4 }, ring],
      ),
    );

    // 받침대에 기대 선 기타의 목에서, 안은 기타의 목까지.
    const neck = m.spot(m.toy.x - 9 * 0.1, m.toy.ground - 2 - GUITAR.hole - GUITAR_GRIP);
    /** 반대쪽에서 집은 기타는 배 앞을 지나 가져온다 */
    const past = fret === "far" ? on(8, 122) : on(40, 100);
    const chord = track(loopBeat, [[0, CHORDS[0]!], [1.72, CHORDS[0]!], [2, CHORDS[1]!], [3.72, CHORDS[1]!], [4, CHORDS[2]!], [5.72, CHORDS[2]!], [6, CHORDS[3]!], [7.72, CHORDS[3]!], [8, CHORDS[0]!]]) * (isIn ? 1 : 0);
    const tilt = 1.12 + 0.05 * sway + 0.03 * bob;
    const hole = on(-9 + 1.5 * sway, 110 + bob);
    const grip = { x: hole.x + Math.sin(tilt) * GUITAR_GRIP * k, y: hole.y - Math.cos(tilt) * GUITAR_GRIP * k };
    const fretted = { x: grip.x + Math.sin(tilt) * chord, y: grip.y - Math.cos(tilt) * chord };
    m.hand(
      fret,
      m.path([[0, m.hang(fret)], [0.1, m.hang(fret)], [TAKEN, neck, easeOut], [TAKEN + 0.06, neck], [TAKEN + 0.24, past], [TAKEN + 0.44, on(38, 110)], [SETTLED, fretted], [LAST_STRUM + 0.8, fretted], [PUT_BACK - 0.42, on(38, 110)], [PUT_BACK - 0.24, past], [PUT_BACK, neck], [PUT_BACK + 0.05, neck], [PUT_BACK + 0.45, m.hang(fret)]]),
      { hz: GRIP_HZ * 0.7, layer: held > 0.3 ? 1 : 0 },
    );
    const isHeld = t >= TAKEN && t < PUT_BACK;
    const angle = track(t, [[TAKEN + 0.04, -0.157], [SETTLED, tilt], [LAST_STRUM + 0.8, tilt], [PUT_BACK, -0.157]]);
    if (isHeld) m.carry(fret, GUITAR_HELD, { follow: 0, angle: side * angle, scale: k, grip: "wrap", ...slideOf(m, fret, angle, chord) });

    // 줄을 치는 손은 울림구멍 위를 비스듬히 지난다. 내려칠 때는 길고 빠르고, 올려칠 때는 짧다.
    const across = strokeOf(isIn ? (beat < 2 ? beat : loopBeat) : t >= LAST_STRUM - 0.2 ? (t - LAST_STRUM) / (BEAT * 1.6) : -9);
    const stroke = { x: hole.x - Math.sin(tilt) * 3 - Math.cos(tilt) * across * 0.4, y: hole.y + across };
    m.hand(
      strum,
      m.path([[0.1, m.hang(strum)], [TAKEN, on(-20, 130)], [TAKEN + 0.3, on(-17, 116)], [SETTLED, stroke], [LAST_STRUM + 0.9, stroke], [PUT_BACK - 0.1, on(-22, 126)], [PUT_BACK + 0.4, m.hang(strum)]]),
      { hz: 14, layer: held > 0.5 ? 2 : 0, elbow: held > 0.5 ? 0.62 : undefined },
    );

    // 발끝으로 박자를 탄다.
    m.step(strum, { y: play * 3.5 * Math.max(0, Math.sin(beat * Math.PI * 2 - 0.6)) });
    if (isHeld) m.tell({ playing: t >= FIRST && t < LAST_STRUM + 0.4 ? 1 : 0 });
    if (m.passed(TAKEN) || m.passed(PUT_BACK)) m.sound("tap", { loudness: 0.6 });
    for (let each = 1; each < 10; each += 1) if (m.passed(FIRST + each * BEAT) && each % 2 === 0) m.sound("strum", { loudness: 0.55, step: [1, 3, 0, 2][((each - 2) / 2) % 4] });
    if (m.passed(LAST_STRUM)) m.sound("strum", { loudness: 0.9 });
    if (isIn && m.every(BEAT * 1.5)) m.emit("note", on(-30 - 6 * sway, 96), { vx: -side * 26, vy: -60, size: 0.75 });
    if (reach > 0.3) m.look({ x: m.toy.x, y: m.toy.ground - 50 }, reach);
    else m.look({ x: m.stood.x + 40 * m.scale, y: m.stood.ground - (loopBeat > 4 ? 190 : 110) * m.scale }, 0.9 * held);
    if (ring > 0.5) m.shut();
    m.face(held > 0.6 ? "smile" : undefined);
    m.lens(0.4 * m.hold(0.1, PUT_BACK - 0.3, 0.7, 0.6), { x: m.stood.x + 10 * m.scale, y: m.stood.ground - 112 * m.scale });
  },
};

/** 박마다 손이 줄을 지나는 자리. 음수가 줄 위, 양수가 줄 아래다 */
const strokeOf = (beat: number) => {
  const keys: [number, number][] = [[-0.5, -11], [7.78, -11], [8, 0]];
  for (const at of DOWNS) keys.push([at - 0.22, -11], [at + 0.14, 12]);
  for (const at of UPS) keys.push([at - 0.1, 11], [at + 0.12, -7]);
  return track(beat, keys.sort((a, b) => a[0] - b[0]));
};

/** 코드를 옮길 때 손만 목을 따라 가고 기타는 그 자리에 있게, 손이 간 만큼 되돌려 쥔다 */
const slideOf = (m: IMoves, hand: "near" | "far", angle: number, chord: number) => {
  const palm = m.palm(hand).angle;
  const [dx, dy] = [-Math.sin(angle) * chord, Math.cos(angle) * chord];
  const [x, y] = [dx * Math.cos(palm) + dy * Math.sin(palm), -dx * Math.sin(palm) + dy * Math.cos(palm)];
  const isRight = (hand === "near") === m.side > 0;
  return { x: isRight ? -x : x, y };
};
