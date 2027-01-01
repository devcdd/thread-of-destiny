import { heldNode } from "@/features/pet/heldProp";
import type { IPoint } from "@/features/pet/ink";
import type { IMoves, IRoutine } from "@/features/pet/routine";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { hungAt, KEEPSAKE_COLORS } from "@/features/pet/meet/keepsakes";
import { MailEnvelope } from "@/features/pet/meet/venueArt";
import { LoveLock, WishNote } from "@/features/pet/meet/venueArtBits";
import { WISH_SPOTS } from "@/features/pet/meet/venueArtField";
import { LOCK_SPOTS } from "@/features/pet/meet/venueArtHill";
import { flagTipAt, SLOT_Y } from "@/features/pet/meet/venuePropsKeepsake";
import { OVERHEAD, TIPTOE } from "./picks";
import { sumOf } from "./pick";

/**
 * 글을 남긴 뒤의 안무. 시트가 내려간 뒤에 하고, 새로 남긴 것은 손이 그 자리에 닿는 hit에 나타난다.
 * 쪽지와 자물쇠의 값에는 달 자리와 색이 같이 들어 있다(keepsakes.ts의 hungAt)
 */

const NOTES = KEEPSAKE_COLORS.wish.map((color, index) => heldNode(`wish-note-${index}`, <WishNote color={color} />));
const LOCKS = KEEPSAKE_COLORS.lock.map((color, index) => heldNode(`love-lock-${index}`, <LoveLock color={color} />));
/** 봉투의 위쪽을 쥔다. ENVELOPE_GRIP은 투입구에 걸친 자리에서 쥔 자리까지의 높이다 */
const ENVELOPE_GRIP = 9;
const ENVELOPE = heldNode("letter-envelope", <g transform={`translate(0 ${ENVELOPE_GRIP})`}><MailEnvelope /></g>);

/** 두 손을 가슴 앞에서 맞댄 자리 */
const clasped = (m: IMoves, hand: "near" | "far"): IPoint => m.body(hand === "near" ? 4 : -2, hand === "near" ? 86 : 88);

const wishSpot = (value: number) => WISH_SPOTS[hungAt(value).slot] ?? WISH_SPOTS[0]!;
const TIED = 1.56;
const PRAY = { from: 2.46, to: 3.8 } as const;

/** 소원 쪽지 달기. 쪽지를 꺼내 가슴에 댔다가 가지에 매달고, 손을 모아 눈을 감고 빈다 */
export const wish: IRoutine = {
  seconds: 4.6,
  hit: TIED,
  umbrella: "aside",
  stand: { out: 30, front: 8, at: value => wishSpot(value)[0] },
  target: (value, toy) => ({ x: toy.x + wishSpot(value)[0], ground: toy.ground }),
  play(m) {
    const { t } = m;
    const branch = m.spot(m.target.x, m.toy.ground + wishSpot(m.value)[1]);
    /** 팔이 모자란 만큼. 발돋움하고, 그래도 모자라면 폴짝 뛴다 */
    const lack = Math.max(0, (m.stood.ground - m.toy.ground - wishSpot(m.value)[1]) / m.scale - OVERHEAD);
    const hop = Math.max(0, lack - TIPTOE) * m.hold(TIED - 0.06, TIED + 0.05, 0.16, 0.14);
    const reach = m.hold(0.86, 1.95, 0.5, 0.34);
    const tie = m.hold(1.3, 1.86, 0.12, 0.12) * Math.sin(t * 19);
    const pray = m.hold(PRAY.from, PRAY.to, 0.34, 0.3);
    const glad = m.hold(PRAY.to + 0.1, 4.3, 0.2, 0.24);
    const cherish = m.hold(0.46, 0.8, 0.16, 0.2);
    m.pose(
      sumOf(
        [{ turn: 0.4 }, m.hold(0.1, 1.9, 0.3, 0.4)],
        [{ tilt: 0.08, bow: 2, headY: 1.5 }, cherish],
        [{ rise: 1 + Math.min(lack, TIPTOE), stretch: 0.014, bend: 3, shift: 3, headY: -1.5, tilt: -0.04 }, reach],
        [{ bend: 0.8 }, tie],
        [{ rise: 1.85 }, hop],
        [{ bow: 7, headY: 3, crouch: 3, tilt: 0.03 * Math.sin(t * 2.6) }, pray],
        [{ tilt: 0.08, rise: 2.5, headY: -1 }, glad],
      ),
    );
    for (const foot of ["near", "far"] as const) m.step(foot, { y: 1.85 * hop });
    const heart = m.body(5, 92);
    const knot = { x: branch.x, y: branch.y + tie };
    const [near, far] = [clasped(m, "near"), clasped(m, "far")];
    m.hand("near", m.path([[0, m.hang("near")], [0.24, m.body(17, 126)], [0.34, m.body(17, 126)], [0.62, heart], [0.8, heart], [1.02, m.body(34, 62)], [1.34, knot, easeOut], [1.84, knot], [2.02, m.body(38, 24)], [2.22, m.body(37, 60)], [PRAY.from, near], [PRAY.to, near], [PRAY.to + 0.3, m.body(13, 80)], [4.24, m.body(13, 84)], [4.56, m.hang("near")]]), { hz: 11, layer: t > 0.3 && t < 4.3 ? 1 : 0 });
    m.hand("far", m.path([[0.4, m.hang("far")], [0.9, m.body(2, 104)], [1.9, m.body(2, 104)], [PRAY.from, far], [PRAY.to, far], [PRAY.to + 0.3, m.body(3, 82)], [4.24, m.body(3, 86)], [4.56, m.hang("far")]]), { hz: 11, layer: t > 0.6 && t < 4.3 ? 1 : 0 });
    if (t > 0.3 && t < TIED) m.carry("near", NOTES[hungAt(m.value).color % NOTES.length]!, { follow: 0, grip: "pinch", angle: -0.1 * Math.sin(t * 7) * m.span(0.4, 0.9), scale: track(t, [[0.3, 0.5], [0.6, 1]]) / m.scale });
    if (m.passed(0.3)) m.sound("tap", { loudness: 0.4 });
    if (m.passed(PRAY.to)) m.emit("heart", m.body(0, 20), { vy: -50, size: 0.9 });
    if (t > PRAY.from && t < PRAY.to && m.every(0.7)) m.emit("sparkle", m.body(-26 + 52 * ((t * 1.7) % 1), 46), { vy: -26, size: 0.45 });
    if (pray > 0.5) m.shut();
    else m.look(t < 0.8 ? { x: m.stood.x + m.side * 12 * m.scale, y: m.stood.ground - 110 * m.scale } : { x: m.target.x, y: m.toy.ground + wishSpot(m.value)[1] }, m.hold(0.1, 4.2, 0.3, 0.3));
    m.face(t > 1.1 && t < 1.9 ? "focus" : t > PRAY.to ? "happy" : t > PRAY.from ? "tender" : t > 0.4 ? "smile" : undefined);
    m.lens(0.45 * m.hold(0.1, 4, 0.6, 0.5), { x: m.stood.x + m.side * 12 * m.scale, y: m.stood.ground - 112 * m.scale });
  },
};

const lockSpot = (value: number) => LOCK_SPOTS[hungAt(value).slot] ?? LOCK_SPOTS[0]!;
const CLICK = 1.44;
const TUGS = [1.72, 1.96] as const;

/** 자물쇠 걸기. 몸을 낮춰 철망에 자물쇠를 걸어 채우고, 두 번 당겨 잘 잠겼는지 본 뒤 손끝으로 쓸어 보고 일어나 가슴에 손을 얹는다 */
export const lock: IRoutine = {
  seconds: 4.3,
  hit: CLICK,
  onlook: [{ do: "clap", from: 3.1 }],
  stand: { out: 34, front: 10, at: value => lockSpot(value)[0] },
  target: (value, toy) => ({ x: toy.x + lockSpot(value)[0], ground: toy.ground }),
  play(m) {
    const { t } = m;
    const [, up] = lockSpot(m.value);
    /** 선 자세의 그림판에서 본 높이. 낮은 칸일수록 깊이 앉는다 */
    const low = clamp((m.spot(m.target.x, m.toy.ground + up).y - 112) / 72, 0, 1);
    const down = m.hold(0.44, 2.72, 0.5, 0.46);
    const press = track(t, [[CLICK - 0.14, 0], [CLICK, 1, easeIn], [CLICK + 0.16, 0]]);
    const tug = TUGS.reduce((sum, at) => sum + m.hold(at - 0.03, at + 0.04, 0.08, 0.1), 0);
    const stroke = m.hold(2.2, 2.66, 0.12, 0.14);
    const fond = m.hold(3.05, 3.86, 0.26, 0.3);
    m.pose(
      sumOf(
        [{ turn: 0.5 }, m.hold(0.06, 3.9, 0.3, 0.4)],
        [{ crouch: 6 + 34 * low, bow: 5 + 15 * low, knees: 0.25, bend: 4, shift: 3, tilt: 0.05 }, down],
        [{ bow: 2.5, shift: 2 }, press],
        [{ shift: -3, bend: -1.5 }, tug],
        [{ tilt: 0.05, headX: 1.5 }, stroke],
        [{ tilt: 0.09, rise: 1.5, bow: 1.5, headY: 0.5 }, fond],
      ),
      7,
    );
    const hook = m.spot(m.target.x, m.toy.ground + up);
    const shackle = { x: hook.x - m.side * 2.5 * tug, y: hook.y + 2 * press + 2.5 * tug };
    const rubbed = { x: hook.x + m.side * 5 * Math.sin((t - 2.2) * 11) * stroke, y: hook.y + 9 };
    const chest = m.body(2, 92);
    m.hand("near", m.path([[0, m.hang("near")], [0.24, m.body(17, 126)], [0.34, m.body(17, 126)], [0.62, m.body(27, 94)], [0.8, m.body(27, 94)], [1.18, shackle, easeOut], [2.06, shackle], [2.24, rubbed], [2.72, rubbed], [3.1, chest], [3.86, chest], [4.26, m.hang("near")]]), { hz: 12, layer: t > 0.3 && t < 3.9 ? 1 : 0 });
    const under = { x: hook.x - m.side * 9, y: hook.y + 11 - 3 * press };
    m.hand("far", m.path([[0.5, m.hang("far")], [0.84, m.body(14, 106)], [1.24, under, easeOut], [1.66, under], [2.2, m.body(14, 120)], [2.7, m.body(14, 120)], [3.3, m.hang("far")]]), { hz: 11, layer: t > 0.8 && t < 2.9 ? 1 : 0 });
    if (t > 0.3 && t < CLICK) m.carry("near", LOCKS[hungAt(m.value).color % LOCKS.length]!, { follow: 0, grip: "pinch", scale: track(t, [[0.3, 0.5], [0.6, 1]]) / m.scale });
    if (m.passed(CLICK)) {
      m.sound("clack", { loudness: 0.8 });
      m.haptic("rigid");
    }
    for (const at of TUGS) if (m.passed(at)) m.sound("tap", { loudness: 0.35 });
    if (m.passed(3.2)) m.emit("heart", m.body(20, 26), { vx: 14, vy: -46, size: 0.9 });
    m.look(t < 0.84 ? { x: m.stood.x + m.side * 24 * m.scale, y: m.stood.ground - 110 * m.scale } : { x: m.target.x, y: m.toy.ground + up }, m.hold(0.1, 3.9, 0.3, 0.3));
    m.face(t > 0.9 && t < 2.1 ? "focus" : t > 2.9 ? "proud" : t > 2.1 ? "tender" : t > 0.4 ? "smile" : undefined);
    m.lens(0.45 * m.hold(0.1, 3.6, 0.6, 0.5), { x: m.stood.x + m.side * 16 * m.scale, y: m.stood.ground - (112 - 34 * low * down) * m.scale });
  },
};

const PUSH = 1.62;
const FLAG = { grab: 2.3, up: 2.66 } as const;
const PATS = [2.96, 3.2] as const;

/** 편지 넣기. 등 뒤에 감춰 둔 편지를 꺼내 입을 맞추고 투입구에 밀어 넣은 뒤, 깃발을 올리고 우체통을 토닥인다. 투입구와 깃발이 다 닿는 오른쪽에, 깃발을 가리지 않게 떨어져 서서 몸을 기울여 넣는다 */
export const mailbox: IRoutine = {
  seconds: 4.1,
  hit: PUSH,
  stand: { out: 50, apart: 30, front: 8, from: 1 },
  play(m) {
    const { t } = m;
    const kiss = m.hold(0.7, 0.92, 0.16, 0.18);
    const reach = m.hold(1, PUSH + 0.14, 0.4, 0.4);
    const push = m.hold(PUSH - 0.06, PUSH + 0.1, 0.12, 0.2);
    const pat = PATS.reduce((sum, at) => sum + m.hold(at - 0.02, at + 0.03, 0.08, 0.09), 0);
    const glad = m.hold(2.6, 3.8, 0.24, 0.3);
    const slot = m.spot(m.toy.x + 3, m.toy.ground + SLOT_Y - ENVELOPE_GRIP);
    /** 투입구가 가슴보다 낮으면 숙인다 */
    const low = clamp((slot.y - 90) / 50, 0, 1);
    m.pose(
      sumOf(
        [{ turn: 0.55 }, m.hold(0.06, 3.7, 0.3, 0.4)],
        [{ bow: 2, tilt: 0.05, headX: 2 }, kiss],
        [{ bend: 15, shift: 13, lean: 0.06, bow: 9 * low, crouch: 9 * low }, reach],
        [{ bow: 2, shift: 2, rise: 1 }, push],
        [{ tilt: 0.08, rise: 1.5 }, glad],
        [{ headY: 0.8 }, pat],
      ),
    );
    const behind = m.body(-9, 118);
    const mouth = m.mouth();
    const lips = { x: mouth.x + m.side * 7, y: mouth.y + 5 };
    const dropped = { x: slot.x, y: slot.y + 7 };
    const k = track(t, [[FLAG.grab, 0], [FLAG.up, 1, easeOut]]);
    const tip = flagTipAt(k);
    const flag = m.spot(m.toy.x + tip.x, m.toy.ground + tip.y);
    const side = m.spot(m.toy.x + 15 + 4 * (1 - pat), m.toy.ground - 60);
    m.hand("near", m.path([[0, m.hang("near")], [0.22, behind], [0.34, behind], [0.5, m.body(33, 90)], [0.7, lips], [0.92, lips], [1.36, { x: slot.x, y: slot.y - 9 }, easeOut], [PUSH, dropped, easeIn], [PUSH + 0.14, dropped], [FLAG.grab - 0.02, flag], [FLAG.up + 0.04, flag], [PATS[0] - 0.1, side], [PATS[1] + 0.1, side], [3.66, m.body(32, 96)], [4.06, m.hang("near")]]), { hz: 11, layer: t > 0.36 && t < 3.6 ? 1 : 0 });
    m.hand("far", m.path([[0.34, m.hang("far")], [0.76, m.body(3, 100)], [1, m.body(3, 100)], [1.5, m.body(-12, 120)], [2.7, m.body(-12, 120)], [3.5, m.body(-10, 118)], [4, m.hang("far")]]), { hz: 9, layer: t > 0.5 && t < 3.6 ? 1 : 0 });
    if (t > 0.3 && t < PUSH) m.carry("near", ENVELOPE, { follow: 0, grip: "pinch", scale: track(t, [[0.3, 0.6], [0.64, 1]]) / m.scale });
    m.tell({ flag: k });
    if (m.passed(0.94)) {
      m.sound("smooch", { loudness: 0.45 });
      m.emit("heart", { x: lips.x + m.side * 4, y: lips.y - 10 }, { vx: 20, vy: -44, size: 0.8 });
    }
    // 밀어 넣은 편지가 통 바닥에 떨어진다.
    if (m.passed(PUSH + 0.2)) m.sound("thud", { loudness: 0.25 });
    if (m.passed(FLAG.up - 0.06)) {
      m.sound("tap", { loudness: 0.7 });
      m.haptic("light");
    }
    for (const at of PATS) if (m.passed(at)) m.sound("tap", { loudness: 0.3 });
    if (t < 0.9) m.look({ x: m.stood.x + m.side * 16 * m.scale, y: m.stood.ground - 116 * m.scale }, m.span(0.2, 0.5));
    else m.look({ x: m.toy.x + 4, y: m.toy.ground + SLOT_Y }, m.hold(0.9, 3.6, 0.2, 0.3));
    if (kiss > 0.5) m.shut();
    m.face(t > 1.1 && t < PUSH + 0.1 ? "focus" : t > FLAG.up ? "shy" : t > PUSH ? "smile" : t > 0.4 ? "tender" : undefined);
    m.lens(0.45 * m.hold(0.1, 3.4, 0.6, 0.5), { x: m.stood.x + m.side * 20 * m.scale, y: m.stood.ground - 108 * m.scale });
  },
};
