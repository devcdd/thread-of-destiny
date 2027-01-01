import type { IHeldArt } from "@/features/pet/heldProp";
import type { IMoves, IRoutine } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { BOWL, BOWL_RIM, BUN_TOPS, BUNS, CANDIES, CHOPSTICKS, CHOPSTICKS_LONG, FISHCAKES, noodlesOf } from "./eatArt";
import { aimAt, byLips, float, guide } from "./hold";
import { mixPoints, sumOf } from "./pick";

/** 가게에서 사 먹는 안무. 집는 동안에는 가게 쪽으로 돌아서고, 집은 것이 가슴 앞에 오기 전에 바로 선다. 두 손이 가슴 앞에 있을 때 몸이 돌아서 있으면 팔꿈치가 등 뒤로 빠진다 */
const TURNED = 0.1;
/** 먹는 동안 팔꿈치를 몸에서 떼어 놓는 각(rad) */
const ELBOWS = 0.42;

/** 입김이나 김. 뜨거운 것에서 오른다 */
const puff = (m: IMoves, at: { x: number; y: number }, vx: number, vy: number, size = 0.5) => m.emit("dust", at, { vx, vy, size, color: "#ffffff" });
const closeUp = (m: IMoves, close: number, to: number) => m.lens(close * m.hold(0.1, to, 0.7, 0.6), { x: m.stood.x + m.side * 12 * m.scale, y: m.stood.ground - 118 * m.scale });

const BUN = { grab: 0.52, chest: 0.94, tosses: [0.98, 1.24, 1.5, 1.78], blow: 2, bites: [2.92, 3.72, 4.36] } as const;

/**
 * 붕어빵. 까치발로 진열대에서 하나 집어 내리는데, 갓 구워 뜨거워서 두 손으로 번갈아 던지며 식힌다. 호호 불고 머리부터 한 입 베어 물면 팥에서 김이 난다.
 * 두 번 더 먹어 꼬리까지 다 먹는다
 */
export const bun: IRoutine = {
  seconds: 5.3,
  hit: BUN.bites[0],
  stand: { out: 26, front: 4, at: () => -30 },
  target: (_, toy) => ({ x: toy.x - 30, ground: toy.ground }),
  play(m) {
    const { t } = m;
    const { grab, chest, tosses, blow, bites } = BUN;
    const reach = m.hold(0.04, grab + 0.04, grab - 0.14, 0.34);
    const juggling = m.hold(chest - 0.06, tosses[3] + 0.02, 0.12, 0.2);
    const blowing = m.hold(blow, bites[0] - 0.3, 0.2, 0.2);
    const breath = blowing * (0.5 + 0.5 * Math.cos((t - blow - 0.16) * 14.5));
    const bite = Math.max(...bites.map(at => m.hold(at - 0.12, at + 0.06, 0.14, 0.18)));
    // 물고서 고개를 뒤로 당겨 끊는다.
    const tear = Math.max(...bites.slice(0, 2).map(at => m.hold(at + 0.08, at + 0.16, 0.08, 0.16)));
    const chewing = Math.max(m.hold(bites[0] + 0.4, bites[1] - 0.26, 0.1, 0.1), m.hold(bites[1] + 0.3, bites[2] - 0.2, 0.1, 0.1), m.hold(bites[2] + 0.16, 5, 0.1, 0.2));
    const chew = chewing * Math.sin(t * 18);
    const glad = m.hold(bites[2] + 0.2, 5, 0.2, 0.26);
    const hot = m.hold(bites[0] + 0.18, bites[0] + 0.5, 0.1, 0.12);

    // 던진 붕어빵이 어느 손에 있는지. 0이 가까운 손이다.
    const flip = track(t, [[tosses[0], 0], [tosses[1], 1], [tosses[2], 0], [tosses[3], 1]].map(([at, side]) => [at!, side!, (v: number) => v] as const));
    const leg = tosses.findIndex(at => t < at);
    const air = leg > 0 ? (t - tosses[leg - 1]!) / (tosses[leg]! - tosses[leg - 1]!) : 0;
    const up = 4 * air * (1 - air);

    m.pose(
      sumOf(
        [{ rise: 9, stretch: 0.03, bend: 7, shift: 4, turn: 0.35, headY: -2, tilt: -0.05 }, reach],
        [{ turn: TURNED }, m.hold(0.02, 4.86, 0.24, 0.24)],
        [{ bow: 4, crouch: 5 - 4 * up, headY: 1, shift: 4 * (0.5 - flip), tilt: 0.06 * (0.5 - flip) }, juggling],
        [{ bow: 5, headX: 1.5 + 2 * breath, headY: 1 }, blowing],
        [{ headX: -3.4, headY: -1.6, tilt: -0.07, bend: -3 }, tear],
        [{ bow: 2, headY: 1.4, headX: 1 }, bite],
        [{ tilt: 0.07 * Math.sin(t * 6.4), rise: 3 * Math.abs(Math.sin(t * 6.4)) }, glad],
        [{ headY: 0.6 * chew }, 1],
      ),
      t < grab ? 7 : 6,
    );

    const thing = m.spot(m.toy.x - 30, m.toy.ground - 109);
    const [near, far] = [m.body(18, 99), m.body(-15, 99)];
    const front = m.body(5, 92);
    const top = t < bites[0] ? BUN_TOPS[0] : t < bites[1] ? BUN_TOPS[1] : BUN_TOPS[2];
    // 윗면이 입술에 닿는 손의 자리
    const atLips = (deep: number) => byLips(m, top - deep, 3);
    const fist = t < bites[0] + 0.05 ? atLips(6) : t < bites[1] + 0.05 ? atLips(7) : atLips(5);
    const sip = m.body(9, 86);
    // 던지고 받는 손은 받을 때 내려가고, 빈손은 뜨거워서 턴다.
    const shake = 3.4 * Math.sin(t * 46) * juggling;
    m.hand(
      "near",
      t < blow
        ? m.path([[0, m.hang("near")], [0.2, m.body(40, 96)], [grab - 0.02, thing, easeOut], [grab + 0.05, thing], [0.74, m.body(40, 62)], [chest, near], [tosses[3], { x: near.x, y: near.y + 4 * (1 - up) * (1 - flip) + shake * flip }], [blow, front]])
        : m.path([[blow, front], [bites[0] - 0.24, m.body(6, 90)], [bites[0] - 0.02, fist, easeIn], [bites[0] + 0.1, fist], [bites[0] + 0.28, sip], [bites[1] - 0.2, sip], [bites[1] - 0.02, fist, easeIn], [bites[1] + 0.1, fist], [bites[1] + 0.26, sip], [bites[2] - 0.18, sip], [bites[2], fist, easeIn], [bites[2] + 0.08, fist], [bites[2] + 0.34, m.body(15, 52)], [4.9, m.body(15, 52)], [5.06, m.body(36, 92)], [5.28, m.hang("near")]]),
      { elbow: t > grab + 0.08 && t < 4.98 ? track(t, [[grab + 0.08, 1.4], [chest - 0.12, ELBOWS], [bites[0] - 0.2, ELBOWS], [bites[0], 0.58], [bites[2], 0.58], [bites[2] + 0.3, 0.3]]) : undefined, layer: t > grab && t < 5 ? 1 : 0, hz: juggling > 0.2 ? 12 : 8 },
    );
    const support = m.body(-9, 95);
    guide(
      m,
      "far",
      [[0.5, m.hang("far")], [chest, { x: far.x, y: far.y + shake }], [tosses[3], { x: far.x, y: far.y + 4 * (1 - up) * flip + shake * (1 - flip) }], [blow, support], [bites[0] + 0.1, support], [bites[0] + 0.3, m.body(-22, 104)], [bites[2] + 0.06, m.body(-22, 104)], [bites[2] + 0.36, m.body(-15, 52)], [4.9, m.body(-15, 52)], [5.06, m.body(-36, 92)], [5.28, m.hang("far")]],
      { elbow: t < 4.98 ? track(t, [[bites[2], ELBOWS], [bites[2] + 0.3, 0.3]]) : undefined, layer: t > chest && t < 5 ? 2 : 0, hz: juggling > 0.2 ? 12 : 8 },
    );

    if (t >= grab && t < bites[2]) {
      const art = t < bites[0] ? BUNS[0] : t < bites[1] ? BUNS[1] : BUNS[2];
      const palm = m.palm("near");
      // 진열된 것은 누워 있고 더 크다. 손까지 오는 동안 서면서 작아진다.
      const taken = m.span(grab, grab + 0.26);
      const scale = 1.12 + 0.5 * (1 - taken);
      if (taken < 1) float(m, "near", art, mixPoints({ x: thing.x - m.side * 14, y: thing.y }, { x: palm.x, y: palm.y }, taken), { angle: 1.57 * (1 - taken), scale });
      else if (t >= tosses[0] && t < tosses[3]) {
        const other = m.palm("far");
        const at = mixPoints(palm, other, flip);
        float(m, "near", art, { x: at.x, y: at.y - 4 - 24 * up }, { angle: 0.5 * Math.sin(t * 20), scale });
      } else m.carry("near", art, { follow: 0, scale, angle: 0.1 + 0.12 * tear, y: 2, grip: "pinch" });
    }

    if (m.passed(grab)) m.sound("tap", { loudness: 0.5 });
    for (const [i, at] of tosses.entries())
      if (m.passed(at)) {
        m.sound("flip", { loudness: 0.6, step: i % 2 });
        m.haptic("soft");
        if (i < 3) puff(m, m.body(i % 2 ? -13 : 15, 78), 0, -34);
      }
    for (const at of [1.1, 1.62]) if (m.passed(at)) m.emit("sweat", m.body(30, 26), { vx: 24, vy: -30, size: 0.7 });
    for (const at of [blow + 0.16, blow + 0.58]) if (m.passed(at)) puff(m, byLips(m, 3, 12), 46, -14);
    for (const at of bites) if (m.passed(at + 0.1)) m.emit("crumb", byLips(m, 4, 8), { vx: 30, vy: -36, color: "#e9a95c", size: 0.4 });
    for (const at of bites.slice(1)) if (m.passed(at)) m.sound("eat", { loudness: 0.6 });
    for (const at of [bites[0] + 0.22, bites[0] + 0.4]) if (m.passed(at)) puff(m, m.body(11, 72), 10, -40, 0.44);
    if (m.passed(bites[2] + 0.3)) m.emit("heart", m.body(30, 20), { vx: 14, vy: -46, size: 0.8 });

    if (t < grab + 0.1) m.look({ x: m.toy.x - 30, y: m.toy.ground - 110 }, m.span(0, 0.16));
    else if (t < bites[0] - 0.2) m.look({ x: m.stood.x + m.side * 16 * m.scale, y: m.stood.ground - 90 * m.scale }, 1.1);
    if (chewing > 0.1) m.cheek(3 * chewing + 0.9 * chew);
    m.face(juggling > 0.4 ? "wince" : blowing > 0.3 ? "focus" : bite > 0.1 && t < bites[2] + 0.1 ? "bite" : hot > 0.3 ? "surprised" : glad > 0.4 ? "happy" : chewing > 0.2 ? "munch" : undefined);
    closeUp(m, 0.55, 4.7);
  },
};

const RAMEN = { grab: 0.46, set: 0.94, sticks: 1.2, dip: 1.4, lift: 1.74, slurp: 2.62, gone: 3.24, drink: 3.96, done: 4.62, back: 5.42 } as const;

/**
 * 라면. 창가의 그릇을 받쳐 들고 젓가락으로 면을 높이 건져 올려 두 번 분다. 고개를 숙여 후루룩 빨아들이면 면이 짧아지고 볼이 부푼다.
 * 그릇째 들어 국물까지 마신 뒤 크게 숨을 내쉬고 그릇을 내려놓는다
 */
export const ramen: IRoutine = {
  seconds: 5.9,
  hit: RAMEN.slurp,
  stand: { out: 40, front: 9, at: () => 2 },
  play(m) {
    const { t } = m;
    const { grab, set, sticks, dip, lift, slurp, gone, drink, done, back } = RAMEN;
    const taking = m.hold(0.04, grab + 0.04, grab - 0.12, 0.34);
    const reach = Math.max(taking, m.hold(back - 0.34, back + 0.02, 0.32, 0.34));
    const blowing = m.hold(lift + 0.04, slurp - 0.24, 0.16, 0.16);
    const breath = blowing * (0.5 + 0.5 * Math.cos((t - lift - 0.26) * 15));
    const slurping = m.hold(slurp - 0.14, gone, 0.16, 0.16);
    const chewing = m.hold(gone + 0.1, drink - 0.34, 0.1, 0.14);
    const chew = chewing * Math.sin(t * 17);
    const drinking = m.hold(drink - 0.06, done, 0.26, 0.3);
    const gulp = drinking * Math.max(0, Math.sin((t - drink) * 16));
    const sigh = m.hold(done + 0.24, back - 0.24, 0.2, 0.2);
    const holding = m.hold(0.02, 5.5, 0.24, 0.3);

    m.pose(
      sumOf(
        [{ bend: 10, shift: 7, bow: 5, crouch: 5 }, reach],
        [{ turn: 0.3 }, taking],
        [{ turn: TURNED }, holding],
        [{ bow: 4, pitch: 0.3 }, m.hold(sticks - 0.1, lift, 0.2, 0.2)],
        [{ headX: 1 + 2.2 * breath, bow: 3, headY: 1 }, blowing],
        // 빨아들이는 동안 어깨와 머리가 그릇 쪽으로 내려간다.
        [{ bow: 9, headY: 3.4 + 0.8 * Math.sin(t * 30), headX: 1, pitch: 0.45 }, slurping],
        [{ headY: 0.7 * chew, tilt: 0.03 * Math.sin(t * 6) }, chewing],
        [{ bow: -3, headY: -2.4 - 0.9 * gulp, pitch: -0.5, lean: -0.03, bend: -2, stretch: 0.02 }, drinking],
        [{ headY: -1.4, pitch: -0.3, rise: 2, stretch: 0.025, tilt: -0.04 }, sigh],
      ),
      6,
    );

    // 창가에 놓인 그릇의 밑
    const shelf = m.spot(m.toy.x + 2, m.toy.ground - 62);
    const low = m.body(2, 112);
    const lips = m.mouth();
    const sipping = { x: lips.x + m.side * 2, y: lips.y + BOWL_RIM + 7 };
    const bowl = m.path([[0, shelf], [grab + 0.05, shelf], [set, low], [drink - 0.3, low], [drink, sipping], [done, sipping], [done + 0.3, low], [back - 0.46, low], [back - 0.28, m.body(24, 130)], [back - 0.14, m.body(50, 114)], [back, shelf], [back + 0.1, shelf]]);
    m.hand("near", t < grab ? m.path([[0, m.hang("near")], [0.22, m.body(36, 122)], [grab - 0.02, shelf, easeOut]]) : t < back + 0.05 ? bowl : m.path([[back + 0.05, shelf], [back + 0.24, m.body(50, 110)], [5.86, m.hang("near")]]), { elbow: t > set - 0.1 ? track(t, [[drink - 0.3, ELBOWS], [drink, 0.6], [done, 0.6], [done + 0.3, ELBOWS], [back - 0.44, ELBOWS], [back - 0.24, 0.1]]) : undefined, layer: t > grab && t < back ? 1 : 0, hz: 10 });

    const palm = m.palm("near");
    const rim = { x: palm.x, y: palm.y - BOWL_RIM };
    // 젓가락 끝이 지나는 길. 국물에 담갔다가 면을 걸어 얼굴 높이까지 든다.
    const high = { x: lips.x + m.side * 11, y: lips.y + 1 };
    const mouthful = byLips(m, 5, 3);
    const tip = m.path([[sticks - 0.06, { x: rim.x + m.side * 4, y: rim.y - 4 }], [dip, { x: rim.x + m.side * 2, y: rim.y + 3 }], [dip + 0.12, { x: rim.x - m.side * 3, y: rim.y + 3 }], [lift, high, easeOut], [slurp - 0.2, high], [slurp, mouthful], [gone, mouthful], [gone + 0.3, { x: rim.x - m.side * 2, y: rim.y - 2 }], [drink, { x: rim.x - m.side * 14, y: rim.y + 2 }]]);
    // 면을 들 때 손이 제 어깨 위를 지나면 팔이 막대로 접혀서 가슴 앞으로 돌린다.
    const around = 9 * m.hold(dip + 0.1, dip + 0.2, 0.14, 0.18);
    const grip = { x: tip.x - m.side * (23 - around), y: tip.y - 9 + 20 * m.hold(lift - 0.2, gone + 0.1, 0.24, 0.24) };
    const edge = { x: palm.x - m.side * 19, y: palm.y - 9 };
    guide(
      m,
      "far",
      [[0.5, m.hang("far")], [sticks - 0.16, grip], [drink - 0.34, grip], [drink - 0.06, edge], [done + 0.2, edge], [back - 0.3, m.body(-26, 118)], [back + 0.1, m.body(-26, 124)], [5.84, m.hang("far")]],
      { elbow: t < done + 0.4 ? track(t, [[drink - 0.3, 0.95], [drink, 0.8], [done, 0.8], [done + 0.3, 0.95]]) : undefined, layer: t > 0.9 && t < done + 0.4 ? 2 : 0, hz: 11 },
    );

    if (t >= grab && t < back + 0.06) m.carry("near", BOWL, { follow: 0, grip: "rest", y: 1, scale: 1.02, angle: -0.5 * drinking });
    const hasSticks = t > sticks - 0.14 && t < drink - 0.16;
    if (hasSticks) {
      const long = track(t, [[dip + 0.1, 0], [lift, 30], [slurp - 0.2, 30], [slurp, 26], [gone, 0, v => v]]);
      const noodles = long > 1 ? noodlesOf(Math.min(long, rim.y + 5 - tip.y)) : undefined;
      if (noodles) float(m, "far", noodles, { x: tip.x, y: tip.y - 1 }, { angle: 0.07 * Math.sin(t * 9) });
      const reached = m.palm("far");
      m.carry("far", CHOPSTICKS, { follow: 0, angle: aimAt(m, "far", tip), scale: Math.max(0.7, Math.hypot(tip.x - reached.x, tip.y - reached.y) / CHOPSTICKS_LONG), grip: "pinch" });
    }

    if (m.passed(grab)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(dip)) m.sound("tap", { loudness: 0.35 });
    if (t > set && t < drink - 0.3 && m.every(0.42)) puff(m, { x: rim.x + m.side * 6, y: rim.y - 8 }, 6, -36, 0.42);
    for (const at of [lift + 0.26, lift + 0.66]) if (m.passed(at)) puff(m, byLips(m, 2, 20), 44, -8);
    if (t > slurp && t < gone && m.every(0.16)) m.emit("crumb", byLips(m, 8, 6), { vx: 26, vy: -30, color: "#f0b95a", size: 0.3 });
    if (m.passed(slurp + 0.34)) m.sound("whisk", { loudness: 0.5 });
    if (m.passed(drink + 0.1)) m.sound("eat", { loudness: 0.5 });
    if (m.passed(done + 0.32)) {
      puff(m, byLips(m, 2, 10), 34, -26, 0.7);
      m.emit("sweat", m.body(-26, 24), { vx: -16, vy: -20, size: 0.7 });
    }
    if (m.passed(done + 0.44)) m.emit("heart", m.body(28, 18), { vx: 14, vy: -46, size: 0.8 });
    if (m.passed(back)) m.sound("tap", { loudness: 0.6 });

    if (t < grab + 0.1 || t > back - 0.3) m.look({ x: m.toy.x + 2, y: m.toy.ground - 66 }, t < 1 ? m.span(0, 0.2) : 1 - m.span(back + 0.1, 5.8));
    else if (t > sticks && t < slurp - 0.3) m.look({ x: m.stood.x + m.side * 30 * m.scale, y: m.stood.ground - 110 * m.scale }, 1.4);
    if (slurping > 0.3) m.cheek(-1.6 * slurping);
    else if (chewing > 0.1) {
      m.cheek(4.2 * chewing + chew);
      m.cheek(4.2 * chewing + chew, "far");
    }
    if (drinking > 0.5 || sigh > 0.5) m.shut();
    m.face(blowing > 0.3 ? "focus" : slurping > 0.3 ? "bite" : chewing > 0.2 ? "munch" : sigh > 0.3 ? "tender" : undefined);
    closeUp(m, 0.55, 5.2);
  },
};

const CANDY = { grab: 0.44, show: 0.92, pinch: 1.72, torn: 2, eat: 2.34, dive: 3.26, out: 3.52, wipe: 4.16 } as const;

/**
 * 솜사탕. 수레에 꽂힌 것을 뽑아 들고 손가락으로 막대를 돌려 본다. 한 줌 길게 뜯어 먹으면 혀에서 녹아 눈을 감고, 못 참고 얼굴째 파묻었다가 코에 솜을 묻히고 나온다.
 * 묻은 줄 알고 손등으로 닦아 먹는다
 */
export const candy: IRoutine = {
  seconds: 5,
  hit: CANDY.eat,
  stand: { out: 100, front: 6 },
  play(m) {
    const { t, side } = m;
    const { grab, show, pinch, torn, eat, dive, out, wipe } = CANDY;
    const { stages, tuft, smear } = CANDIES[side > 0 ? "pink" : "yellow"];
    const reach = m.hold(0.04, grab + 0.04, grab - 0.12, 0.34);
    const admire = m.hold(show - 0.1, pinch - 0.1, 0.24, 0.2);
    const twirl = admire * Math.sin((t - show) * 11);
    const pull = m.hold(pinch, torn, 0.2, 0.14);
    const melting = m.hold(eat + 0.16, dive - 0.22, 0.2, 0.2);
    const diving = m.hold(dive - 0.1, out, 0.12, 0.16);
    const startled = m.hold(out + 0.1, wipe - 0.16, 0.12, 0.2);
    const wiping = m.hold(wipe - 0.14, wipe + 0.22, 0.16, 0.2);
    const glad = m.hold(wipe + 0.16, 4.72, 0.2, 0.2);
    const sway = Math.sin(t * 5.2);

    m.pose(
      sumOf(
        [{ bend: 9, shift: 6, rise: 3, turn: 0.35, tilt: 0.04 }, reach],
        [{ turn: TURNED }, m.hold(0.02, 4.6, 0.24, 0.24)],
        [{ tilt: 0.09, headX: 1.6, rise: 1.5 + 1.5 * twirl, bend: -3 }, admire],
        [{ bend: -4, tilt: -0.05, headX: -1.5 }, pull],
        [{ tilt: 0.1 * sway, bend: 2.4 * sway, headY: -1, shift: 2 * sway }, melting],
        [{ headX: 6, headY: 3, bow: 5, bend: 3, tilt: 0.08 }, diving],
        [{ headX: -2.4, headY: -1.4, tilt: -0.05, bend: -2 }, startled],
        [{ headY: 1, tilt: -0.04 }, wiping],
        [{ rise: 3.4 * Math.abs(Math.sin(t * 7)), tilt: 0.06 * Math.sin(t * 7) }, glad],
      ),
      t > dive - 0.2 && t < out + 0.2 ? 8 : 6,
    );

    // 수레에 꽂힌 막대의 아래쪽
    const stick = m.spot(m.toy.x - side * 30, m.toy.ground - 78);
    const chest = m.body(32, 79);
    const close = m.body(34, 80);
    m.hand("near", m.path([[0, m.hang("near")], [0.2, m.body(50, 106)], [grab - 0.02, stick, easeOut], [grab + 0.06, stick], [grab + 0.22, { x: stick.x - side * 4, y: stick.y - 16 }], [show, chest], [dive - 0.22, chest], [dive, close], [out, close], [out + 0.26, chest], [4.6, chest], [4.8, m.body(42, 108)], [4.98, m.hang("near")]]), { elbow: t > show - 0.1 && t < 4.62 ? 0.08 : undefined, layer: t > grab && t < 4.7 ? 1 : 0 });
    const palm = m.palm("near");
    const fluff = { x: palm.x - side * 15, y: palm.y - 36 };
    const tugged = m.body(-14, 62);
    const nose = m.body(-5, 53);
    guide(
      m,
      "far",
      [[pinch - 0.46, m.hang("far")], [pinch - 0.04, fluff], [pinch + 0.06, fluff], [torn + 0.06, tugged, easeOut], [eat, byLips(m, 4, -3)], [eat + 0.1, byLips(m, 4, -3)], [eat + 0.34, m.body(-17, 50)], [wipe - 0.3, m.body(-17, 50)], [wipe - 0.04, nose], [wipe + 0.14, { x: nose.x + side * 10, y: nose.y + 3 }], [wipe + 0.34, byLips(m, 2, -4)], [wipe + 0.46, byLips(m, 2, -4)], [4.78, m.body(-38, 92)], [4.98, m.hang("far")]],
      { elbow: t < 4.7 ? track(t, [[pinch, 0.5], [torn, 0.9], [eat, 0.55], [eat + 0.34, 0.35], [wipe - 0.3, 0.35], [wipe, 0.6], [wipe + 0.3, 0.4]]) : undefined, layer: t > pinch - 0.3 && t < 4.8 ? 2 : 0, hz: 9 },
    );

    if (t >= grab && t < 4.78) {
      const art: IHeldArt = t < torn ? stages[0]! : t < out - 0.08 ? stages[1]! : stages[2]!;
      m.carry("near", art, { follow: 0, scale: 1.05 * (1 - 0.9 * m.span(4.6, 4.78)), angle: 0.02 + 0.16 * twirl - 0.12 * pull - 0.62 * diving, grip: "pinch" });
    }
    if (t >= torn - 0.1 && t < eat + 0.04) m.carry("far", tuft, { follow: 0, grip: "rest", scale: 1 + 0.5 * m.hold(torn - 0.1, torn, 0.05, 0.16), y: 2, angle: t * 2 });
    if (t >= out && t < wipe + 0.06) {
      const face = m.body(0, 53);
      float(m, "near", smear, { x: face.x + m.mouth().x - m.body(0, 64).x + side * 2, y: m.mouth().y - 9 }, { scale: 1.1 });
    } else if (t >= wipe + 0.06 && t < wipe + 0.34) m.carry("far", smear, { follow: 0, grip: "rest" });

    if (m.passed(grab)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(grab + 0.14)) m.sound("pop", { loudness: 0.4 });
    if (m.passed(torn)) m.sound("rustle", { loudness: 0.5 });
    if (m.passed(eat + 0.24)) m.emit("heart", m.body(30, 22), { vx: 12, vy: -44, size: 0.8 });
    if (m.passed(eat + 0.5)) m.emit("sparkle", m.body(-28, 30), { vx: -10, vy: -30, size: 0.7 });
    if (m.passed(dive)) {
      m.sound("eat", { loudness: 0.7 });
      m.haptic("soft");
      for (const [vx, vy] of [[44, -40], [20, -64], [-24, -48]] as const) m.emit("crumb", byLips(m, -4, 10), { vx, vy, color: side > 0 ? "#fbc4d4" : "#fbe29a", size: 0.5 });
    }
    if (m.passed(out + 0.16)) m.emit("surprise", m.body(4, 0), { vy: -26, size: 0.7 });
    if (m.passed(wipe + 0.34)) m.sound("smooch", { loudness: 0.4 });
    if (m.passed(wipe + 0.44)) m.emit("note", m.body(28, 16), { vx: 12, vy: -40, size: 0.8 });

    if (t < grab + 0.16) m.look({ x: m.toy.x - side * 30, y: m.toy.ground - 104 }, m.span(0, 0.18));
    else if (t < torn + 0.1) m.look({ x: m.stood.x + side * 44 * m.scale, y: m.stood.ground - 160 * m.scale }, 1.3);
    else if (startled > 0.3) m.look({ x: m.stood.x + side * 10 * m.scale, y: m.stood.ground - 130 * m.scale }, 1.4);
    if (melting > 0.3) {
      m.shut();
      m.cheek(1.8 * melting);
    }
    m.face(startled > 0.3 ? "surprised" : diving > 0.3 ? "bite" : admire > 0.5 ? "smile" : melting > 0.3 || glad > 0.3 ? "happy" : t > eat - 0.14 && t < eat + 0.14 ? "bite" : undefined);
    closeUp(m, 0.55, 4.5);
  },
};

const CAKE = { grab: 0.54, pulled: 0.84, set: 1.24, bites: [2.02, 3.3], fan: 2.4, gulp: 4.12 } as const;

/**
 * 어묵 꼬치. 국물 통에 꽂힌 꼬치를 위로 쑥 뽑아 국물을 두 번 털고, 흐르는 국물을 손으로 받치며 입으로 가져간다. 끝을 물고 꼬치를 옆으로 당겨 뜯는데,
 * 뜨거워서 입을 벌린 채 손부채질을 한다. 마저 먹고 빈 꼬치를 들어 보인다
 */
export const fishcake: IRoutine = {
  seconds: 5.1,
  hit: CAKE.bites[0],
  stand: { out: 34, front: 8, at: () => -36 },
  target: (_, toy) => ({ x: toy.x - 36, ground: toy.ground }),
  play(m) {
    const { t, side } = m;
    const { grab, pulled, set, bites, fan, gulp } = CAKE;
    const reach = m.hold(0.04, grab + 0.1, grab - 0.12, 0.3);
    const yank = m.hold(grab + 0.08, pulled, 0.16, 0.24);
    const drips = [pulled + 0.08, pulled + 0.24];
    const drip = drips.reduce((sum, at) => sum + m.hold(at, at + 0.03, 0.05, 0.08), 0);
    const blowing = m.hold(set + 0.12, bites[0] - 0.24, 0.16, 0.16);
    const bite = Math.max(...bites.map(at => m.hold(at - 0.1, at + 0.14, 0.14, 0.16)));
    // 물고 있는 채로 꼬치는 밖으로, 고개는 반대쪽으로 당긴다.
    const rip = Math.max(...bites.map(at => m.hold(at + 0.1, at + 0.24, 0.16, 0.12)));
    const hot = m.hold(fan, fan + 0.56, 0.1, 0.18);
    const wave = Math.sin(t * 24);
    const chewing = Math.max(m.hold(fan + 0.62, bites[1] - 0.18, 0.1, 0.1), m.hold(bites[1] + 0.36, gulp, 0.1, 0.1));
    const chew = chewing * Math.sin(t * 17);
    const swallowed = m.hold(gulp, gulp + 0.08, 0.08, 0.14);
    const proud = m.hold(gulp + 0.18, 4.74, 0.18, 0.22);

    m.pose(
      sumOf(
        [{ rise: 9, bend: 7, shift: 5, turn: 0.3, stretch: 0.02, headY: -1.6 }, reach],
        [{ turn: TURNED }, m.hold(0.02, 4.7, 0.24, 0.24)],
        [{ bend: -4, shift: -4, rise: 3, tilt: -0.04 }, yank],
        [{ crouch: 4 }, drip],
        [{ bow: 4, headX: 2 + 1.6 * Math.sin(t * 15), headY: 1 }, blowing],
        [{ headX: 2, headY: 1, tilt: 0.1, bow: 2 }, bite],
        [{ headX: -6, tilt: -0.2, bend: -5, shift: -3, lean: -0.03 }, rip],
        [{ headY: -2, pitch: -0.35, crouch: 3 * Math.abs(wave), tilt: 0.03 * wave }, hot],
        [{ headY: 0.7 * chew }, chewing],
        [{ headY: 2.4, bow: 2 }, swallowed],
        [{ rise: 5, stretch: 0.03, tilt: 0.06, bend: -3 }, proud],
      ),
      t > bites[0] - 0.2 && t < bites[0] + 0.5 ? 9 : 6,
    );

    // 통에 꽂힌 꼬치의 끝
    const top = m.spot(m.toy.x - 36, m.toy.ground - 104);
    const art = t < bites[0] + 0.2 ? FISHCAKES[0] : t < bites[1] + 0.2 ? FISHCAKES[1] : FISHCAKES[3];
    const long = t < bites[0] + 0.2 ? 42 : 34;
    const chest = m.body(40, 88);
    // 끝이 입술에 닿게 꼬치를 눕혀 든다.
    const lying = track(t, [[set, 0.05], [bites[0] - 0.14, -1.05], [bites[0] + 0.3, -1.3], [bites[0] + 0.46, -0.1], [bites[1] - 0.3, -0.1], [bites[1] - 0.1, -1.1], [bites[1] + 0.3, -1.35], [gulp, -0.1], [gulp + 0.3, 0.05]]);
    const fist = { x: m.mouth().x + side * (2 - Math.sin(lying) * long + 16 * rip), y: m.mouth().y + 4 + Math.cos(lying) * long * 0.94 };
    const raised = m.body(42, 52);
    m.hand(
      "near",
      m.path([[0, m.hang("near")], [0.24, m.body(42, 84)], [grab - 0.02, top, easeOut], [grab + 0.06, top], [pulled, { x: top.x - side * 14, y: top.y - 12 + 7 * drip }], [pulled + 0.3, { x: top.x - side * 16, y: top.y - 4 + 7 * drip }], [set + 0.06, m.body(58, 62)], [set + 0.34, chest], [bites[0] - 0.3, chest], [bites[0] - 0.02, fist], [bites[0] + 0.3, fist], [bites[0] + 0.5, chest], [bites[1] - 0.24, chest], [bites[1] - 0.02, fist], [bites[1] + 0.3, fist], [bites[1] + 0.54, chest], [gulp + 0.1, chest], [gulp + 0.34, raised, easeOut], [4.62, raised], [5.04, m.hang("near")]]),
      { elbow: t > pulled + 0.3 ? (t < gulp + 0.2 ? 0.08 : 0.4) : t < 0.26 ? 0.08 : undefined, layer: t > pulled && t < 4.8 ? 1 : 0, hz: 9 },
    );
    const under = m.body(2, 108);
    const fanning = { x: m.mouth().x - side * (19 - 7 * wave), y: m.mouth().y + 8 - 3 * wave };
    guide(
      m,
      "far",
      [[pulled - 0.1, m.hang("far")], [set, under], [bites[0] - 0.1, { x: m.mouth().x + side * 4, y: m.mouth().y + 32 }], [bites[0] + 0.22, { x: m.mouth().x + side * 4, y: m.mouth().y + 32 }], [fan + 0.02, fanning], [fan + 0.56, fanning], [fan + 0.72, m.body(-46, 96)], [fan + 0.94, m.hang("far")]],
      { elbow: t > set - 0.1 && t < fan + 0.62 ? track(t, [[fan - 0.1, ELBOWS], [fan + 0.1, 0.75]]) : undefined, layer: t > pulled + 0.2 && t < fan + 0.8 ? 2 : 0, hz: hot > 0.2 ? 14 : 8 },
    );

    if (t >= grab) {
      // 통에서 나올 때는 끝을 쥐고 있어서 어묵이 손 아래로 매달리고, 가슴 앞으로 오는 동안 아래쪽을 고쳐 쥔다.
      const turned = m.span(pulled + 0.3, set);
      const size = (1 + 0.16 * (1 - turned)) * (1 - 0.9 * m.span(4.84, 5));
      m.carry("near", art, { follow: 0, scale: size, angle: turned < 1 ? 3.14 - 3.04 * turned : lying, y: 0, grip: "pinch" });
    }

    if (m.passed(grab)) m.sound("tap", { loudness: 0.4 });
    if (m.passed(grab + 0.16)) m.sound("splash", { loudness: 0.35 });
    for (const at of drips)
      if (m.passed(at)) {
        m.sound("tap", { loudness: 0.3 });
        m.emit("sweat", { x: m.palm("near").x, y: m.palm("near").y + 46 }, { vx: 10, vy: 30, size: 0.5 });
      }
    for (const at of [set + 0.24, set + 0.56]) if (m.passed(at)) puff(m, byLips(m, 4, 14), 40, -14);
    if (m.passed(bites[1])) m.sound("eat", { loudness: 0.6 });
    for (const at of bites) if (m.passed(at + 0.2)) m.emit("crumb", byLips(m, 2, 10), { vx: 40, vy: -34, color: "#f4d09a", size: 0.4 });
    for (const at of [fan + 0.04, fan + 0.24, fan + 0.44]) if (m.passed(at)) puff(m, byLips(m, 1, 9), 26, -34);
    if (m.passed(fan + 0.1)) m.emit("sweat", m.body(28, 24), { vx: 22, vy: -28, size: 0.7 });
    if (m.passed(gulp + 0.3)) {
      m.emit("sparkle", m.body(46, 10), { vx: 12, vy: -30, size: 0.9 });
      m.emit("heart", m.body(-24, 16), { vx: -12, vy: -44, size: 0.8 });
    }

    if (t < pulled + 0.3) m.look({ x: m.toy.x - 36, y: m.toy.ground - 108 }, m.span(0, 0.18));
    else if (t < bites[0] - 0.2) m.look({ x: m.stood.x + side * 26 * m.scale, y: m.stood.ground - 130 * m.scale }, 1.2);
    else if (proud > 0.3) m.look({ x: m.stood.x + side * 60 * m.scale, y: m.stood.ground - 200 * m.scale }, 1.2);
    if (chewing > 0.1) m.cheek(3.4 * chewing + chew);
    if (swallowed > 0.4) m.shut();
    m.face(blowing > 0.3 ? "focus" : hot > 0.3 ? "surprised" : bite > 0.2 || rip > 0.2 ? "bite" : proud > 0.3 ? "proud" : chewing > 0.2 ? "munch" : undefined);
    closeUp(m, 0.5, 4.6);
  },
};
