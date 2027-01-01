import { HalfEye, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 부두에 내려앉은 재갈매기. 정수리까지 100이고 오른쪽을 본다 */
const K = 0.34;
const LINE = lineOf(K);
const WHITE = "#fdfaf4";
const MANTLE = "#a9b6c9";
const MANTLE_DARK = "#8f9db3";
const TIP = "#4f566b";
const BILL = "#f2bd58";
const LEG = "#e7a79b";

const NECK = [12, -62] as const;
const EYE = { x: 25.4, y: -87, w: 3.1, h: 3.3, iris: "#d9b45c", pupil: [0.58, 0.6], lash: 1.5 } as const;

const Foot = ({ x }: { x: number }) => (
  <>
    <path d={`M${x - 1.8} -32 L${x - 1.5} -2.4 L${x + 1.9} -2.4 L${x + 2} -32 Z`} fill={LEG} />
    <path d={`M${x - 3} 0.6 C${x - 3.6} -2 ${x - 1} -4 ${x + 1.4} -3.8 C${x + 6} -3.4 ${x + 11} -1.4 ${x + 11.6} 0.8 Z`} fill={LEG} />
  </>
);

const parts = partsOf(K, () => ({
  farLeg: [<Foot key="far" x={-4} />, -4, -28],
  nearLeg: [<Foot key="near" x={6} />, 6, -28],
  tail: [<path key="tail" d="M-24 -42 C-36 -40 -48 -34 -55 -28 C-52 -25 -46 -25 -40 -26 C-32 -27 -25 -30 -20 -33 Z" fill={WHITE} />, -24, -36],
  body: [
    <path key="body" d="M6 -75 C0 -66 -10 -58 -24 -50 C-34 -44 -38 -36 -32 -31 C-22 -23 0 -21 13 -27 C25 -33 31 -46 29 -58 C28 -66 26 -72 24 -78 Z" fill={WHITE} />,
    0,
    -28,
  ],
  /** 접은 날개. 쓰다듬으면 살짝 들썩인다 */
  wing: [
    <g key="wing">
      <path d="M-34 -36 C-44 -34 -54 -33 -62 -35 C-54 -39 -46 -44 -36 -47 Z" fill={TIP} />
      <path d="M-50 -38.4 l4 1.4 M-44 -41 l4 1.6" fill="none" stroke={WHITE} strokeWidth={1.8} />
      <path d="M8 -58 C0 -63 -12 -60 -24 -53 C-34 -47 -42 -41 -45 -36 C-32 -31 -12 -29 2 -35 C12 -40 15 -51 8 -58 Z" fill={MANTLE} />
      <path d="M-30 -37 C-18 -33.6 -6 -35 3 -41 M-24 -43 C-15 -40 -6 -41.6 1 -46.4" fill="none" stroke={MANTLE_DARK} strokeWidth={1.9} />
    </g>,
    4,
    -52,
  ],
  /** 펼친 날개. 기지개를 켤 때 위로 든다 */
  spread: [
    <g key="spread">
      <path d="M8 -56 C2 -72 -14 -88 -36 -98 C-46 -102 -58 -102 -64 -98 C-60 -94 -54 -92 -50 -90 C-52 -88 -50 -85 -46 -84 C-46 -80 -42 -77 -37 -76 C-36 -71 -30 -67 -25 -66 C-22 -58 -14 -50 -2 -46 Z" fill={MANTLE} />
      <path d="M-43 -99.6 C-50 -101.6 -58 -101.6 -64 -98 C-60 -94 -54 -92 -50 -90 C-51 -88.6 -50.4 -87 -49 -85.8 C-45 -89 -42.6 -94 -43 -99.6 Z" fill={TIP} stroke="none" />
      <path d="M-50 -90 C-42 -87 -36 -84 -30 -80 M-46 -84 C-38 -81 -32 -78 -27 -74 M-37 -76 C-30 -74 -24 -70 -19 -66" fill="none" stroke={MANTLE_DARK} strokeWidth={1.7} />
    </g>,
    6,
    -52,
  ],
  head: [
    <g key="head">
      <path d="M4 -62 C3 -74 6 -90 13 -96 C20 -101.6 31 -99 34.4 -91 C36.6 -85 35 -79 31 -75 C29 -70 30 -64 29 -56 C22 -50 10 -52 4 -62 Z" fill={WHITE} stroke="none" />
      <path d="M4 -64 C3.4 -76 6 -90 13 -96 C20 -101.6 31 -99 34.4 -91 C36.6 -85 35 -79 31 -75 C29.4 -71 29.6 -66 29.4 -60" fill="none" strokeWidth={LINE} />
    </g>,
    ...NECK,
  ],
  beak: [
    <g key="beak">
      <path d="M33.4 -90 C39 -90.6 47 -88.8 50.6 -84.6 C51.8 -82.6 51.4 -80.8 50 -80 C48.6 -81.8 46 -82.6 42 -82.6 L33.6 -82.6 Z" fill={BILL} />
      <path d="M33.6 -82.8 L46.6 -82.4 C46.4 -80 44 -78.8 40.6 -78.8 C37.6 -78.8 34.8 -79.4 32.6 -80 Z" fill={BILL} />
      <path d="M43.4 -80.8 h0.01" fill="none" stroke="#dc6f5c" strokeWidth={2.7} />
    </g>,
    33,
    -83,
  ],
  gape: [
    <g key="gape">
      <path d="M33.4 -88 L46 -82 L33.6 -78 Z" fill="#c4594f" stroke="none" />
      <path d="M33 -91 C39 -93 47 -93 51 -90 C52.6 -88.4 52.4 -86.6 51.2 -85.6 C49.4 -87 47 -87 43 -86 L33.6 -84 Z" fill={BILL} />
      <path d="M33.4 -81.6 L45.4 -77 C44.6 -74.8 42 -74.2 38.6 -75 C35.8 -75.8 33.6 -77.2 32 -78.6 Z" fill={BILL} />
    </g>,
    33,
    -83,
  ],
  open: [<OpenEye key="open" {...EYE} />, EYE.x, EYE.y],
  half: [<HalfEye key="half" {...EYE} lid={WHITE} />, EYE.x, EYE.y],
  shut: [<ShutEye key="shut" {...EYE} bulge={0.8} />, EYE.x, EYE.y],
}), ["farLeg", "nearLeg", "tail", "body", "wing", "head", "beak", "open"]);

const HIP = [0, -28] as const;
/** 쓰다듬으면 이만큼 몸을 낮춘다 */
const LOW = 2.6;
const bodyOf = (m: IMood): IJoint => ({ turn: -0.1 * m.doing("call") + 0.05 * m.doing("peer"), y: LOW * m.pet });
const headOf = (m: IMood): IJoint => {
  const [call, preen] = [m.doing("call"), m.doing("preen")];
  // 새는 고개를 끊어서 돌린다.
  const tilt = Math.round(Math.sin(m.time * 0.8) * 1.4) * 0.05 * (1 - m.pet);
  const nibble = Math.sin(m.since("preen") * 13) * preen;
  return { turn: tilt - 0.36 * call + 0.3 * m.doing("peer") + 0.52 * preen + nibble * 0.05 - 0.16 * m.pet + m.rub * 0.05, y: 3.4 * m.pet - call * 1.6 + preen * 3, x: m.look * 1.2 - preen * 2 };
};

export const GULL: ICritter = {
  k: K,
  still: parts.still,
  tall: 100,
  span: [-62, 52],
  shadow: [0, 24],
  touch: { head: [18, -96], back: [-14, -56] },
  mind: {
    idles: [
      { name: "call", seconds: 1.9 },
      { name: "stretch", seconds: 2.4 },
      { name: "preen", seconds: 3 },
      { name: "peer", seconds: 2 },
    ],
    breath: 2.2,
  },
  limbs: m => ({ head: [[HIP, bodyOf(m)], [NECK, headOf(m)]], back: [[HIP, bodyOf(m)]] }),
  draw(pen, m) {
    const p = parts();
    const call = m.doing("call");
    const stretch = m.doing("stretch");
    const preen = m.doing("preen");
    const breath = 1 + m.breath * 0.01;
    const low = LOW * m.pet;
    if (stretch > 0.1) pen.put(p.spread, { x: 9, y: low, turn: 0.2 - 0.5 * (1 - stretch) + Math.sin(m.since("stretch") * 9 - 0.5) * 0.05 * stretch, sx: 0.5 + 0.42 * stretch, sy: 0.3 + 0.66 * stretch });
    pen.put(p.farLeg);
    pen.put(p.nearLeg);
    pen.join(HIP, bodyOf(m), () => {
      pen.put(p.tail, { turn: Math.sin(m.time * 15) * (0.1 * m.glad * m.pet + 0.06 * m.doing("preen")) });
      pen.put(p.body, { sy: breath });
      // 날개는 기지개를 켤 때만 펴진다. 접은 날개와 바꿔 그리는 순간이 튀지 않게 작게 접은 채로 바꾼다.
      if (stretch > 0.1) pen.put(p.spread, { turn: -0.5 * (1 - stretch) + Math.sin(m.since("stretch") * 9) * 0.05 * stretch, sx: 0.55 + 0.45 * stretch, sy: 0.3 + 0.7 * stretch });
      else pen.put(p.wing, { turn: 0.05 * m.pet + Math.sin(m.time * 13) * 0.02 * m.pet, y: m.breath * -0.3 });
      pen.join(NECK, headOf(m), () => {
        pen.put(p.head);
        pen.put(call > 0.35 && Math.sin(m.since("call") * 17) > -0.35 ? p.gape : p.beak);
        const lid = Math.max(m.lid, call * 0.4, preen * 0.8);
        pen.put(lid > 0.66 ? p.shut : lid > 0.3 ? p.half : p.open);
      });
    });
  },
};
