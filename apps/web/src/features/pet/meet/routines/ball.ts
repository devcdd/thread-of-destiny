import type { IMoves, IRoutine } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { guide } from "./hold";
import { sumOf } from "./pick";

/** 내가 선 데에서 공이 있는 쪽. x는 옆으로, y는 화면 안쪽으로 1까지다 */
const towards = (m: IMoves) => {
  const [x, y] = [(m.toy.x - m.stood.x) * m.side, m.stood.ground - m.toy.ground];
  const far = Math.hypot(x, y) || 1;
  return { x: x / far, y: y / far };
};

const KICK = { back: 0.24, hit: 0.38, through: 0.5, down: 0.84 } as const;

/** 공 차기. 디딘 발에 무게를 싣고 다리를 뒤로 뺐다가, 몸을 뒤로 젖히며 차올리고 팔로 균형을 잡는다 */
export const kickBall: IRoutine = {
  seconds: 1.3,
  hit: KICK.hit,
  stand: { out: 52, front: 2 },
  play(m) {
    const { t, side } = m;
    const { back, hit, through, down } = KICK;
    const to = towards(m);
    const swing = track(t, [[0.04, 0], [back, -1], [hit, 1, easeIn], [through, 1.5, easeOut], [down, 0]]);
    const cocked = m.hold(back - 0.04, back + 0.02, 0.18, 0.1);
    const through1 = m.hold(hit, through + 0.04, 0.08, 0.26);
    const glad = m.hold(down, 1.08, 0.2, 0.2);

    m.pose(
      sumOf(
        [{ turn: 0.34 * to.x }, m.hold(0.02, down, 0.14, 0.3)],
        [{ crouch: 9, bow: 7, shift: -4, lean: 0.05, twist: -0.25 }, cocked],
        [{ shift: -7, lean: -0.11, stretch: 0.02, headY: 1.5, twist: 0.3, rise: 2 }, through1],
        [{ rise: 4, headY: -1 }, glad],
      ),
      11,
    );
    m.step("near", { x: to.x * 20 * swing, y: to.y * 12 * swing + 13 * cocked + 15 * through1 });
    const open = Math.max(0, swing);
    m.arm("near", { raise: 0.5 * cocked + 0.5 * open + 1.1 * glad, fold: -0.3 * cocked + 1.6 * glad }, { hz: 11 });
    m.arm("far", { raise: 0.9 * cocked + 1.1 * open + 1.1 * glad, fold: 0.3 * cocked + 1.6 * glad }, { hz: 11 });

    if (m.passed(hit)) m.emit("dust", m.spot(m.toy.x, m.toy.ground - 4), { vx: side * 20, vy: -20, size: 0.6 });
    if (t < hit) m.look({ x: m.toy.x, y: m.toy.ground }, m.span(0, 0.1));
    else if (t < 1.1) m.look({ x: m.stood.x + side * 90, y: m.stood.ground - 90 - to.y * 40 });
    m.face(t < hit ? "focus" : glad > 0.3 ? "happy" : undefined);
  },
};

const ROLL = { touch: 0.46, heave: 0.7, hit: 0.86, rise: 1.24 } as const;
const CLAPS = { from: ROLL.rise + 0.24, to: 1.84, pace: 15 } as const;
/** 눈을 털며 두 손바닥이 마주치는 때 */
export const ROLL_CLAPS = [0.5, 1.5].map(beat => CLAPS.from + (beat * Math.PI) / CLAPS.pace);

/** 눈덩이 굴리기. 무릎을 굽혀 두 손을 눈덩이에 대고, 몸을 뒤로 물렸다가 체중을 실어 밀어 굴린 뒤 손에 묻은 눈을 턴다 */
export const rollBall: IRoutine = {
  seconds: 2.3,
  hit: ROLL.hit,
  stand: { out: 70, front: 4 },
  play(m) {
    const { t, side } = m;
    const { touch, heave, hit, rise } = ROLL;
    const low = m.hold(0.04, rise - 0.1, 0.34, 0.3);
    const wind = m.hold(touch, heave, 0.14, 0.1);
    const push = m.hold(hit - 0.02, hit + 0.16, 0.14, 0.3);
    const clap = m.hold(CLAPS.from, CLAPS.to, 0.14, 0.2);

    m.pose(
      sumOf(
        [{ crouch: 36, bow: 15, bend: 11, knees: 0.5, turn: 0.3 }, low],
        [{ shift: -7, lean: -0.06 }, wind],
        [{ shift: 9, lean: 0.12, bow: 4, headX: 3 }, push],
        [{ tilt: 0.05, rise: 1 }, clap],
      ),
      9,
    );
    m.step("far", { x: -10 * m.hold(touch, hit + 0.2, 0.16, 0.24), y: 5 * (m.hold(touch + 0.02, touch + 0.08, 0.06, 0.08) + m.hold(hit + 0.28, hit + 0.34, 0.06, 0.08)) });

    const ball = m.spot(m.toy.x - side * 11, m.toy.ground - 15);
    const under = { x: ball.x - side * 3, y: ball.y + 11 };
    const shoved = { x: ball.x + side * 15, y: ball.y + 2 };
    const pat = 5 * Math.abs(Math.cos((t - CLAPS.from) * CLAPS.pace));
    guide(m, "near", [[0.04, m.hang("near")], [touch, ball, easeOut], [heave, ball], [hit + 0.08, shoved], [hit + 0.2, shoved], [rise + 0.2, m.body(5 + pat, 98)], [1.84, m.body(5 + pat, 98)], [2.2, m.hang("near")]], { hz: 11, layer: 1, elbowHz: 11 });
    guide(m, "far", [[0.04, m.hang("far")], [touch, under, easeOut], [heave, under], [hit + 0.08, { x: shoved.x - side * 3, y: shoved.y + 9 }], [hit + 0.2, { x: shoved.x - side * 3, y: shoved.y + 9 }], [rise + 0.2, m.body(-5 - pat, 99)], [1.84, m.body(-5 - pat, 99)], [2.2, m.hang("far")]], { hz: 11, layer: 2, elbowHz: 11 });

    if (m.passed(touch)) m.sound("rustle", { loudness: 0.35 });
    for (const [i, at] of ROLL_CLAPS.entries()) if (m.passed(at)) m.sound("tap", { loudness: 0.35 - i * 0.08 });
    if (t > CLAPS.from && t < CLAPS.to && m.every(0.18)) m.emit("dust", m.body(0, 104), { vx: 8, vy: 10, size: 0.35 });
    if (t < hit) m.look({ x: m.toy.x, y: m.toy.ground - 12 }, m.span(0, 0.16));
    else if (t < rise + 0.1) m.look({ x: m.stood.x + side * 120, y: m.stood.ground - 10 });
    m.face(t > touch && t < hit + 0.1 ? "wince" : t > hit + 0.2 && t < 2 ? "happy" : undefined);
  },
};
