import { heldArt, heldNode } from "@/features/pet/heldProp";
import type { IRoutine } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { BalloonOnString, BALLOON_COLORS, CLAW_PARTS } from "@/features/pet/meet/venueArtTown";
import { CLAW_SECONDS } from "@/features/pet/meet/venuePropsTown";
import { float, guide } from "./hold";
import { sumOf } from "./pick";

const CAPSULE = heldArt(
  "capsule",
  `<circle cx="0" cy="0" r="13" fill="#fff6ec"/><path d="M-13 0 C-13 -17 13 -17 13 0 C6 3 -6 3 -13 0 Z" fill="#f7b2c4"/><path d="M-7 -6 C-5 -9 -2 -10 1 -10" fill="none" stroke="#ffffff" stroke-width="2.4"/>`,
);
const CLAW = { grip: 0.5, press: 1.86 } as const;
/** 집게가 다 올라와 뽑혔는지 보이는 때. 놀 것의 그림(venuePropsTown의 clawGame)이 판정하는 때와 같다 */
const JUDGED = CLAW.press + CLAW_SECONDS * 0.8;
const WON = { reach: JUDGED + 0.56, show: JUDGED + 1.16, end: JUDGED + 2.5 } as const;
const LOST = JUDGED + 1.75;

/**
 * 인형 뽑기. 조이스틱을 쥐고 집게를 이리저리 몰다가, 옆으로 몸을 기울여 깊이를 재고, 단추를 탁 내리친다. 두 주먹을 쥐고 집게를 지켜보다가,
 * 뽑으면 배출구에서 캡슐을 꺼내 번쩍 들고 못 뽑으면 기계에 이마를 기댄다
 */
export const claw: IRoutine = {
  seconds: LOST,
  hit: CLAW.press,
  onlook: [{ do: "watch", at: [0, 84] }],
  stand: { out: 58, front: 10, from: -1 },
  by: value => (value > 0 ? { seconds: WON.end, onlook: [{ do: "startle", from: JUDGED + 0.1, to: WON.show, at: [0, 84] }, { do: "clap", from: WON.show }, { do: "watch", at: [0, 84] }] } : { seconds: LOST }),
  play(m) {
    const { t, side } = m;
    const isWon = m.value > 0;
    const { grip, press } = CLAW;
    const steering = m.hold(grip - 0.1, press - 0.16, 0.3, 0.16);
    /** 조이스틱을 미는 쪽. 오른쪽, 왼쪽, 오른쪽으로 조금씩 줄여 간다 */
    const push = steering * track(t, [[grip + 0.08, 0], [grip + 0.24, 1], [grip + 0.46, 1], [grip + 0.62, -0.7], [grip + 0.8, -0.7], [grip + 0.94, 0.35], [press - 0.3, 0.35]]);
    const peek = m.hold(grip + 0.56, press - 0.34, 0.24, 0.2);
    // 키가 작으면 조이스틱이 얼굴 높이라서 몸을 덜 빼야 손이 닿는다.
    const small = track(m.scale, [[0.42, 0.3], [0.5, 1]]);
    const wind = m.hold(press - 0.3, press - 0.1, 0.16, 0.08);
    const slam = m.hold(press - 0.05, press + 0.1, 0.06, 0.24);
    const hope = m.hold(press + 0.3, JUDGED - 0.02, 0.26, 0.12);
    const pump = hope * Math.sin(t * 15);
    const win = isWon ? 1 : 0;
    const jolt = win * m.hold(JUDGED, JUDGED + 0.14, 0.08, 0.2);
    const stoop = win * m.hold(WON.reach - 0.3, WON.reach + 0.1, 0.26, 0.3);
    const proud = win * m.hold(WON.show, WON.end - 0.4, 0.2, 0.3);
    const hop = proud * Math.abs(Math.sin((t - WON.show) * 8.6));
    const sulk = (1 - win) * m.hold(JUDGED + 0.16, LOST - 0.5, 0.34, 0.36);

    m.pose(
      sumOf(
        [{ bow: 5, bend: 3, crouch: 4, headX: 2 }, steering],
        [{ turn: 0.22 }, m.hold(0.1, JUDGED, 0.3, 0.3)],
        [{ bend: 3.5 * push, shift: 3 * push, tilt: 0.03 * push }, 1],
        [{ bend: -13, shift: -9, tilt: -0.16, lean: -0.05, headX: -5, crouch: 4 }, peek * small],
        [{ rise: 4, stretch: 0.03, headY: -2 }, wind],
        [{ bow: 9, crouch: 9, bend: 7, headY: 2, shift: 4 }, slam],
        [{ bow: 6, headX: 3, bend: 3, crouch: 3, rise: 1.5 + 1.2 * pump }, hope],
        [{ rise: 6, stretch: 0.03 }, jolt],
        [{ crouch: 40, bow: 14, bend: 9, shift: 5, knees: 0.5, turn: 0.2, tilt: 0.06 }, stoop],
        [{ rise: 5 * hop, stretch: 0.025 * hop, tilt: 0.05 * Math.sin(t * 8.6) }, proud],
        // 풀이 죽어 기계에 이마를 기댄다.
        [{ bow: 14, headY: 7, headX: 5, bend: 9, shift: 7, lean: 0.06, crouch: 5, tilt: 0.1, stretch: -0.03 }, sulk],
      ),
      t > press - 0.1 && t < press + 0.2 ? 13 : 7,
    );

    const stick = m.spot(m.toy.x + CLAW_PARTS.stick.x + 3 * push, m.toy.ground + CLAW_PARTS.stick.y - 2);
    const button = m.spot(m.toy.x + CLAW_PARTS.button.x, m.toy.ground + CLAW_PARTS.button.y - 1);
    const hole = m.spot(m.toy.x + CLAW_PARTS.hole.x, m.toy.ground + CLAW_PARTS.hole.y);
    const ready = { x: button.x + side * 2, y: button.y - 26 };
    // 먼 손이 조이스틱을, 가까운 손이 단추를 맡는다.
    guide(m, "far", [[0.04, m.hang("far")], [grip - 0.04, stick, easeOut], [press + 0.1, stick], [press + 0.34, m.body(-12, 92)], [JUDGED, m.body(-12, 92)]], { layer: 2, elbow: t < press + 0.1 ? undefined : 0.46 });
    const fists = m.body(13, 88 + 2.5 * pump);
    guide(m, "near", [[grip, m.hang("near")], [grip + 0.24, m.body(46, 112)], [press - 0.34, { x: button.x, y: button.y - 8 }], [press - 0.12, ready], [press - 0.01, button, easeIn], [press + 0.14, button], [press + 0.28, m.body(48, 62)], [press + 0.48, fists], [JUDGED, fists]], { layer: 1, hz: 12, elbow: t > press + 0.36 ? 0.46 : undefined });

    if (isWon) {
      const near = m.body(8, 84);
      const up = m.body(19, 4 - 2 * hop);
      guide(m, "near", [[JUDGED, fists], [WON.reach - 0.24, m.body(40, 124)], [WON.reach - 0.02, hole, easeOut], [WON.reach + 0.12, hole], [WON.reach + 0.28, m.body(22, 132)], [WON.reach + 0.42, near], [WON.show, up, easeOut], [WON.end - 0.42, up], [WON.end - 0.24, m.body(54, 66)], [WON.end - 0.06, m.hang("near")]], { layer: t > WON.reach ? 1 : 0, elbow: t > WON.reach + 0.2 && t < WON.end - 0.36 ? track(t, [[WON.reach + 0.36, 0.5], [WON.show, 1.5]]) : undefined, elbowHz: 11 });
      const other = m.body(-19, 4 - 2 * hop);
      guide(m, "far", [[JUDGED, m.body(-12, 92)], [WON.reach - 0.2, m.body(-26, 136)], [WON.reach + 0.12, m.body(-26, 136)], [WON.reach + 0.36, m.body(-8, 86)], [WON.show, other, easeOut], [WON.end - 0.42, other], [WON.end - 0.24, m.body(-54, 66)], [WON.end - 0.06, m.hang("far")]], { layer: t > WON.reach + 0.1 ? 2 : 0, elbow: t > WON.reach + 0.2 && t < WON.end - 0.36 ? track(t, [[WON.reach + 0.36, 0.5], [WON.show, 1.5]]) : undefined, elbowHz: 11 });
      if (t > WON.reach && t < WON.end - 0.2) {
        const [a, b] = [m.palm("near"), m.palm("far")];
        const both = m.span(WON.reach + 0.2, WON.reach + 0.4) * (1 - m.span(WON.end - 0.42, WON.end - 0.3));
        float(m, "near", CAPSULE, { x: a.x + ((b.x - a.x) / 2) * both, y: a.y - 3 }, { scale: 1 - 0.5 * m.span(WON.end - 0.4, WON.end - 0.2) });
      }
    } else {
      guide(m, "near", [[JUDGED, fists], [JUDGED + 0.16, fists], [JUDGED + 0.36, m.body(38, 116)], [JUDGED + 0.54, m.hang("near")]]);
      guide(m, "far", [[JUDGED, m.body(-12, 92)], [JUDGED + 0.2, m.body(-26, 124)], [JUDGED + 0.4, m.hang("far")]]);
    }

    if (m.passed(grip)) m.sound("tap", { loudness: 0.4 });
    for (const at of [grip + 0.2, grip + 0.6, grip + 0.92]) if (m.passed(at)) m.sound("clack", { loudness: 0.3 });
    if (m.passed(press + 0.4)) m.emit("sweat", m.body(-24, 22), { vx: -10, vy: -16, size: 0.6 });
    if (isWon && m.passed(WON.reach)) m.sound("rustle", { loudness: 0.5 });
    if (isWon && m.passed(WON.show)) {
      m.sound("win", { loudness: 0.6 });
      m.haptic("medium");
      for (const out of [-1, 1]) m.emit("sparkle", m.body(out * 30, -8), { vx: out * 30, vy: -30, size: 0.8 });
      m.emit("heart", m.body(0, -20), { vy: -44 });
    }
    if (!isWon && m.passed(JUDGED + 0.5)) m.emit("dust", m.body(22, 62), { vx: 24, vy: -4, size: 0.5 });
    if (!isWon && m.passed(JUDGED + 0.3)) {
      m.sound("miss", { loudness: 0.5 });
      m.haptic("light");
    }

    const inside = { x: m.toy.x + 8 * push, y: m.toy.ground - 84 };
    if (t < JUDGED + 0.12) m.look(t < grip ? { x: m.toy.x, y: m.toy.ground - 60 } : t > press - 0.2 && t < press + 0.1 ? { x: m.toy.x, y: m.toy.ground - 50 } : inside);
    else if (isWon && t < WON.reach + 0.2) m.look({ x: m.toy.x, y: m.toy.ground - 16 }, m.span(JUDGED + 0.1, JUDGED + 0.3));
    else if (proud > 0.3) m.look({ x: m.stood.x, y: m.stood.ground - 230 * m.scale }, 0.7);
    if (sulk > 0.6 && t > JUDGED + 0.44) m.shut();
    m.face(jolt > 0.2 ? "surprised" : proud > 0.3 ? "proud" : sulk > 0.3 ? "wince" : t > grip && t < JUDGED ? "focus" : undefined);
    m.lens(0.4 * m.hold(0.1, (isWon ? WON.end : LOST) - 0.6, 0.7, 0.5), { x: m.stood.x + side * 16, y: m.stood.ground - 118 * m.scale });
  },
};

/** 날리는 풍선. 줄 끝을 쥐는 자리가 (0, 0)이다 */
const BALLOONS = BALLOON_COLORS.map((color, index) => heldNode(`balloon-${index}`, <BalloonOnString color={color} />));
const FLOAT = { pick: 0.5, draw: 1.04, kiss: 1.62, free: 2.5, wave: 2.94 } as const;

/**
 * 풍선 날리기. 수레에 묶인 줄 하나를 풀어 당겨 내리고, 풍선이 둥실 끌어올리는 줄을 두 손으로 잡는다. 풍선을 올려다보며 마음속으로 한마디 하고,
 * 까치발로 높이 들어 놓아준 뒤 멀어질 때까지 손을 흔든다
 */
export const balloon: IRoutine = {
  seconds: 4.7,
  hit: FLOAT.free,
  onlook: [{ do: "gaze", from: FLOAT.free + 0.2, at: [20, 330] }],
  stand: { out: 62, front: 12 },
  play(m) {
    const { t, side } = m;
    const { pick, draw, kiss, free, wave } = FLOAT;
    const reach = m.hold(0.05, pick + 0.1, pick - 0.14, 0.34);
    const tug = m.hold(pick + 0.1, draw - 0.1, 0.14, 0.24);
    const bob = Math.sin(t * 4.6);
    const holding = m.hold(draw - 0.1, kiss + 0.3, 0.3, 0.3);
    const pray = m.hold(kiss - 0.1, kiss + 0.42, 0.2, 0.2);
    const dip = m.hold(free - 0.5, free - 0.26, 0.2, 0.16);
    const launch = m.hold(free - 0.2, free + 0.3, 0.18, 0.4);
    const waving = m.hold(wave, 4.2, 0.3, 0.3);
    const sway = Math.sin((t - wave) * 9.5);

    m.pose(
      sumOf(
        [{ bend: 9, shift: 6, turn: 0.24, rise: 3, tilt: 0.04 }, reach],
        [{ bend: -4, shift: -3, lean: -0.03, crouch: 5 }, tug],
        [{ rise: 1.5 + 1.2 * bob, tilt: 0.04 * bob, headY: -1 }, holding],
        [{ headY: 3, bow: 3, tilt: 0.05 }, pray],
        [{ crouch: 12, bow: 4, knees: 0.3 }, dip],
        [{ rise: 9, stretch: 0.045, headY: -3, bend: -2 }, launch],
        [{ bend: 3 * sway, tilt: 0.05 * sway, rise: 2 }, waving],
      ),
      7,
    );

    const knot = m.spot(m.toy.x + side * -3, m.toy.ground - 84);
    const chest = m.body(12, 82 - 2 * bob);
    const lifted = m.body(20, -14);
    guide(m, "near", [[0.03, m.hang("near")], [0.26, m.body(50, 108)], [pick - 0.02, knot, easeOut], [pick + 0.1, knot], [draw - 0.16, m.body(46, 66)], [draw, chest], [kiss + 0.4, chest], [free - 0.28, m.body(14, 88)], [free - 0.02, lifted, easeOut], [free + 0.16, lifted], [free + 0.34, m.body(40, 6)]], { layer: t > pick + 0.2 && t < free - 0.1 ? 1 : 0, elbow: t > draw - 0.1 && t < free - 0.3 ? 0.5 : undefined, hz: 10, elbowHz: 11 });
    if (t > free + 0.34) m.arm("near", { raise: track(t, [[free + 0.34, 1.9], [wave + 0.1, 1.75], [4.16, 1.6], [4.6, 0.05]]), fold: track(t, [[free + 0.34, 0.6], [wave + 0.1, 1.1], [4.16, 1], [4.6, 0]]) + 0.34 * sway * waving }, { hz: 9 });
    const under = { x: chest.x - side * 8, y: chest.y + 12 };
    guide(m, "far", [[draw - 0.16, m.hang("far")], [draw + 0.14, under], [kiss + 0.4, under], [free - 0.34, m.body(-20, 118)], [free - 0.1, m.hang("far")]], { layer: t > draw - 0.1 && t < kiss + 0.5 ? 2 : 0, elbow: t > draw && t < kiss + 0.4 ? 0.48 : undefined });

    if (t >= pick + 0.02 && t < free) {
      // 풀어낸 줄이 짧게 잡혔다가 손에서 풀려 나오며 길어진다.
      const how = { follow: 0, grip: "pinch", scale: 1 / m.scale, angle: -0.1 * tug + 0.05 * bob } as const;
      m.carry("near", BALLOONS[((Math.round(m.value) % BALLOONS.length) + BALLOONS.length) % BALLOONS.length]!, how);
      m.tell({ hand: m.held("near", { x: 0, y: 0 }, how) });
    }

    if (m.passed(pick)) m.sound("rustle", { loudness: 0.4 });
    if (m.passed(draw - 0.1)) m.sound("bounce", { loudness: 0.25 });
    if (m.passed(kiss + 0.1)) m.emit("heart", m.body(16, 46), { vx: 16, vy: -60, size: 0.7 });
    if (m.passed(free + 0.06)) m.emit("sparkle", m.body(22, -18), { vy: -40, size: 0.7 });
    if (m.passed(wave + 0.5)) m.emit("note", m.body(-26, 14), { vx: -10, vy: -40, size: 0.8 });

    const above = { x: m.stood.x + side * 24, y: m.stood.ground - (t < free ? 250 : 320) * m.scale };
    if (t < pick + 0.1) m.look({ x: m.toy.x, y: m.toy.ground - 110 }, m.span(0, 0.2));
    else if (t < 4.3) m.look(above);
    if (pray > 0.6) m.shut();
    m.face((t > free - 0.05 && t < 4.3) || tug > 0.4 ? "happy" : undefined);
    m.lens(0.24 * m.hold(0.1, free, 0.7, 0.8), { x: m.stood.x + side * 10 * m.scale, y: m.stood.ground - 150 * m.scale });
  },
};

const SHROOM = { pats: [0.5, 0.78, 1.06], push: 1.66, bump: 2.3 } as const;

/**
 * 커다란 버섯을 통통 치기. 두 손으로 갓을 북처럼 번갈아 치다가, 뒤로 물러서며 팔을 뺐다가 온몸으로 힘껏 민다.
 * 출렁이는 갓에 튕겨 나와 뒤로 비틀거리고, 머리를 흔들고 웃는다
 */
export const mushroom: IRoutine = {
  seconds: 4.1,
  hit: SHROOM.push,
  onlook: [{ do: "laugh", from: SHROOM.bump + 0.1 }],
  stand: { out: 184, front: 6 },
  play(m) {
    const { t, side } = m;
    const { pats, push, bump } = SHROOM;
    const beats = pats.map(at => m.hold(at - 0.05, at + 0.03, 0.09, 0.13));
    const beat = Math.max(...beats);
    const playing = m.hold(0.2, pats[2] + 0.1, 0.24, 0.2);
    const wind = m.hold(pats[2] + 0.2, push - 0.14, 0.28, 0.12);
    const shove = m.hold(push - 0.1, push + 0.22, 0.1, 0.16);
    const sink = m.hold(push, push + 0.2, 0.1, 0.1);
    const thrown = track(t, [[push + 0.24, 0], [push + 0.5, 1, easeOut], [bump + 0.5, 0.85], [3.4, 0]]);
    const reel = m.hold(push + 0.34, bump + 0.36, 0.14, 0.4);
    const wobble = reel * Math.sin((t - push) * 9);
    const dizzy = m.hold(bump, bump + 0.34, 0.1, 0.16);
    const laugh = m.hold(bump + 0.66, 3.8, 0.16, 0.24);

    m.pose(
      sumOf(
        [{ bend: 6, shift: 5, turn: 0.26, bow: 3, crouch: 4, headY: 1.5 * beat, rise: 2 * (1 - beat) }, playing],
        [{ bend: -10, shift: -12, lean: -0.1, turn: 0.3, crouch: 10, headX: -2 }, wind],
        [{ bend: 7, shift: 5, lean: 0.12, turn: 0.34, crouch: 12, bow: 5, headX: 1 }, shove * track(m.scale, [[0.43, 0.4], [0.54, 1]])],
        [{ shift: 5, bend: 4, stretch: -0.03 }, sink],
        [{ shift: -26, bend: -6 }, thrown],
        [{ lean: 0.09 * wobble - 0.03, bend: 6 * wobble, tilt: 0.1 * wobble, crouch: 6 }, reel],
        [{ headX: 4 * Math.sin(t * 34), tilt: 0.09 * Math.sin(t * 34) }, dizzy],
        [{ rise: 3 * Math.abs(Math.sin(t * 9)), tilt: 0.06 * Math.sin(t * 9), bow: 2 }, laugh],
      ),
      t > push - 0.14 && t < push + 0.5 ? 11 : 8,
    );
    // 뒤로 밀려나며 잔걸음을 친다.
    const back = (from: number, to: number) => track(t, [[from, 0], [from + 0.16, 1], [to, 1], [to + 0.2, 0]]);
    m.step("far", { x: -30 * back(push + 0.28, 3.1), y: 7 * m.hold(push + 0.3, push + 0.36, 0.06, 0.08) + 5 * m.hold(3.14, 3.2, 0.06, 0.08) });
    m.step("near", { x: -24 * back(push + 0.44, 3.34) + 10 * m.hold(push - 0.14, push + 0.2, 0.1, 0.14), y: 7 * m.hold(push + 0.46, push + 0.52, 0.06, 0.08) + 5 * m.hold(3.38, 3.44, 0.06, 0.08) });

    // 갓의 옆구리. 누르면 그만큼 밀려 들어간다.
    const low = track(m.scale, [[0.43, 14], [0.54, 0]]);
    const cap = (up: number, deep = 0) => m.spot(m.toy.x - side * (71 - deep), m.toy.ground - Math.max(57, up - low));
    const off = (point: { x: number; y: number }, k: number) => ({ x: point.x - side * 24 * (1 - k), y: point.y - 12 * (1 - k) });
    if (t < pats[2] + 0.2) {
      const high = off(cap(63), Math.max(beats[0]!, beats[2]!));
      guide(m, "near", [[0.03, m.hang("near")], [0.2, m.body(50, 112)], [0.4, high], [pats[2] + 0.2, high]], { hz: 13, layer: 1 });
      guide(m, "far", [[0.03, m.hang("far")], [0.4, off(cap(57), beats[1]!)], [pats[2] + 0.2, off(cap(57), beats[1]!)]], { hz: 13, layer: 2 });
    } else if (t < push + 0.26) {
      const pressed = 9 * sink;
      guide(m, "near", [[pats[2] + 0.2, off(cap(63), 0)], [push - 0.14, m.body(22, 84)], [push - 0.01, cap(63, pressed), easeIn], [push + 0.26, cap(63, pressed)]], { hz: 13, layer: 1 });
      guide(m, "far", [[pats[2] + 0.2, off(cap(57), 0)], [push - 0.14, m.body(10, 90)], [push - 0.01, cap(57, pressed), easeIn], [push + 0.26, cap(57, pressed)]], { hz: 13, layer: 2 });
    } else {
      for (const hand of ["near", "far"] as const) {
        const out = hand === "near" ? 1 : -1;
        m.arm(hand, { raise: track(t, [[push + 0.26, hand === "near" ? 1.2 : -0.7], [push + 0.76, 1.8], [bump + 0.3, 1.2], [bump + 0.7, 0.35], [3.7, 0.3], [4, 0.05]]) + 0.4 * out * wobble, fold: track(t, [[push + 0.26, 0.1], [push + 0.62, 0.5], [bump + 0.3, 0.4], [bump + 0.7, 1.5], [3.7, 1.5], [4, 0]]) }, { hz: 7 });
      }
    }

    for (const [i, at] of pats.entries())
      if (m.passed(at)) {
        m.sound("bounce", { loudness: 0.45, step: i });
        m.haptic("light");
        m.emit("pop", i % 2 ? cap(64) : cap(76), { vx: -20, vy: -20, size: 0.5 });
      }
    m.tell({ pat: 0.05 * beat + 0.13 * sink });
    if (m.passed(push - 0.06)) m.sound("whisk", { loudness: 0.5 });
    if (m.passed(push + 0.3)) m.emit("dust", m.floor(-4, 1), { vx: -30, vy: -10, size: 0.6 });
    for (const [at, out] of [[bump, -1], [bump + 0.16, 1]] as const) if (m.passed(at)) m.emit("star", m.body(out * 22, 4), { vx: out * 30, vy: -26, size: 0.7 });
    if (m.passed(bump + 0.8)) m.emit("note", m.body(28, 10), { vx: 12, vy: -40, size: 0.8 });

    if (t < push + 0.3) m.look({ x: m.toy.x - side * 60, y: m.toy.ground - 80 }, m.span(0, 0.2));
    m.face(shove > 0.3 ? "focus" : thrown > 0.3 && t < bump ? "surprised" : dizzy > 0.2 ? "dizzy" : laugh > 0.3 || playing > 0.6 ? "happy" : undefined);
    m.lens(0.3 * m.hold(0.1, 3.5, 0.7, 0.5), { x: m.stood.x + side * 24, y: m.stood.ground - 112 * m.scale });
  },
};
