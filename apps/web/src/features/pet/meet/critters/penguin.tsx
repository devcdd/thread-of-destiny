import { BLUSH, HalfEye, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 목도리를 두른 젠투펭귄. 정수리까지 100이고 이쪽을 보고 선다 */
const K = 0.52;
const LINE = lineOf(K);
const COAT = "#56628a";
const COAT_LIGHT = "#6d79a2";
const WHITE = "#fdfaf4";
const BILL = "#ee9a5b";
const SCARF = "#dd7467";
const SCARF_DARK = "#c4594f";

const NECK = [0, -69] as const;
const EYES = [-8.2, 8.2] as const;
const EYE = { y: -84.6, w: 2.7, h: 3.2, iris: "#8a5f50", pupil: [0.68, 0.72], lash: 1.05 } as const;

const parts = partsOf(K, () => ({
  tail: [<path key="tail" d="M-5 -6 L0 2.4 L6 -6 Z" fill={COAT} />, 0, -5],
  feet: [
    <g key="feet">
      <path d="M-15 1 C-18.6 0.4 -18 -3.4 -13.6 -4.6 C-10 -6.6 -5.4 -6.4 -4 -3.6 C-2.6 -0.6 -4.4 1 -7.4 1 Z" fill={BILL} />
      <path d="M15 1 C18.6 0.4 18 -3.4 13.6 -4.6 C10 -6.6 5.4 -6.4 4 -3.6 C2.6 -0.6 4.4 1 7.4 1 Z" fill={BILL} />
      <path d="M-13 1 l1 -2.4 M-9 1 l0.6 -2.4 M13 1 l-1 -2.4 M9 1 l-0.6 -2.4" fill="none" strokeWidth={LINE * 0.8} />
    </g>,
  ],
  wingL: [
    <g key="wingL">
      <path d="M-16 -62 C-23 -56 -27 -44 -28 -33 C-28.6 -26 -27 -21 -24.4 -20.6 C-20.6 -21.4 -17 -32 -15 -44 Z" fill={COAT} />
      <path d="M-18 -57 C-22 -50 -24.6 -41 -25.4 -32" fill="none" stroke={COAT_LIGHT} strokeWidth={1.7} />
    </g>,
    -16,
    -59,
  ],
  wingR: [
    <g key="wingR">
      <path d="M16 -62 C23 -56 27 -44 28 -33 C28.6 -26 27 -21 24.4 -20.6 C20.6 -21.4 17 -32 15 -44 Z" fill={COAT} />
      <path d="M18 -57 C22 -50 24.6 -41 25.4 -32" fill="none" stroke={COAT_LIGHT} strokeWidth={1.7} />
    </g>,
    16,
    -59,
  ],
  body: [
    <g key="body">
      <path d="M0 -74 C11 -74 16 -67 19 -56 C23 -42 24 -25 20 -11 C17 -3.6 9 -1.6 0 -1.6 C-9 -1.6 -17 -3.6 -20 -11 C-24 -25 -23 -42 -19 -56 C-16 -67 -11 -74 0 -74 Z" fill={COAT} />
      <path d="M0 -66 C9 -66 13 -58 15 -49 C18.4 -35 18.6 -22 15.6 -11.4 C13 -5 7 -3.4 0 -3.4 C-7 -3.4 -13 -5 -15.6 -11.4 C-18.6 -22 -18.4 -35 -15 -49 C-13 -58 -9 -66 0 -66 Z" fill={WHITE} strokeWidth={LINE * 1.3} />
      <path d="M-4.6 -24 l2.2 2 l2.2 -2 M2.4 -17 l2.2 2 l2.2 -2 M-8.6 -13.6 l2.2 2 l2.2 -2 M5 -31 l2.2 2 l2.2 -2" fill="none" stroke="#d7cfc6" strokeWidth={1} />
    </g>,
    0,
    -2,
  ],
  head: [
    <g key="head">
      <path d="M0 -100.6 C10.6 -100.6 17 -93.4 17 -83.6 C17 -73.6 10 -67 0 -67 C-10 -67 -17 -73.6 -17 -83.6 C-17 -93.4 -10.6 -100.6 0 -100.6 Z" fill={COAT} />
      <path d="M-7 -99 C-9 -95 -9.6 -93 -11 -91 M7 -99 C9 -95 9.6 -93 11 -91" fill="none" stroke={COAT_LIGHT} strokeWidth={1.5} />
    </g>,
    ...NECK,
  ],
  face: [
    <g key="face">
      <path d="M0 -89.6 C-2.4 -93.8 -8 -94.4 -11.6 -91.4 C-15.4 -88 -15 -80.4 -11.6 -76.4 C-8.6 -72.6 -4 -71.4 0 -71.4 C4 -71.4 8.6 -72.6 11.6 -76.4 C15 -80.4 15.4 -88 11.6 -91.4 C8 -94.4 2.4 -93.8 0 -89.6 Z" fill={WHITE} stroke="none" />
      <ellipse cx="-9.8" cy="-78.6" rx="2.9" ry="1.7" fill={BLUSH} fillOpacity={0.65} stroke="none" />
      <ellipse cx="9.8" cy="-78.6" rx="2.9" ry="1.7" fill={BLUSH} fillOpacity={0.65} stroke="none" />
    </g>,
    ...NECK,
  ],
  bill: [<path key="bill" d="M-4.4 -81.4 C-2.8 -84 2.8 -84 4.4 -81.4 C3.4 -78.6 1.4 -76.2 0 -75.6 C-1.4 -76.2 -3.4 -78.6 -4.4 -81.4 Z" fill={BILL} />, 0, -81],
  gape: [<path key="gape" d="M-3.2 -79.6 C-2 -73.6 2 -73.6 3.2 -79.6 Z" fill="#c4594f" />, 0, -80],
  scarf: [
    <g key="scarf">
      <path d="M-16.6 -70.6 C-8 -65.6 8 -65.6 16.6 -70.6 C19 -68 19 -64.6 17 -62.4 C8 -56.6 -8 -56.6 -17 -62.4 C-19 -64.6 -19 -68 -16.6 -70.6 Z" fill={SCARF} />
      <path d="M-9 -66.4 C-9.4 -64 -9 -61.8 -8 -60 M0 -65.6 v5.4 M9 -66.4 C9.4 -64 9 -61.8 8 -60" fill="none" stroke={SCARF_DARK} strokeWidth={1.3} />
    </g>,
    0,
    -64,
  ],
  knot: [
    <g key="knot">
      <path d="M6 -61 C8 -54 8 -48 6.4 -41 L14.6 -42.6 C16.6 -49 16.4 -56 13.6 -62.6 Z" fill={SCARF} />
      <path d="M7.4 -46 C10 -45.6 12.6 -46 15 -47" fill="none" stroke="#f8e6d2" strokeWidth={1.9} />
      <path d="M8 -41.4 l-0.4 2.6 M10.6 -41.8 l0 2.6 M13.4 -42.4 l0.4 2.6" fill="none" strokeWidth={LINE} />
    </g>,
    10,
    -61,
  ],
  open: [<>{EYES.map(x => <OpenEye key={x} {...EYE} x={x} />)}</>, 0, -84],
  half: [<>{EYES.map(x => <HalfEye key={x} {...EYE} x={x} lid={WHITE} />)}</>, 0, -84],
  shut: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} bulge={0.7} />)}</>, 0, -84],
  glad: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} bulge={-0.9} />)}</>, 0, -84],
}), ["tail", "feet", "wingL", "wingR", "body", "head", "face", "bill", "open", "scarf", "knot"]);

const FEET = [0, 0] as const;
/** 뒤뚱거리거나, 쓰다듬는 동안 제자리에서 몸을 좌우로 흔든다 */
const swayOf = (m: IMood) => {
  const waddle = m.doing("waddle") * Math.sin(m.since("waddle") * 7);
  return { turn: waddle * 0.07 + Math.sin(m.time * 7) * 0.035 * m.glad, x: waddle * 1.5 };
};
const shakeOf = (m: IMood) => m.doing("shake") * Math.sin(m.since("shake") * 26);
const headOf = (m: IMood): IJoint => {
  const call = m.doing("call");
  const look = m.look * (1 - call);
  return { x: look + m.side * (1.4 * m.pet + m.rub), y: -m.breath * 0.4 - call * 2.4 - m.pet * 1.4, turn: -swayOf(m).turn * 0.7 + look * 0.06 + m.side * (0.16 * m.pet + 0.05 * m.rub) + shakeOf(m) * 0.13 };
};

export const PENGUIN: ICritter = {
  k: K,
  still: parts.still,
  tall: 101,
  span: [-29, 29],
  touch: { head: [0, -99], back: [0, -60] },
  shadow: [0, 21],
  mind: {
    idles: [
      { name: "flap", seconds: 1.8 },
      { name: "shake", seconds: 1 },
      { name: "call", seconds: 1.6 },
      { name: "waddle", seconds: 2.6 },
    ],
    breath: 2.4,
  },
  limbs: m => ({ head: [[FEET, swayOf(m)], [NECK, headOf(m)]], back: [[FEET, swayOf(m)]] }),
  draw(pen, m) {
    const p = parts();
    const flap = m.doing("flap");
    const call = m.doing("call");
    const sway = swayOf(m).turn;
    // 쓰다듬는 동안에는 날개를 파닥인다.
    const beat = Math.sin(m.time * 17);
    const wing = 0.06 + flap * (0.55 + beat * 0.34) + m.pet * (0.34 + beat * 0.16) + call * 0.4 + Math.max(0, m.breath) * 0.02;
    const tall = 1 + m.breath * 0.008 + flap * 0.02;
    pen.put(p.tail, { turn: Math.sin(m.time * 15) * 0.2 * m.glad });
    pen.put(p.feet);
    pen.join(FEET, swayOf(m), () => {
      pen.put(p.wingL, { turn: wing });
      pen.put(p.wingR, { turn: -wing });
      pen.put(p.body, { sx: 2 - tall, sy: tall });
      const shake = shakeOf(m);
      const look = m.look * (1 - call);
      pen.join(NECK, headOf(m), () => {
        pen.put(p.head);
        const face = { x: look * 3.4 + shake * 2, y: -call * 3 };
        pen.put(p.face, face);
        if (call > 0.3) pen.put(p.gape, { ...face, sy: call * (0.8 + 0.3 * Math.sin(m.since("call") * 18)) });
        pen.put(p.bill, { x: face.x * 1.2, y: face.y - call });
        pen.put(Math.max(m.pet, m.glad - 0.25) > 0.45 ? p.glad : m.lid > 0.72 || call > 0.6 ? p.shut : m.lid > 0.3 ? p.half : p.open, face);
      });
      pen.put(p.scarf, { turn: look * 0.03 });
      pen.put(p.knot, { turn: Math.sin(m.time * 1.7) * 0.05 - sway * 2 + beat * 0.05 * (flap + m.pet) });
    });
  },
};
