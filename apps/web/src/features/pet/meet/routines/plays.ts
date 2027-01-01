import { heldArt } from "@/features/pet/heldProp";
import type { IRoutine } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { aimAt, byLips, float, guide } from "./hold";
import { mixPoints, sumOf } from "./pick";
import { BUBBLE_WAND, DIPPERS, WAND_LONG } from "./things";

const BUBBLE = heldArt("bubble", `<circle cx="0" cy="0" r="10" fill="#e4f4fc" fill-opacity="0.55" stroke="#6fa9cf" stroke-width="1.8"/><path d="M-5 -3.4 C-4 -6 -2 -7 1 -6.6" fill="none" stroke="#ffffff" stroke-width="2.2"/>`);
const BLOW = { take: 0.46, dips: [0.98, 1.24], lips: 1.72, from: 2, to: 3.66, poke: 4.5, back: 5.26 } as const;

/**
 * 비눗방울 불기. 꽂아 둔 막대를 뽑아 비눗물에 두 번 담그고, 고리를 입술 앞에 대고 숨을 들이쉰 뒤 볼이 꺼질 때까지 천천히 길게 분다.
 * 날아가는 방울을 올려다보다가, 코앞까지 떠 온 하나를 손가락으로 톡 터뜨리고 막대를 도로 꽂는다
 */
export const bubbles: IRoutine = {
  seconds: 5.8,
  hit: BLOW.from,
  onlook: [{ do: "laugh", from: BLOW.poke + 0.05 }, { do: "gaze", from: BLOW.from + 0.4, at: [120, 210] }],
  busy: BLOW.to,
  stand: { out: 66, front: 6 },
  play(m) {
    const { t, side } = m;
    const { take, dips, lips, from, to, poke, back } = BLOW;
    const reach = Math.max(m.hold(0.04, take + 0.04, take - 0.12, 0.3), m.hold(back - 0.34, back + 0.03, 0.3, 0.36));
    const dipping = m.hold(dips[0] - 0.2, dips[1] + 0.06, 0.2, 0.3);
    const dunk = Math.max(...dips.map(at => m.hold(at - 0.02, at + 0.03, 0.1, 0.1)));
    const inhale = m.hold(lips, from - 0.02, 0.22, 0.12);
    const blowing = m.hold(from, to, 0.1, 0.16);
    const spent = m.span(from, to) * blowing;
    const gaze = m.hold(to + 0.1, poke - 0.34, 0.2, 0.16);
    const poked = m.hold(poke - 0.05, poke + 0.08, 0.1, 0.2);
    const glad = m.hold(poke + 0.06, back - 0.36, 0.12, 0.2);

    m.pose(
      sumOf(
        [{ crouch: 22, bow: 13, bend: 12, shift: 7, knees: 0.3, tilt: 0.05, turn: 0.3 }, reach],
        [{ bow: 8 + 2 * dunk, bend: 7, shift: 4, tilt: 0.06, turn: 0.28 }, dipping],
        [{ stretch: 0.035, rise: 2, headY: -2, headX: -1.5, lean: -0.02 }, inhale],
        // 숨이 빠질수록 몸이 앞으로 접힌다.
        [{ headX: 3, bend: 4 + 5 * spent, bow: 2 + 6 * spent, lean: 0.03, stretch: -0.025 * spent, headY: 1 + spent }, blowing],
        [{ headY: -2, tilt: 0.05, rise: 1.5, lean: -0.02 }, gaze],
        [{ headX: 2, bend: 3 }, poked],
        [{ tilt: 0.06 * Math.sin(t * 9), rise: 2.5 * Math.abs(Math.sin(t * 9)) }, glad],
      ),
      7,
    );

    const slot = m.spot(m.toy.x - side * 1 + 12, m.toy.ground - 22);
    const mouthOf = m.spot(m.toy.x - 2, m.toy.ground - 42);
    const long = WAND_LONG / m.scale;
    const over = { x: mouthOf.x - side * 7, y: mouthOf.y - long + 2 };
    const ring = byLips(m, 6, 9);
    const handle = { x: ring.x + side * long * 0.8, y: ring.y + long * 0.6 };
    const idle = m.body(44, 108);
    guide(m, "near", [[0.03, m.hang("near")], [take - 0.02, slot, easeOut], [take + 0.05, slot], [dips[0] - 0.14, { x: over.x, y: over.y - 15 }], [dips[0], over], [dips[0] + 0.12, { x: over.x, y: over.y - 12 }], [dips[1], over], [dips[1] + 0.06, over], [lips, handle], [to + 0.06, handle], [to + 0.34, idle], [back - 0.34, idle], [back - 0.02, slot], [back + 0.04, slot], [back + 0.44, m.hang("near")]], { layer: t > take && t < back ? 1 : 0 });
    const fingertip = byLips(m, -2 - 10 * (1 - m.span(poke - 0.3, poke)), 27);
    const cocked = m.body(-20, 74);
    // 부는 동안 반대쪽 손은 배에 얹고, 터뜨릴 때 얼굴 앞으로 내민다.
    const belly = m.body(-5, 108);
    guide(m, "far", [[dips[1], m.hang("far")], [lips, belly], [to, belly], [to + 0.24, m.hang("far")]], { elbow: 0.5, layer: 1 });
    guide(m, "far", [[poke - 0.6, m.hang("far")], [poke - 0.44, m.body(-38, 98)], [poke - 0.18, cocked], [poke, { x: fingertip.x - side * 20, y: fingertip.y + 9 }, easeIn], [poke + 0.08, { x: fingertip.x - side * 18, y: fingertip.y + 9 }], [poke + 0.3, cocked], [poke + 0.5, m.body(-38, 98)], [poke + 0.7, m.hang("far")]], { layer: 2, hz: 11 });

    if (t >= take && t < back) {
      const isUp = m.hold(dips[1] + 0.2, to + 0.05, 0.3, 0.3);
      const down = m.hold(dips[0] - 0.12, dips[1] + 0.1, 0.2, 0.24);
      const aim = aimAt(m, "near", ring);
      m.carry("near", BUBBLE_WAND, { follow: 0, grip: "pinch", scale: 1 / m.scale, angle: 0.25 * (1 - isUp - down) + Math.PI * 0.97 * down + aim * isUp });
      const tip = m.held("near", { x: 0, y: -WAND_LONG }, { follow: 0, scale: 1 / m.scale, angle: 0.25 * (1 - isUp - down) + Math.PI * 0.97 * down + aim * isUp });
      m.tell({ ring: tip, blow: t >= from && t < to ? 1 : 0, to: side });
    }
    // 불어 보낸 것 가운데 하나가 얼굴 앞으로 되돌아온다.
    if (t > to + 0.3 && t < poke) {
      const near = m.span(to + 0.3, poke - 0.1);
      float(m, "far", BUBBLE, mixPoints(m.body(74, 4), byLips(m, -4, 29), near), { scale: 0.9 + 0.06 * Math.sin(t * 9) });
    }

    if (m.passed(take)) m.sound("clack", { loudness: 0.3 });
    for (const at of dips) if (m.passed(at)) m.sound("splash", { loudness: 0.22 });
    if (m.passed(lips + 0.02)) m.sound("whisk", { loudness: 0.25 });
    if (m.passed(poke)) {
      m.sound("pop");
      m.haptic("light");
      for (const [vx, vy] of [[-30, -40], [34, -30], [6, 40]] as const) m.emit("bubble", byLips(m, -4, 29), { vx, vy, size: 0.35 });
      m.emit("sparkle", byLips(m, -10, 32), { vy: -30, size: 0.6 });
    }
    if (m.passed(poke + 0.2)) m.emit("note", m.body(-28, 16), { vx: -12, vy: -40, size: 0.8 });

    if (t < dips[1] + 0.1) m.look(mouthOfStage(m), m.span(0, 0.2));
    else if (t < to + 0.1) m.look({ x: m.stood.x + side * 90 * m.scale, y: m.stood.ground - 155 * m.scale }, 1.1);
    else if (t < poke - 0.5) m.look({ x: m.stood.x + side * 130 * m.scale, y: m.stood.ground - 260 * m.scale });
    else if (t < poke + 0.1) m.look({ x: m.stood.x + side * 40 * m.scale, y: m.stood.ground - 150 * m.scale }, 1.4);
    m.face(blowing > 0.1 ? "focus" : t > poke - 0.02 && t < poke + 0.12 ? "wince" : glad > 0.3 ? "happy" : gaze > 0.4 ? "smile" : undefined);
    if (inhale > 0.2) m.cheek(3.4 * inhale);
    m.lens(0.4 * m.hold(0.1, 4.9, 0.7, 0.6), { x: m.stood.x + side * 24 * m.scale, y: m.stood.ground - 130 * m.scale });
  },
};
const mouthOfStage = ({ toy }: { toy: { x: number; ground: number } }) => ({ x: toy.x, y: toy.ground - 40 });

const WASH = { take: 0.46, scoops: [0.84, 2.2], foot: 1.34, shoulder: 3.06, sigh: 3.7, back: 4.9 } as const;

/**
 * 물 끼얹기. 온천에 들어가기 전에 몸을 데우는 차례를 따랐다. 쪼그려 바가지로 물을 떠서 발등부터 적시고, 한 번 더 떠서 일어나 어깨에 붓는다.
 * 뜨거워서 어깨를 움츠리고 부르르 떨다가 노곤하게 풀린다
 */
export const bucket: IRoutine = {
  seconds: 5.5,
  hit: WASH.foot,
  onlook: [{ do: "laugh", from: WASH.shoulder + 0.3, to: WASH.sigh + 0.6 }],
  busy: WASH.sigh,
  stand: { out: 74, front: 4 },
  play(m) {
    const { t, side } = m;
    const { take, scoops, foot, shoulder, sigh, back } = WASH;
    const squat = Math.max(m.hold(0.04, scoops[1] + 0.06, 0.34, 0.4), m.hold(back - 0.36, back + 0.04, 0.32, 0.36));
    const scoop = Math.max(...scoops.map(at => m.hold(at - 0.06, at + 0.04, 0.14, 0.16)), m.hold(take - 0.1, take + 0.06, 0.2, 0.2), m.hold(back - 0.2, back + 0.02, 0.2, 0.3));
    const pourFoot = m.hold(foot, foot + 0.36, 0.14, 0.14);
    const startled = m.hold(foot + 0.16, foot + 0.34, 0.06, 0.2);
    const pourTop = m.hold(shoulder, shoulder + 0.42, 0.14, 0.14);
    const raised = m.hold(scoops[1] + 0.5, shoulder + 0.5, 0.3, 0.3);
    const shiver = m.hold(shoulder + 0.16, sigh - 0.06, 0.08, 0.2);
    const melt = m.hold(sigh, back - 0.44, 0.3, 0.24);

    m.pose(
      sumOf(
        [{ crouch: 36, bow: 11, bend: 4, knees: 0.6, shift: 2 }, squat],
        [{ bow: 7, bend: 10, shift: 6, turn: 0.3, tilt: 0.06 }, scoop],
        [{ bow: 7, bend: -3, headY: 2, tilt: -0.04 }, pourFoot],
        [{ crouch: -7, headY: -2, stretch: 0.03 }, startled],
        [{ tilt: -0.07, bend: -4, headX: -2 }, raised],
        [{ tilt: -0.05, headY: 3, stretch: -0.04, crouch: 5, knees: -0.2, lean: 0.014 * Math.sin(t * 52) }, shiver],
        [{ tilt: 0.07 * Math.sin((t - sigh) * 3.4), headY: 1.5, crouch: 3, bow: 2, lean: 0.02 * Math.sin((t - sigh) * 3.4), stretch: 0.015 }, melt],
      ),
      t > foot && t < foot + 0.6 ? 11 : 7,
    );

    const dip = m.spot(m.toy.x - side * 20, m.toy.ground - 42);
    const grip = m.spot(m.toy.x - side * 8 + 8, m.toy.ground - 27);
    const carried = m.body(50, 114);
    const atFoot = m.floor(30, 46);
    const high = m.body(40, 46);
    const over = m.body(36, 30);
    guide(m, "near", [[0.03, m.hang("near")], [0.26, m.body(46, 122)], [take - 0.02, grip, easeOut], [take + 0.05, grip], [scoops[0], dip], [scoops[0] + 0.06, dip], [foot - 0.06, atFoot], [foot + 0.46, atFoot], [scoops[1] - 0.22, m.body(52, 122)], [scoops[1] - 0.06, dip], [scoops[1] + 0.04, dip], [scoops[1] + 0.44, carried], [shoulder - 0.06, high], [shoulder + 0.1, over], [shoulder + 0.5, over], [sigh - 0.1, m.body(60, 70)], [sigh + 0.1, carried], [back - 0.34, carried], [back - 0.04, grip], [back + 0.04, grip], [back + 0.26, m.body(46, 122)], [back + 0.5, m.hang("near")]], { layer: t > take && t < back ? 1 : 0, elbowHz: t > shoulder ? 12 : undefined });
    // 반대쪽 손은 무릎을 짚다가, 물을 부은 뒤 젖은 팔을 문지른다.
    const knee = m.body(-12, 148);
    const rub = m.hold(shoulder + 0.5, sigh + 0.66, 0.1, 0.1);
    const arm = m.body(14, 90 + 9 * Math.sin((t - shoulder) * 15) * rub);
    guide(m, "far", [[0.1, m.hang("far")], [0.4, knee], [scoops[1], knee], [scoops[1] + 0.4, m.hang("far")]]);
    guide(m, "far", [[shoulder + 0.2, m.hang("far")], [shoulder + 0.52, arm], [sigh + 0.7, arm], [sigh + 1, m.hang("far")]], { layer: 2, elbow: t > shoulder + 0.34 && t < sigh + 0.76 ? 0.4 : undefined });

    if (t >= take && t < back) {
      const isFull = (t > scoops[0] && t < foot + 0.2) || (t > scoops[1] && t < shoulder + 0.26);
      const level = 1.5;
      // 물을 뜰 때는 앞이 내려가고, 부을 때는 몸 쪽으로 뒤집는다.
      const angle = level + track(t, [[take, -0.9], [scoops[0] - 0.14, 0.9], [scoops[0] + 0.08, 0.5], [foot - 0.14, 0], [foot + 0.14, 1.15], [foot + 0.4, 1.3], [foot + 0.6, 0.5], [scoops[1] - 0.14, 0.9], [scoops[1] + 0.08, 0.4], [scoops[1] + 0.3, 0], [shoulder - 0.06, -1.9], [shoulder + 0.14, -3], [shoulder + 0.46, -3.1], [sigh, -0.3], [back - 0.3, -0.3], [back, -0.9]]);
      const how = { follow: 0, scale: 1 / m.scale, angle };
      m.carry("near", DIPPERS[side][isFull ? "full" : "empty"], { ...how, grip: "wrap" });
      const wet = t < 2 ? m.floor(17, 5) : m.body(12, 74);
      m.tell({ cup: m.held("near", { x: 0, y: -26 }, how), pour: pourFoot + pourTop, x: m.stood.x + ((wet.x - m.body(0, 0).x) * m.scale), y: t < 2 ? m.stood.ground - 3 : m.stood.ground - 136 * m.scale, floor: m.stood.ground + 2, isHigh: t < 2 ? 0 : 1 });
    }

    if (m.passed(take)) m.sound("tap", { loudness: 0.5 });
    for (const at of scoops) if (m.passed(at)) m.sound("splash", { loudness: 0.35 });
    if (m.passed(shoulder + 0.06)) {
      m.sound("splash");
      m.haptic("soft");
    }
    if (m.passed(foot + 0.18)) m.emit("surprise", m.body(-24, 8), { vx: -8, vy: -26, size: 0.7 });
    if (m.passed(shoulder + 0.24)) for (const out of [-1, 1]) m.emit("sweat", m.body(out * 26, 50), { vx: out * 40, vy: -50, size: 0.6 });
    if (m.passed(sigh + 0.14)) m.emit("heart", m.body(-26, 18), { vx: -10, vy: -40, size: 0.8 });
    if (m.passed(sigh + 0.4)) m.emit("note", m.body(28, 12), { vx: 10, vy: -38, size: 0.7 });
    if (m.passed(back)) m.sound("tap", { loudness: 0.4 });

    if (squat > 0.4 && t > foot - 0.3 && t < foot + 0.6) m.look({ x: m.stood.x + side * 14 * m.scale, y: m.stood.ground });
    else if (squat > 0.3) m.look({ x: m.toy.x, y: m.toy.ground - 20 });
    if (shiver > 0.3 || melt > 0.5) m.shut();
    m.face(startled > 0.3 ? "surprised" : shiver > 0.3 ? "pinched" : melt > 0.3 ? "sleepy" : undefined);
    m.lens(0.35 * m.hold(0.1, 4.7, 0.7, 0.6), { x: m.stood.x + side * 18 * m.scale, y: m.stood.ground - 110 * m.scale });
  },
};

const STRIP = heldArt(
  "photo-strip",
  `<path d="M-8.5 -38 H8.5 V2 H-8.5 Z" fill="#fffaf2"/>` +
    ["#f7b2c4", "#bfe3f5", "#f6cf5f"].map((color, i) => `<path d="M-6.4 ${-36 + i * 12} h12.8 v10.4 h-12.8 Z" fill="${color}" stroke-width="1"/><circle cx="0" cy="${-31 + i * 12}" r="2.8" fill="#fbd9c2" stroke-width="0.9"/><path d="M-4 ${-25.8 + i * 12} C-4 ${-29 + i * 12} 4 ${-29 + i * 12} 4 ${-25.8 + i * 12} Z" fill="#fff2dd" stroke-width="0.9"/>`).join(""),
);
const SHOTS = [1, 1.9, 2.8] as const;
const PRINT = { take: 3.66, see: 4.06, done: 5.1 } as const;

/**
 * 사진 부스. 머리를 매만지고 세 번 찍는다. 볼에 두 손을 괴고, 눈 옆에 손을 대며 몸을 꺾고, 머리 위로 팔을 둥글게 모은다.
 * 번쩍일 때마다 멈췄다가 얼른 다음 자세로 바꾸고, 나온 사진을 들여다보며 웃는다
 */
export const photo: IRoutine = {
  seconds: 5.5,
  hit: SHOTS[0],
  umbrella: "aside",
  onlook: [{ do: "laugh", from: SHOTS[0] + 0.3, to: PRINT.take }],
  busy: SHOTS[2],
  stand: { out: 44, front: 24 },
  play(m) {
    const { t, side } = m;
    const { take, see, done } = PRINT;
    const poses = SHOTS.map((at, i) => m.hold(at - (i ? 0.5 : 0.44), at + 0.2, i ? 0.24 : 0.26, 0.2));
    // 찍히는 순간에 몸이 한 번 튕긴다.
    const snap = Math.max(...SHOTS.map(at => m.hold(at - 0.16, at - 0.02, 0.1, 0.1)));
    const fix = m.hold(0.06, 0.4, 0.16, 0.14);
    const reach = m.hold(take - 0.26, take + 0.04, 0.24, 0.3);
    const seeing = m.hold(see - 0.1, done - 0.1, 0.24, 0.26);
    const laugh = m.hold(see + 0.36, done - 0.14, 0.12, 0.2) * Math.sin(t * 17);

    m.pose(
      sumOf(
        [{ tilt: 0.05, headY: 1 }, fix],
        [{ bow: 4, headY: 2, tilt: 0.1, crouch: 5, knees: -0.2 }, poses[0]!],
        [{ bend: 10, shift: -8, tilt: 0.14, lean: -0.05, turn: -0.2, headX: 2 }, poses[1]!],
        [{ rise: 7, stretch: 0.035, tilt: -0.05 }, poses[2]!],
        [{ stretch: 0.02, rise: 2 }, snap],
        [{ bend: 8, shift: 5, turn: 0.3, tilt: 0.04 }, reach],
        [{ bow: 5, headY: 2 + 0.8 * laugh, tilt: 0.07, rise: 0.8 * laugh }, seeing],
      ),
      9,
    );
    m.step("far", { x: -7 * poses[1]!, y: 5 * m.hold(SHOTS[1] - 0.44, SHOTS[1] - 0.34, 0.08, 0.1) + 5 * m.hold(SHOTS[1] + 0.2, SHOTS[1] + 0.28, 0.06, 0.1) });

    const [chinNear, chinFar] = [m.body(14, 61), m.body(-14, 61)];
    const hip = m.body(-27, 116);
    const [topNear, topFar] = [m.body(4, -4), m.body(-4, -4)];
    const print = m.body(18, 86);
    const slot = m.spot(m.toy.x + side * 10, m.toy.ground - 62);
    const peace = m.hold(SHOTS[0] + 0.3, SHOTS[1] + 0.2, 0.26, 0.24);
    // 눈 옆에 손을 댈 때는 팔꿈치를 옆으로 들어야 팔이 얼굴을 가리지 않는다.
    if (t > SHOTS[0] + 0.3 && t < SHOTS[1] + 0.36) m.arm("near", { raise: 1.05 + 0.45 * peace, fold: 1.9 + 0.35 * peace }, { hz: 10, layer: 1 });
    else guide(m, "near", [[0.02, m.hang("near")], [0.14, m.body(50, 104)], [0.27, m.body(46, 56)], [0.38, m.body(20, 20)], [0.5, m.body(23, 25)], [0.64, m.body(40, 52)], [SHOTS[0] - 0.14, chinNear], [SHOTS[0] + 0.16, chinNear], [SHOTS[0] + 0.32, m.body(44, 62)], [SHOTS[1] + 0.36, m.body(52, 32)], [SHOTS[2] - 0.22, topNear], [SHOTS[2] + 0.18, topNear], [SHOTS[2] + 0.4, m.body(56, 40)], [take - 0.02, slot], [take + 0.05, slot], [see, print], [done, print], [done + 0.32, m.hang("near")]], { layer: (t > 0.5 && t < SHOTS[2] - 0.4) || t > see - 0.2 ? 1 : 0, hz: 10, elbow: t > see - 0.16 && t < done + 0.06 ? 0.42 : undefined });
    guide(m, "far", [[0.3, m.hang("far")], [0.5, m.body(-44, 84)], [SHOTS[0] - 0.2, chinFar], [SHOTS[0] + 0.16, chinFar], [SHOTS[0] + 0.34, m.body(-46, 92)], [SHOTS[1] - 0.24, hip], [SHOTS[1] + 0.18, hip], [SHOTS[1] + 0.34, m.body(-60, 62)], [SHOTS[2] - 0.22, topFar], [SHOTS[2] + 0.18, topFar], [SHOTS[2] + 0.4, m.body(-60, 54)], [SHOTS[2] + 0.56, m.body(-56, 100)], [SHOTS[2] + 0.74, m.hang("far")]], { layer: t > 0.5 && t < SHOTS[0] + 0.3 ? 1 : 0, hz: 10, elbowHz: 12 });
    const giggle = m.body(-7, 65);
    guide(m, "far", [[see + 0.1, m.hang("far")], [see + 0.28, m.body(-40, 92)], [see + 0.46, giggle], [done - 0.06, giggle], [done + 0.1, m.body(-40, 92)], [done + 0.3, m.hang("far")]], { layer: 2 });

    if (t >= take && t < done + 0.1) m.carry("near", STRIP, { follow: 0, angle: -0.1 * seeing, y: 2 });
    for (const [i, at] of SHOTS.entries()) if (i && m.passed(at)) m.sound("clack");
    m.tell({ shot: SHOTS.filter(at => t >= at).length });
    if (m.passed(SHOTS[1])) m.emit("star", m.body(36, 26), { vx: 24, vy: -30, size: 0.8 });
    if (m.passed(SHOTS[2])) m.emit("heart", m.body(0, -16), { vy: -44, size: 1.1 });
    if (m.passed(take)) m.sound("rustle", { loudness: 0.5 });
    if (m.passed(see + 0.4)) m.emit("note", m.body(-30, 16), { vx: -12, vy: -40, size: 0.8 });

    if (reach > 0.4) m.look({ x: m.toy.x + side * 10, y: m.toy.ground - 62 });
    else if (seeing > 0.3) m.look({ x: m.stood.x + side * 22 * m.scale, y: m.stood.ground - 112 * m.scale }, 1.3);
    if (t > see + 0.5 && t < done - 0.2) m.shut();
    m.face(snap > 0.2 || poses[1]! > 0.5 || poses[2]! > 0.5 || seeing > 0.5 ? "happy" : undefined);
    m.lens(0.4 * m.hold(0.1, 4.9, 0.6, 0.5), { x: m.stood.x, y: m.stood.ground - 130 * m.scale });
  },
};
