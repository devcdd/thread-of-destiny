import { heldArt } from "@/features/pet/heldProp";
import { cheerArm, type IRoutine } from "@/features/pet/routine";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { SKIPPING } from "@/features/pet/meet/venuePropsHand";
import { float, guide } from "./hold";
import { mixPoints, sumOf } from "./pick";
import { SKIP_STONE } from "./things";

const COIN = heldArt("coin", `<circle cx="0" cy="0" r="5.2" fill="#f2c14e"/><path d="M-3 -1.6 C-2 -3.4 1 -3.8 2.6 -2.4" fill="none" stroke="#fff0b8" stroke-width="1.1"/><path d="M0 -2.4 V2.6" fill="none" stroke="#b98a2e" stroke-width="1.3"/>`);
const WISH = { pocket: 0.3, clasp: 0.74, peek: 1.62, low: 1.98, toss: 2.16, flight: 0.86 } as const;
const COIN_LANDS = WISH.toss + WISH.flight;

/**
 * 분수에 동전 던지기. 주머니에서 동전을 꺼내 두 손으로 모아 쥐고 눈을 감아 소원을 빈다. 분수를 어깨 너머로 힐끔 보고는 등진 채로 어깨 뒤로 던지고,
 * 얼른 돌아서서 퐁당 떨어지는 것을 본다. 분수를 등지고 어깨 너머로 던지면 소원이 이루어진다는 이야기를 따랐다
 */
export const fountain: IRoutine = {
  seconds: 4.3,
  hit: WISH.toss,
  onlook: [{ do: "clap", from: COIN_LANDS + 0.1 }, { do: "watch", from: WISH.toss, at: [0, 30] }],
  effect: "landing",
  target: (value, toy) => ({ x: toy.x + value, ground: toy.ground + 3 + ((Math.abs(value) * 3) % 7) }),
  stand: { out: 226, front: 18 },
  play(m) {
    const { t, target, side } = m;
    const { pocket, clasp, peek, low, toss, flight } = WISH;
    const wishing = m.hold(clasp - 0.1, peek - 0.14, 0.26, 0.2);
    const peeking = m.hold(peek - 0.06, low - 0.06, 0.16, 0.16);
    const winding = m.hold(peek + 0.1, low, 0.24, 0.12);
    const flung = m.hold(low + 0.04, toss + 0.12, 0.1, 0.3);
    const turning = m.hold(toss + 0.24, 3.95, 0.26, 0.3);
    const waiting = m.hold(toss + 0.34, COIN_LANDS - 0.02, 0.2, 0.1);
    const joy = m.hold(COIN_LANDS + 0.06, 3.9, 0.14, 0.26);
    const hop = joy * Math.abs(Math.sin((t - COIN_LANDS) * 8));

    m.pose(
      sumOf(
        [{ bend: 2, tilt: 0.04, bow: 2 }, m.hold(0.06, pocket + 0.06, 0.2, 0.24)],
        [{ bow: 5, headY: 2.4, crouch: 2 }, wishing],
        [{ tilt: 0.07, headX: 1.5 }, peeking],
        [{ turn: -0.46, twist: 0.12, crouch: 13, lean: -0.05, bend: -5, bow: 3, knees: 0.2 }, winding],
        [{ turn: -0.42, twist: 0.3, rise: 6, lean: 0.06, bend: 7, stretch: 0.03, headY: -2, tilt: 0.06 }, flung],
        [{ turn: 0.5 }, turning],
        [{ bow: 4, headX: 3, bend: 4, rise: 3 }, waiting],
        [{ rise: 5 * hop, tilt: 0.05 * Math.sin(t * 8), stretch: 0.02 * hop }, joy],
      ),
      t > low - 0.05 && t < toss + 0.1 ? 10 : 6,
    );

    const hips = m.body(21, 128);
    const heart = m.body(5, 91);
    if (t < low) {
      guide(m, "near", [[0.02, m.hang("near")], [pocket, hips], [pocket + 0.08, hips], [pocket + 0.26, m.body(38, 112)], [clasp, heart], [peek, heart], [peek + 0.16, m.body(20, 126)], [low, m.body(52, 118), easeOut]], { elbow: t > clasp - 0.16 && t < peek + 0.06 ? 0.5 : undefined, layer: t > pocket + 0.2 && t < peek + 0.1 ? 1 : 0 });
    } else if (t < toss + 0.44) {
      // 팔을 편 채로 아래에서 위로 휘둘러 어깨 뒤로 넘긴다.
      m.arm("near", { raise: track(t, [[low, 0.75], [toss + 0.05, 2.4], [toss + 0.14, 2.8, easeOut], [toss + 0.44, 1.3]]), fold: track(t, [[low, 0.1], [toss, 0.1], [toss + 0.14, 0.55], [toss + 0.44, 1.9]]) }, { hz: 11 });
    } else {
      const clutched = m.body(13, 86);
      guide(m, "near", [[toss + 0.44, m.body(38, 66)], [toss + 0.66, clutched], [3.9, clutched], [4.26, m.hang("near")]]);
    }
    const other = m.body(-3, 93);
    if (t < toss + 0.3) guide(m, "far", [[pocket + 0.1, m.hang("far")], [clasp, other], [peek, other], [peek + 0.16, m.body(-21, 126)], [low, m.body(-46, 112)], [toss + 0.06, m.body(-42, 118)], [toss + 0.3, m.hang("far")]], { elbow: t > clasp - 0.16 && t < peek + 0.06 ? 0.5 : undefined, layer: t > clasp - 0.2 && t < peek + 0.1 ? 2 : 0 });
    else guide(m, "far", [[toss + 0.36, m.hang("far")], [toss + 0.68, m.body(5, 89)], [3.9, m.body(5, 89)], [4.26, m.hang("far")]], { layer: t > toss + 0.5 && t < 4.1 ? 2 : 0 });

    if (t >= pocket && t < toss) m.carry("near", COIN, { y: 4, grip: "pinch" });
    if (m.passed(pocket + 0.1)) m.emit("sparkle", m.body(38, 110), { vx: 14, vy: -26, size: 0.5 });
    if (m.passed(clasp + 0.3)) m.emit("heart", m.body(3, 74), { vx: 8, vy: -40, size: 0.6 });
    if (m.passed(low + 0.06)) m.sound("whisk", { loudness: 0.7 });
    if (m.passed(toss)) {
      const away = Math.hypot(target.x - m.stood.x, target.ground - m.stood.ground);
      m.toss("near", COIN, target, { arc: 52 + away * 0.1, seconds: flight, spin: 15, scale: 1.1, tail: 0.1 });
    }
    if (m.passed(COIN_LANDS + 0.14)) m.emit("note", m.body(30, 12), { vx: 14, vy: -42, size: 0.8 });

    if (wishing > 0.5) m.shut();
    else if (t > peek - 0.1 && t < toss) m.look({ x: target.x, y: target.ground - 40 }, 1.2);
    else if (t >= toss) m.look(m.flying ?? { x: target.x, y: target.ground }, 1 - m.span(3.7, 4.1));
    m.face(t < low ? undefined : joy > 0.3 ? "happy" : t < toss + 0.1 ? "focus" : undefined);
    const watching = m.hold(peek, 3.6, 0.5, 0.5);
    m.lens(0.3 * m.hold(0.1, 3.7, 0.6, 0.5), { x: m.stood.x + side * 26 * watching, y: m.stood.ground - 112 * m.scale }, 0.8 * watching);
  },
};

const SKIP = { grab: 0.46, chest: 0.86, pass: 1.06, weigh: 1.24, back: 2.08, throw: 2.24 } as const;
const lastSkip = (hops: number) => SKIP.throw + SKIPPING.first + (hops - 1) * SKIPPING.hop;
const SKIP_AFTER = 1.5;

/**
 * 물수제비. 돌무더기에서 납작한 돌을 골라 던질 손으로 옮겨 쥐고, 손바닥에 톡톡 튕겨 무게를 본다. 물 쪽으로 비스듬히 서서 몸을 낮추고,
 * 팔을 뒤로 뺐다가 물과 나란하게 옆으로 휘둘러 손목으로 챈다. 튈 때마다 고개로 세고, 튄 횟수에 따라 만세를 하거나 어깨를 늘어뜨린다.
 * 물이 왼쪽에 있어서 늘 오른쪽에 선다
 */
export const skip: IRoutine = {
  seconds: 5.2,
  hit: SKIP.throw,
  stand: { out: 56, front: 6, from: 1 },
  by: value => {
    const last = lastSkip(clamp(value, 1, 7));
    // 잘 튀면 손뼉을 치고, 금방 빠지면 웃는다.
    return { seconds: last + SKIP_AFTER, onlook: [{ do: value >= 4 ? "clap" : "laugh", from: last + 0.15 }, { do: "watch", from: SKIP.throw, at: [170, 0] }] };
  },
  play(m) {
    const { t, side, value } = m;
    const { grab, chest, pass, weigh, back, throw: thrown } = SKIP;
    const hops = clamp(value, 1, 7);
    const last = lastSkip(hops);
    const end = last + SKIP_AFTER;
    const isGood = hops >= 5;
    const isPoor = hops <= 2;
    const down = m.hold(0.04, grab + 0.06, grab - 0.14, 0.32);
    const weighing = m.hold(weigh - 0.06, 1.74, 0.16, 0.16);
    const tossed = weighing * Math.abs(Math.sin((t - weigh) * 11.5));
    const wind = m.hold(1.72, back + 0.02, 0.28, 0.12);
    const sweep = m.hold(back + 0.02, thrown + 0.2, 0.14, 0.4);
    const watch = m.hold(thrown + 0.1, last + 0.06, 0.3, 0.3);
    const counted = Array.from({ length: Math.round(hops) }, (_, hop) => thrown + SKIPPING.first + hop * SKIPPING.hop);
    const nod = counted.reduce((sum, at) => sum + m.hold(at, at + 0.04, 0.06, 0.12), 0);
    const react = m.hold(last + 0.18, end - 0.34, 0.2, 0.28);
    const bounce = react * Math.abs(Math.sin((t - last) * 8.4));
    const cheer = m.hold(last + 0.14, end - 0.34, 0.36, 0.3);

    m.pose(
      sumOf(
        [{ crouch: track(m.scale, [[0.43, 20], [0.52, 34]]), bow: 15, bend: 9, shift: 5, knees: 0.4, ahead: 0.3, turn: 0.5, tilt: 0.05 }, down],
        [{ headY: 0.5 - 1.4 * tossed, tilt: 0.03 }, weighing],
        [{ turn: 0.55 }, m.hold(1.72, last + 0.1, 0.24, 0.3)],
        [{ twist: -0.5, crouch: 22, knees: 0.3, lean: -0.07, shift: -9, bend: -5, bow: 6 }, wind],
        [{ twist: 0.45, crouch: 25, knees: 0.35, lean: 0.07, shift: 9, bend: 9, bow: 10, tilt: 0.05 }, sweep],
        [{ headX: 3, bend: 3, crouch: 4, headY: 1.6 * nod, rise: 1.5 * nod }, watch],
        [isGood ? { rise: 4 * bounce, stretch: 0.03 * bounce } : isPoor ? { bow: 9, headY: 4, tilt: -0.05, crouch: 4 } : { tilt: 0.07, rise: 2 * bounce }, react],
      ),
      t > back - 0.05 && t < thrown + 0.15 ? 10 : 7,
    );
    m.step("near", { x: track(t, [[1.8, 0], [back, 4], [thrown, 15, easeOut], [last + 0.1, 15], [last + 0.34, 0]]), y: 6 * m.hold(1.84, back + 0.04, 0.16, 0.08) + 4 * m.hold(last + 0.12, last + 0.22, 0.08, 0.1) });

    const pebble = m.spot(m.toy.x + 3, m.toy.ground - 24);
    const front = m.body(4, 95);
    if (t <= pass + 0.16) guide(m, "near", [[0.02, m.hang("near")], [0.24, m.body(44, 122)], [grab - 0.02, pebble, easeOut], [grab + 0.07, pebble], [chest, front], [pass + 0.16, front]], { elbow: t > 0.3 ? track(t, [[grab, 0.12], [grab + 0.14, 0.5], [chest, 0.42]]) : undefined, layer: t > grab + 0.2 ? 1 : 0 });
    else if (t < 1.7) guide(m, "near", [[pass + 0.16, front], [pass + 0.34, m.body(22, 128)], [pass + 0.52, m.hang("near")]]);
    else if (t < last + 0.16) {
      // 앞으로 뻗은 팔로 겨누다가 던질 때 몸으로 당긴다.
      m.arm("near", { raise: track(t, [[1.7, 0.1], [back, 1.25], [thrown + 0.06, 0.5], [last, 0.3]]), fold: track(t, [[1.7, 0], [back, -0.1], [thrown + 0.06, 1.2], [last, 0.5]]) }, { hz: 9 });
    } else if (isGood) m.arm("near", cheerArm(cheer, bounce), { hz: 7 });

    const palm = m.body(-34, 83 - 2 * tossed);
    if (t < 1.74) guide(m, "far", [[grab + 0.1, m.hang("far")], [pass - 0.08, m.body(0, 99)], [pass + 0.06, m.body(0, 99)], [weigh + 0.02, palm], [1.74, palm]], { elbow: t > pass - 0.2 ? track(t, [[pass + 0.02, 0.42], [weigh - 0.02, 0.06]]) : undefined, layer: 2 });
    else if (t < last + 0.16) guide(m, "far", [[1.74, palm], [back - 0.08, m.body(-56, 104)], [back + 0.02, m.body(-58, 106)], [thrown - 0.05, m.body(-10, 138), easeIn], [thrown + 0.05, m.body(34, 124)], [thrown + 0.2, m.body(40, 100), easeOut], [last - 0.06, m.body(30, 112)], [last + 0.16, m.body(6, 130)]], { hz: t > back ? 16 : 9, layer: t > back + 0.04 ? 2 : 0 });
    else if (isGood) m.arm("far", cheerArm(cheer, bounce), { hz: 7 });
    else if (isPoor) guide(m, "far", [[last + 0.16, m.body(6, 130)], [last + 0.34, m.hang("far")]]);
    else {
      // 그만하면 됐다고 주먹을 당긴다.
      const pull = m.hold(last + 0.24, end - 0.4, 0.24, 0.34);
      m.arm("far", { raise: 0.2 + 0.2 * pull, fold: -0.5 * (1 - m.span(last + 0.1, last + 0.3)) + 2.45 * pull - 0.3 * bounce });
    }

    const stone = { scale: 0.8 / m.scale };
    if (t >= grab && t < pass) m.carry("near", SKIP_STONE, { ...stone, follow: 0, y: 2 });
    else if (t >= pass && t < 1.74) {
      const held = m.palm("far");
      float(m, "far", SKIP_STONE, { x: held.x, y: held.y - 4 - 15 * tossed }, { ...stone, angle: 0.8 * tossed });
    } else if (t >= 1.74 && t < thrown) m.carry("far", SKIP_STONE, { ...stone, follow: 0, y: 2, grip: "pinch" });
    if (t > back && t <= thrown + 0.05) m.tell({ hand: m.held("far", { x: 0, y: 0 }) });

    if (m.passed(grab)) m.sound("clack", { loudness: 0.6 });
    for (const at of [weigh + 0.27, weigh + 0.54]) if (m.passed(at)) m.sound("tap", { loudness: 0.45 });
    if (m.passed(back + 0.04)) m.sound("whisk", { loudness: 0.8 });
    if (m.passed(back + 0.08)) m.emit("dust", m.floor(22, 2), { vx: 18, vy: -12, size: 0.5 });
    for (const [hop, at] of counted.entries()) if (m.passed(at)) m.sound("splash", { loudness: 0.5 - hop * 0.06, step: Math.min(hop, 4) });
    if (m.passed(last + 0.3)) {
      if (isPoor) m.emit("sweat", m.body(-26, 24), { vx: -14, vy: -18, size: 0.8 });
      else m.emit(isGood ? "star" : "note", m.body(30, 8), { vx: 16, vy: -46, size: isGood ? 1 : 0.8 });
    }

    if (t < grab + 0.1) m.look({ x: m.toy.x, y: m.toy.ground - 20 }, m.span(0, 0.18));
    else if (t < weigh) m.look({ x: m.stood.x + side * 12 * m.scale, y: m.stood.ground - 100 * m.scale }, 1.2);
    else if (t < 1.72) m.look({ x: m.stood.x - side * 40 * m.scale, y: m.stood.ground - 120 * m.scale });
    else {
      const hop = clamp((t - thrown - SKIPPING.first) / SKIPPING.hop, -1, hops - 1);
      m.look({ x: m.toy.x - 60 - 56 * hop, y: m.toy.ground - 66 - 10 * hop }, 1 - m.span(last + 0.5, last + 0.9));
    }
    m.face(t > back - 0.2 && t < thrown + 0.1 ? "focus" : react > 0.3 ? (isPoor ? "wince" : "happy") : undefined);
    const watching = m.hold(1.5, last + 0.3, 0.6, 0.5);
    m.lens(0.28 * m.hold(0.1, 1.7, 0.6, 0.5), { x: m.stood.x + side * 80 * watching, y: m.stood.ground - 110 * m.scale }, 0.9 * watching);
  },
};

const PETALS = heldArt(
  "petal-pile",
  `<path d="M-16 2 C-20 -4 -14 -9 -10 -7 C-8 -13 0 -14 2 -9 C5 -13 12 -11 12 -6 C18 -7 19 0 15 3 C9 6 -10 6 -16 2 Z" fill="#f9c6d4"/>` +
    `<path d="M-11 -2 C-9 -5 -5 -4 -5 -1 M-2 -5 C0 -8 4 -6 4 -3 M6 -1 C8 -4 12 -3 12 0" fill="none" stroke="#fde0e8" stroke-width="1.6"/>`,
);
const ONE_PETAL = heldArt("petal", `<path d="M-4 1 C-4.6 -2.6 0 -4.4 4.4 -2.6 C4.6 1 1 3.4 -4 1 Z" fill="#f9c6d4"/>`);
const TOSS = { dip: 0.48, up: 0.98, smell: 1.5, low: 1.84, fling: 2.02, tickle: 3.3 } as const;

/**
 * 꽃잎 뿌리기. 바구니에 두 손을 넣어 꽃잎을 수북이 떠 올리고, 얼굴을 묻어 냄새를 맡은 뒤 무릎을 굽혔다 뛰어오르며 머리 위로 흩뿌린다.
 * 팔을 벌리고 좌우로 몸을 돌리며 꽃비를 맞다가, 코에 앉은 한 장을 훅 불어 날린다
 */
export const petals: IRoutine = {
  seconds: 4.7,
  hit: TOSS.fling,
  umbrella: "aside",
  onlook: [{ do: "laugh", from: TOSS.tickle }, { do: "gaze", from: TOSS.fling + 0.1, at: [0, 190] }],
  stand: { out: 50, front: 2 },
  play(m) {
    const { t, side } = m;
    const { dip, up, smell, low, fling, tickle } = TOSS;
    const down = m.hold(0.04, dip + 0.14, dip - 0.14, 0.36);
    const rummage = m.hold(dip, dip + 0.14, 0.08, 0.1) * Math.sin(t * 34);
    const sniff = m.hold(up + 0.04, smell, 0.18, 0.16);
    const wind = m.hold(smell + 0.06, low, 0.22, 0.1);
    const leap = m.hold(low + 0.04, fling + 0.1, 0.12, 0.3);
    const basking = m.hold(fling + 0.3, tickle - 0.1, 0.3, 0.2);
    const sway = Math.sin((t - fling) * 3.6);
    const itch = m.hold(tickle, tickle + 0.36, 0.1, 0.1);
    const blow = m.hold(tickle + 0.42, tickle + 0.58, 0.1, 0.2);
    const glad = m.hold(tickle + 0.7, 4.4, 0.14, 0.24);
    const air = 17 * m.hold(low + 0.08, fling + 0.02, 0.1, 0.2);

    m.pose(
      sumOf(
        [{ crouch: track(m.scale, [[0.49, 20], [0.6, 34]]), bow: 14, bend: 9, shift: 4, knees: 0.5, tilt: 0.05 }, down],
        [{ bow: 7, headY: 4 }, sniff],
        [{ crouch: 27, bow: 9, knees: 0.4, headY: 1 }, wind],
        [{ stretch: 0.05, headY: -3 }, leap],
        [{ bend: 6 * sway, lean: 0.03 * sway, tilt: 0.06 * sway, headY: -1.5, rise: 2 }, basking],
        [{ headY: 1, tilt: 0.05 }, itch],
        [{ headY: -2, headX: 1, stretch: 0.01 }, blow],
        [{ tilt: 0.06 * Math.sin(t * 9), rise: 2.5 * Math.abs(Math.sin(t * 9)) }, glad],
        [{ rise: air }, 1],
      ),
      air > 1 ? 16 : t > low - 0.1 && t < fling + 0.1 ? 10 : 7,
    );
    const kick = Math.max(0, air - 9);
    m.step("near", { y: kick });
    m.step("far", { y: 1.2 * kick });

    const heap = m.spot(m.toy.x - side * 4, m.toy.ground - 27);
    const cup = m.path([[dip, heap], [dip + 0.16, heap], [up, m.body(0, 96)], [up + 0.22, m.body(0, 82)], [smell, m.body(0, 82)], [low, m.body(0, 124)], [fling, m.body(0, 70), easeIn]]);
    const spread = (out: number) => ({ x: cup.x + side * out, y: cup.y + 3 });
    if (t < low + 0.04) {
      guide(m, "near", [[0.02, m.hang("near")], [0.26, m.body(44, 124)], [dip - 0.02, spread(6 + 2 * rummage), easeOut], [low + 0.04, spread(6 + 2 * rummage)]], { elbow: t > dip ? track(t, [[dip, 0.3], [dip + 0.3, 0.5]]) : undefined, layer: t > dip + 0.1 ? 1 : 0, hz: 10 });
      guide(m, "far", [[0.1, m.hang("far")], [0.3, m.body(-10, 130)], [dip - 0.02, spread(-7 - 2 * rummage), easeOut], [low + 0.04, spread(-7 - 2 * rummage)]], { elbow: t > up - 0.1 ? 0.5 : undefined, layer: t > dip - 0.2 ? 2 : 0, hz: 10 });
    } else if (t < fling + 0.26) {
      for (const [hand, out] of [["near", 1], ["far", -1]] as const) m.hand(hand, m.path([[low + 0.04, spread(out * 7)], [fling - 0.05, m.body(out * 24, 62)], [fling + 0.07, m.body(out * 50, 0), easeOut], [fling + 0.26, m.body(out * 58, 12)]]), { hz: 15, elbowHz: 15 });
    } else if (t < tickle - 0.16) {
      // 다 뿌리고 나면 만세에서 손바닥을 위로 벌린 팔로 내려온다.
      for (const hand of ["near", "far"] as const) {
        const tip = (hand === "near" ? 1 : -1) * sway;
        m.arm(hand, { raise: track(t, [[fling + 0.26, 2.2], [fling + 0.66, 1.25]]) + 0.14 * tip, fold: 0.5 + 0.2 * tip }, { hz: 6 });
      }
    } else {
      for (const hand of ["near", "far"] as const) m.arm(hand, { raise: track(t, [[tickle - 0.16, 1.1], [tickle + 0.2, 0.35], [4.3, 0.3], [4.6, 0.06]]), fold: track(t, [[tickle - 0.16, 0.5], [tickle + 0.2, 0.3], [4.6, 0]]) });
    }

    if (t >= dip + 0.06 && t < fling - 0.02) float(m, "far", PETALS, { x: cup.x, y: cup.y - 1 }, { scale: 1.1 });
    if (t > low && t <= fling + 0.05) m.tell({ hand: m.held("near", { x: 0, y: 0 }), other: m.held("far", { x: 0, y: 0 }) });
    // 흩날리던 꽃잎 한 장이 코에 앉았다가 입김에 날아간다.
    if (t > tickle - 0.5 && t < tickle + 0.46) {
      const lips = m.mouth();
      const nose = { x: lips.x, y: lips.y - 9 };
      const drift = m.span(tickle - 0.5, tickle);
      float(m, "far", ONE_PETAL, mixPoints({ x: nose.x - side * 22 * Math.cos(drift * 5), y: nose.y - 66 }, nose, drift), { angle: 1.4 * Math.sin(drift * 8) * (1 - drift) });
    }

    if (m.passed(dip)) m.sound("rustle", { loudness: 0.5 });
    if (m.passed(low + 0.06)) m.sound("whisk", { loudness: 0.5 });
    if (m.passed(fling)) m.haptic("soft");
    if (m.passed(fling + 0.06)) m.emit("dust", m.floor(0, 1), { vy: -10, size: 0.5 });
    if (m.passed(fling + 0.5)) m.emit("heart", m.body(-32, 18), { vx: -12, vy: -42, size: 0.8 });
    if (m.passed(tickle + 0.46)) m.emit("flower", m.body(2, 50), { vx: 46, vy: -60, size: 0.45, color: "#f9c6d4" });
    if (m.passed(tickle + 0.8)) m.emit("note", m.body(28, 14), { vx: 12, vy: -40, size: 0.8 });

    if (t < up) m.look({ x: m.toy.x, y: m.toy.ground - 24 }, m.span(0, 0.18));
    else if (t > fling - 0.06 && t < tickle - 0.3) m.look({ x: m.stood.x + sway * 30, y: m.stood.ground - 320 * m.scale });
    if ((sniff > 0.6 && t > up + 0.16) || itch > 0.9 * Math.abs(Math.sin(t * 10)) + 0.1) m.shut();
    m.face(itch > 0.3 ? "pinched" : blow > 0.3 ? "focus" : (t > fling - 0.04 && t < tickle - 0.1) || glad > 0.3 ? "happy" : undefined);
    m.lens(0.32 * m.hold(0.1, 4.2, 0.7, 0.6), { x: m.stood.x + side * 8 * m.scale, y: m.stood.ground - 130 * m.scale });
  },
};
