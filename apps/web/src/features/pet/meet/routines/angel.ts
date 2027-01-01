import type { IRoutine } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { sumOf } from "./pick";

/** 드러누운 각(rad) */
const LYING = 1.5;
const LIE = { open: 0.34, fall: 0.62, down: 1.08, sweep: 1.3, stroke: 0.62, up: 3.3, stand: 4.02, joy: 4.3 } as const;
/** 두 발이 몸의 가운데에서 떨어진 거리(그림판 단위) */
const APART = 8;
/** 팔다리를 젓는 손이 가장 빨리 지나는 때. 한 번 젓는 시간(stroke)으로 센다 */
const SWEEPS = [0.5, 1.5, 2.5] as const;

/**
 * 눈 천사 만들기. 두 팔을 벌리고 눈 위로 벌렁 누워, 팔은 위아래로 다리는 좌우로 세 번 젓는다. 몸을 웅크려 조심조심 일어나 눈을 털고는
 * 찍힌 자국을 보고 기뻐한다. 몸을 뒤로 눕히는 그림이 없어서 옆으로 누운 모습을 위에서 내려다본 것처럼 보여 준다
 */
const make: Pick<IRoutine, "seconds" | "hit" | "onlook" | "play"> = {
  seconds: 5.5,
  hit: LIE.sweep + LIE.stroke,
  onlook: [{ do: "startle", from: LIE.down, to: LIE.sweep + 0.8 }, { do: "laugh", from: LIE.sweep + 0.8, to: LIE.up }, { do: "clap", from: LIE.joy }],
  play(m) {
    const { t, side } = m;
    const { open, fall, down, sweep, stroke, up, stand, joy } = LIE;
    const spread = m.hold(0.1, fall, 0.28, 0.1);
    const lean = track(t, [[fall - 0.16, 0], [fall, -0.07], [down, LYING, easeIn], [down + 0.1, LYING - 0.07, easeOut], [down + 0.2, LYING], [up, LYING], [stand, 0]]);
    const isLying = m.hold(down, up, 0.1, 0.1);
    const phase = m.hold(sweep - 0.1, up - 0.2, 0.1, 0.1) * (0.5 - 0.5 * Math.cos(((t - sweep) / stroke) * Math.PI));
    const rising = m.hold(up, stand - 0.14, 0.24, 0.3);
    const pat = m.hold(stand, joy - 0.1, 0.12, 0.14);
    const glad = m.hold(joy, 5.2, 0.16, 0.26);
    const hop = glad * Math.abs(Math.sin((t - joy) * 8));

    m.pose(
      sumOf(
        [{ rise: 3, stretch: 0.03, headY: -2 }, spread],
        [{ headY: 1.5, tilt: 0.04 * Math.sin(t * 5) }, isLying],
        [{ crouch: 34, bow: 12, knees: 0.3, bend: -4 }, rising],
        [{ bow: 6, crouch: 5 }, pat],
        [{ rise: 5 * hop, stretch: 0.025 * hop, tilt: 0.05 * Math.sin(t * 8), turn: 0.2 }, glad],
        [{ lean }, 1],
      ),
      t > fall - 0.1 && t < down + 0.3 ? 14 : 9,
    );

    // 발은 바닥에 붙어 있어서, 누운 몸을 따라가게 기운 각만큼 옮긴다.
    const wide = APART + 15 * phase;
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
    m.step("near", { x: wide * cos - APART, y: -wide * sin });
    m.step("far", { x: APART - wide * cos, y: wide * sin });

    if (t < stand) {
      const raise = track(t, [[0.06, 0], [open, 1.5], [down, 1.5], [sweep, 0.45], [sweep + 0.01, 0.45]]) + 2 * phase;
      const tuck = m.span(up, up + 0.34);
      for (const hand of ["near", "far"] as const) m.arm(hand, { raise: raise * (1 - tuck) + 0.5 * tuck, fold: 0.15 * spread - 0.5 * tuck }, { hz: 10 });
    } else if (t < joy) {
      // 옷에 묻은 눈을 번갈아 턴다.
      for (const hand of ["near", "far"] as const) {
        const beat = Math.max(0, Math.sin((t - stand) * 24 + (hand === "near" ? 0 : Math.PI)));
        m.arm(hand, { raise: 0.34 + 0.2 * beat, fold: -0.9 + 0.3 * beat }, { hz: 12 });
      }
    } else {
      for (const hand of ["near", "far"] as const) m.arm(hand, { raise: track(t, [[joy, 0.4], [joy + 0.22, 0.9], [5.1, 0.9], [5.42, 0.05]]), fold: track(t, [[joy, -0.4], [joy + 0.22, 2.1], [5.1, 2.1], [5.42, 0]]) - 0.2 * hop }, { hz: 8 });
    }

    if (m.passed(fall - 0.04)) m.sound("whisk", { loudness: 0.5 });
    if (m.passed(down)) {
      m.sound("thud", { loudness: 0.5 });
      m.haptic("soft");
      for (const out of [30, 70, 120, 160]) m.emit("dust", m.floor(out, 6), { vx: out - 90, vy: -46, size: 0.8 });
    }
    for (const at of SWEEPS) if (m.passed(sweep + at * stroke)) m.sound("rustle", { loudness: 0.35 });
    if (t > sweep && t < up - 0.2 && m.every(0.3)) for (const aside of [-1, 1]) m.emit("dust", m.floor(112, -46 * aside), { vx: 10, vy: -aside * 14, size: 0.5 });
    if (m.passed(sweep + 0.9)) m.emit("heart", m.floor(170, 40), { vx: 10, vy: -40, size: 0.9 });
    if (t > stand && t < joy && m.every(0.12)) m.emit("dust", m.body((m.t * 97) % 2 > 1 ? 16 : -16, 112), { vx: 20, vy: 10, size: 0.4 });
    if (m.passed(joy + 0.1)) m.emit("sparkle", m.floor(96, 12), { vy: -30 });
    if (m.passed(joy + 0.24)) m.emit("note", m.body(-28, 12), { vx: -10, vy: -40, size: 0.8 });

    if (t < fall) m.look({ x: m.stood.x + side * 90 * m.scale, y: m.stood.ground }, m.span(0, 0.2));
    else if (t > stand - 0.1) m.look({ x: m.stood.x + side * 90 * m.scale, y: m.stood.ground }, 1 - m.span(5, 5.4));
    if (isLying > 0.5) m.shut();
    m.face(t > fall - 0.1 && t < down + 0.1 ? "surprised" : isLying > 0.5 || glad > 0.3 ? "happy" : rising > 0.3 ? "focus" : undefined);
    const wideView = m.hold(fall, stand, 0.4, 0.5);
    m.lens(0.24 * m.hold(0.1, 5, 0.7, 0.5), { x: m.stood.x + side * 84 * m.scale * wideView, y: m.stood.ground - (110 - 60 * wideView) * m.scale }, 0.9 * wideView);
  },
};

const KICKS = [0.56, 1.04, 1.52] as const;

/** 눈 덮기. 선 채로 발끝으로 눈을 끌어다 세 번 덮고, 발로 콩콩 다진다 */
const cover: Pick<IRoutine, "seconds" | "hit" | "spread" | "onlook" | "play"> = {
  spread: undefined,
  seconds: 2.9,
  hit: KICKS[1],
  onlook: [],
  play(m) {
    const { t, side } = m;
    const swing = track(t, KICKS.flatMap(at => [[at - 0.28, 0], [at - 0.14, -1], [at, 1, easeIn], [at + 0.14, 0.4]] as const));
    const kicking = m.hold(0.2, KICKS[2] + 0.14, 0.2, 0.2);
    const stamps = [1.96, 2.2, 2.44].map(at => m.hold(at - 0.06, at - 0.02, 0.08, 0.05));
    const stamping = m.hold(1.84, 2.5, 0.12, 0.2);
    const stamped = Math.max(...stamps);

    m.pose(
      sumOf(
        [{ shift: -7, bend: -3 - 3 * swing, lean: -0.05 - 0.02 * swing, crouch: 6, knees: 0.1, turn: 0.2, bow: 3 }, kicking],
        [{ shift: 4, crouch: 7 - 7 * stamped, bow: 4, headY: 1.5 * (1 - stamped) }, stamping],
      ),
      9,
    );
    m.step("near", { x: 26 * swing * kicking + 12 * stamping, y: 9 * Math.abs(swing) * kicking * (swing < 0 ? 1 : 0.5) + 15 * stamped });
    for (const hand of ["near", "far"] as const) m.arm(hand, { raise: 0.5 * kicking + 0.3 * stamping + 0.2 * stamped - (hand === "near" ? 0.2 : -0.2) * swing * kicking, fold: -0.3 * kicking + 0.4 * stamping }, { hz: 9 });

    for (const at of KICKS)
      if (m.passed(at)) {
        m.sound("rustle", { loudness: 0.45 });
        for (const out of [44, 62, 84]) m.emit("dust", m.floor(out, 4), { vx: out, vy: -50, size: 0.7 });
      }
    for (const at of [1.98, 2.22, 2.46]) if (m.passed(at)) { m.sound("thud", { loudness: 0.25 }); m.emit("dust", m.floor(20, 2), { vx: 12, vy: -12, size: 0.5 }); }
    m.look({ x: m.stood.x + side * 50 * m.scale, y: m.stood.ground }, m.hold(0, 2.6, 0.2, 0.3));
    m.face(kicking > 0.4 ? "focus" : stamping > 0.3 ? "happy" : undefined);
    m.lens(0.2 * m.hold(0.1, 2.5, 0.5, 0.4), { x: m.stood.x + side * 30 * m.scale, y: m.stood.ground - 100 * m.scale });
  },
};

/** 누우면 머리가 오른쪽으로 가서, 자국의 발치인 왼쪽에 선다 */
export const angel: IRoutine = { ...make, stand: { out: 88, from: -1 }, umbrella: "aside", spread: 205, busy: LIE.stand, by: value => (value > 0 ? make : cover) };
