import type { ICarry, IRoutine } from "@/features/pet/routine";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { FLOAT, RACK, ROD_APART, type TFishingLine } from "@/features/pet/meet/rod";
import { sumOf } from "./pick";
import { rodOf } from "./things";

/** 낚싯대를 잡는 때, 뒤로 젖힌 때, 줄을 놓는 때, 찌가 물에 떨어지는 때 */
const GRAB = 0.52;
const COCKED = 1.3;
const CAST = 1.5;
const PLOP = 1.98;
const NIBBLES = [2.5, 2.86] as const;
/** 찌가 쑥 들어가는 때와 챈 때 */
const BITE = 3.16;
const STRIKE = 3.4;
/** 물고기가 물 밖으로 나오는 때와 눈앞까지 오는 때. 찾은 것은 이때 보여 준다(finds.ts의 revealMs) */
const LEAP = 4.3;
const CAUGHT = 4.8;
const DROP = 6;
const RACKED = 6.72;

/**
 * 낚시. 세워 둔 낚싯대를 집어 뒤로 젖혔다 던지고, 찌를 보며 기다리다가 입질에 채어 올린다.
 * 낚싯대가 양옆에 하나씩 있어서 둘이 마주 보고 낚을 수 있다. 낚싯대는 손에 쥐고, 줄과 찌와 물고기는 놀 것이 낚싯대 끝에 이어서 그린다
 */
export const fishing: IRoutine = {
  seconds: 7.1,
  hit: STRIKE,
  umbrella: "aside",
  onlook: [{ do: "startle", from: LEAP - 0.1, to: CAUGHT + 0.5 }, { do: "clap", from: CAUGHT + 0.5, to: DROP + 0.4 }],
  // 낚아 올리는 도중에 다시 눌러도 물고기를 담고 낚싯대를 내려놓을 때까지 이어서 한다.
  busy: RACKED,
  // 손잡이가 나보다 물 쪽에 놓이게 비켜선다.
  stand: { out: 50, front: 10, apart: ROD_APART + RACK.x - 4 },
  play(m) {
    const { t } = m;
    const side = m.side > 0 ? -1 : 1;
    /** 내 낚싯대를 세운 데에서 잰 자리 */
    const at = (x: number, y: number) => ({ x: m.toy.x + side * (ROD_APART + x), y: m.toy.ground + y });
    const isHeld = t >= GRAB && t < RACKED;
    const grabbing = m.hold(0.06, GRAB + 0.04, GRAB - 0.14, 0.34);
    const cock = m.hold(0.98, COCKED, 0.28, 0.14);
    const sweep = m.hold(COCKED + 0.02, CAST + 0.14, 0.14, 0.4);
    const wait = m.hold(PLOP - 0.1, BITE, 0.3, 0.1);
    const peer = NIBBLES.reduce((sum, at) => sum + m.hold(at + 0.06, at + 0.16, 0.1, 0.16), 0);
    const strike = m.hold(STRIKE - 0.14, STRIKE + 0.14, 0.14, 0.26);
    const fight = m.hold(STRIKE + 0.06, LEAP - 0.06, 0.14, 0.2);
    // 물고기가 당기면 끌려가고, 그다음에 내가 당긴다.
    const tug = fight * Math.sin((t - STRIKE) * 11);
    const heave = m.hold(LEAP - 0.1, LEAP + 0.14, 0.14, 0.34);
    const admire = m.hold(CAUGHT - 0.1, DROP - 0.3, 0.3, 0.3);
    const pour = m.hold(DROP - 0.2, DROP + 0.16, 0.24, 0.2);
    const racking = m.hold(DROP + 0.3, RACKED + 0.02, 0.34, 0.34);
    const breath = Math.sin(t * 2.3);

    m.pose(
      sumOf(
        [{ crouch: 17, bow: 15, bend: 10, shift: 4, knees: 0.3, tilt: 0.05, headX: 1 }, grabbing],
        [{ turn: 0.75 }, m.hold(0, DROP, 0.24, 0.5)],
        [{ twist: -0.5, shift: -7, lean: -0.05, bend: -5, headY: -1 }, cock],
        [{ twist: 0.35, shift: 7, lean: 0.04, bend: 7, bow: 5, crouch: 5 }, sweep],
        [{ crouch: 4 + 0.8 * breath, bow: 3 + 0.6 * breath, shift: 1.2 * Math.sin(t * 1.4), tilt: 0.03 * Math.sin(t * 1.4) }, wait],
        [{ bow: 4, headX: 3, bend: 3, crouch: 3 }, peer],
        [{ twist: -0.4, shift: -9, lean: -0.1, bend: -4, crouch: 9, headY: -1 }, strike],
        [{ shift: -6 + 3 * tug, lean: -0.08 + 0.035 * tug, bend: -2 + 3 * tug, crouch: 10 + 3 * tug, bow: 4, knees: 0.4, twist: -0.15 }, fight],
        [{ shift: -6, lean: -0.07, rise: 4, twist: -0.25, headY: -1 }, heave],
        [{ tilt: 0.06, rise: 1.5, turn: -0.35, headY: -0.5 }, admire],
        [{ bend: 5, bow: 7, shift: 4, tilt: 0.04 }, pour],
        [{ crouch: 17, bow: 15, bend: 10, shift: 4, knees: 0.3, turn: 0.5 }, racking],
      ),
      t > BITE && t < LEAP + 0.3 ? 9 : 7,
    );
    // 던질 때 앞발을 내디디고, 챌 때 뒷발로 버틴다.
    const forward = track(t, [[COCKED - 0.04, 0], [CAST, 1], [STRIKE - 0.1, 1], [STRIKE + 0.12, 0]]);
    m.step("near", { x: 8 * forward, y: 5 * (m.hold(COCKED + 0.02, COCKED + 0.1, 0.06, 0.08) + m.hold(STRIKE - 0.08, STRIKE, 0.06, 0.08)) });
    const braced = track(t, [[STRIKE, 0], [STRIKE + 0.18, 1], [CAUGHT, 1], [CAUGHT + 0.3, 0]]);
    m.step("far", { x: -9 * braced, y: 4 * (m.hold(STRIKE + 0.02, STRIKE + 0.1, 0.06, 0.08) + m.hold(CAUGHT + 0.08, CAUGHT + 0.16, 0.08, 0.1)) });

    /** 낚싯대가 물 쪽으로 기운 각과 휜 정도 */
    const lean =
      track(t, [[GRAB, RACK.lean], [0.95, 0.22], [1.02, 0.18], [COCKED, -0.72, easeOut], [CAST + 0.02, 0.86, easeIn], [PLOP, 0.66], [BITE, 0.66], [STRIKE - 0.08, 0.74], [STRIKE + 0.1, -0.08, easeOut], [LEAP - 0.06, 0.12], [LEAP + 0.16, -0.16, easeOut], [CAUGHT, 0.24], [DROP - 0.3, 0.28], [DROP, 0.5], [DROP + 0.2, 0.46], [RACKED - 0.04, RACK.lean]]) +
      0.02 * breath * wait +
      0.11 * tug;
    const bend =
      track(t, [[COCKED - 0.1, 0], [COCKED + 0.08, 1.6], [CAST - 0.02, 1], [CAST + 0.08, -1.2], [CAST + 0.22, 0.5], [PLOP, 0], [BITE, 0], [BITE + 0.06, 0.8], [STRIKE, 2.2], [STRIKE + 0.12, 3], [LEAP, 2.8], [LEAP + 0.2, 1.4], [CAUGHT, 0.8], [DROP - 0.04, 0.8], [DROP + 0.06, -0.5], [DROP + 0.2, 0]]) +
      0.6 * tug +
      0.4 * NIBBLES.reduce((sum, at) => sum + m.hold(at, at + 0.05, 0.05, 0.08), 0);
    const rod = rodOf(bend);
    const how = { angle: lean, follow: 0, scale: 1 / m.scale } satisfies ICarry;

    const rack = m.spot(at(RACK.x, RACK.y).x, at(RACK.x, RACK.y).y);
    const chest = m.body(17, 100);
    const settled = m.body(22, 108 + 0.8 * breath);
    const held = m.body(19 + 2 * tug, 98 + 2 * tug);
    const show = m.body(19, 112);
    m.hand(
      "near",
      m.path([[0.04, m.hang("near")], [0.3, m.body(34, 122)], [GRAB - 0.03, rack, easeOut], [GRAB + 0.05, rack], [0.98, chest], [COCKED, m.body(3, 82)], [CAST + 0.02, m.body(34, 84), easeIn], [PLOP, settled], [BITE + 0.06, settled], [STRIKE + 0.1, m.body(13, 84), easeOut], [STRIKE + 0.3, held], [LEAP - 0.04, held], [LEAP + 0.16, m.body(12, 82), easeOut], [CAUGHT, show], [DROP - 0.3, show], [DROP, m.body(26, 108)], [DROP + 0.2, m.body(26, 108)], [RACKED - 0.04, rack], [RACKED + 0.04, rack], [7.06, m.hang("near")]]),
      { hz: 12, layer: isHeld ? 1 : 0 },
    );
    const palm = m.palm("near");
    // 반대쪽 손은 손잡이 끝을 쥐고, 물고기와 겨룰 때는 릴을 감는다.
    const butt = RACK.butt / m.scale;
    const spin = (t - STRIKE) * 15;
    const end = { x: palm.x - m.side * Math.sin(lean) * butt, y: palm.y + Math.cos(lean) * butt };
    const reel = { x: palm.x - m.side * (5 + 3.5 * Math.cos(spin)), y: palm.y + 6 + 3.5 * Math.sin(spin) };
    const cheer = m.hold(CAUGHT + 0.1, DROP - 0.5, 0.24, 0.24);
    const pumped = 4 * cheer * Math.abs(Math.sin((t - CAUGHT) * 7));
    m.hand(
      "far",
      m.path([[0.5, m.hang("far")], [0.94, end], [STRIKE + 0.16, end], [STRIKE + 0.3, reel], [LEAP - 0.08, reel], [LEAP + 0.08, end], [CAUGHT - 0.04, end], [CAUGHT + 0.12, m.body(-40, 96)], [CAUGHT + 0.34, m.body(-31, 46 - pumped)], [DROP - 0.54, m.body(-31, 48 - pumped)], [DROP - 0.4, m.body(-43, 66)], [DROP - 0.24, m.body(-38, 104)], [DROP - 0.04, end], [DROP + 0.28, end], [RACKED - 0.1, m.body(-16, 118)], [7.06, m.hang("far")]]),
      { hz: 12, layer: (t > 0.8 && t < CAUGHT + 0.1) || (t > DROP - 0.3 && t < DROP + 0.4) ? 2 : 0, elbow: t > CAUGHT - 0.04 && t < DROP - 0.1 ? 0.3 + 0.65 * cheer : undefined },
    );

    if (isHeld) {
      m.carry("near", rod.art, { ...how, grip: "wrap" });
      const float = at(FLOAT.x, FLOAT.y);
      // 줄 끝이 낚싯대에 매달려 있는 0에서 물에 떠 있는 1까지.
      const afloat = track(t, [[GRAB, 1], [0.84, 0], [CAST - 0.02, 0], [PLOP, 1, easeOut], [LEAP, 1], [CAUGHT - 0.1, 0], [DROP + 0.26, 0], [RACKED - 0.02, 1]]);
      const arc = 40 * Math.sin(Math.PI * clamp((t - CAST) / (PLOP - CAST), 0, 1)) + 34 * Math.sin(Math.PI * clamp((t - LEAP) / (CAUGHT - 0.1 - LEAP), 0, 1)) + 16 * Math.sin(Math.PI * clamp((t - DROP - 0.26) / (RACKED - DROP - 0.28), 0, 1));
      const swing = t < LEAP ? 0.9 * cock - 0.9 * m.hold(COCKED + 0.02, CAST, 0.1, 0.2) : 0.32 * Math.exp(-(t - CAUGHT + 0.1) * 1.7) * Math.sin((t - CAUGHT + 0.1) * 6.4) * (t > CAUGHT - 0.1 ? 1 : 0);
      const isHooked = t >= BITE + 0.1 && t < DROP;
      m.tell({
        side,
        tint: m.value,
        tip: m.held("near", rod.tip, how),
        length: track(t, [[GRAB, 30], [LEAP, 30], [CAUGHT - 0.1, 76], [DROP - 0.3, 78], [DROP, 96], [DROP + 0.24, 30]]),
        swing: side * swing,
        x: float.x + (t > STRIKE ? side * 15 * tug : 0),
        y: float.y,
        afloat,
        arc,
        sink: 4 * NIBBLES.reduce((sum, at) => sum + m.hold(at, at + 0.05, 0.05, 0.08), 0) + 20 * m.hold(BITE, LEAP, 0.07, 0.05),
        slack: track(t, [[PLOP - 0.1, 0], [PLOP + 0.1, 16], [BITE, 14], [BITE + 0.1, 0], [DROP, 0]]),
        struck: t >= STRIKE ? 1 : 0,
        hooked: isHooked ? 1 : 0,
        poured: t >= DROP ? t - DROP : -1,
      } satisfies TFishingLine);
    }

    if (m.passed(GRAB)) m.sound("tap", { loudness: 0.5 });
    if (m.passed(CAST - 0.08)) m.sound("whisk", { loudness: 0.7 });
    if (m.passed(PLOP)) m.sound("splash", { loudness: 0.35 });
    for (const at of NIBBLES) if (m.passed(at)) m.sound("tap", { loudness: 0.3 });
    if (m.passed(BITE)) {
      m.emit("surprise", m.body(-6, -2), { vy: -30, size: 0.9 });
      m.haptic("light");
    }
    if (t > STRIKE + 0.2 && t < LEAP - 0.1 && m.every(0.13)) m.sound("tap", { loudness: 0.18 });
    for (const at of [STRIKE + 0.3, STRIKE + 0.62]) if (m.passed(at)) m.haptic("soft");
    if (m.passed(STRIKE + 0.4)) m.emit("sweat", m.body(-20, 20), { vx: -16, vy: -16, size: 0.7 });
    if (m.passed(LEAP)) m.sound("splash", { loudness: 0.7 });
    if (m.passed(CAUGHT)) m.emit("star", m.body(-26, 34), { vx: -20, vy: -56, size: 0.9 });
    if (m.passed(CAUGHT + 0.5)) m.emit("heart", m.body(-22, 22), { vx: -12, vy: -46, size: 0.8 });
    if (m.passed(DROP + 0.2)) m.sound("splash", { loudness: 0.4 });
    if (m.passed(RACKED)) m.sound("tap", { loudness: 0.4 });

    const face = { x: m.stood.x, y: m.stood.ground - 178 * m.scale };
    if (t < GRAB + 0.1 || t > DROP + 0.3) m.look(at(20, -20), t < 1 ? m.span(0, 0.2) : 1 - m.span(6.7, 7));
    else if (t < CAUGHT - 0.2) m.look(at(FLOAT.x, FLOAT.y));
    else m.look({ x: face.x + m.side * 70 * m.scale, y: face.y + 20 * m.scale }, 1.5);
    m.face(t > BITE && t < STRIKE ? "surprised" : t >= STRIKE && t < LEAP + 0.1 ? "wince" : t > LEAP + 0.2 && t < DROP + 0.5 ? "happy" : t > PLOP && t < BITE ? "focus" : undefined);
    // 건너편에서 상대가 같이 낚으면 둘 다 보이게 물러나 가운데를 비춘다.
    const partner = m.mate(0, 211);
    const across = m.spot(m.toy.x - side * (ROD_APART + 50), m.stood.ground);
    const isPair = !!partner && Math.hypot(partner.x - across.x, partner.y - across.y) < 90;
    const close = m.hold(0.3, 6.2, 0.8, 0.6);
    if (isPair) m.lens(0, { x: m.toy.x, y: m.toy.ground - 62 }, close);
    else m.lens(0.25 * close, at(-6, -62));
  },
};
