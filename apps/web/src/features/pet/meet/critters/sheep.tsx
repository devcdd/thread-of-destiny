import { BLUSH, fluffOf, HalfEye, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 서 있는 양. 머리 꼭대기까지 100이고 몸은 오른쪽을 보며 얼굴은 이쪽으로 돌렸다 */
const K = 0.56;
const LINE = lineOf(K);
const WOOL = "#fbf3e6";
const CURL = "#d9c8b6";
const SKIN = "#eccdb6";
const SKIN_FAR = "#dbb8a2";
const HOOF = "#7c6157";
const EAR = "#e6aaa0";

/** 목이 몸에서 나오는 자리와 머리가 목에 달린 자리 */
const WITHERS = [22, -56] as const;
const POLL = [40, -84] as const;
const EYES = [32.6, 47.4] as const;
const EYE = { y: -80, w: 2.5, h: 2.9, iris: "#a8794e", pupil: [0.7, 0.62], lash: 1.05 } as const;

/** 앞으로 곧게 선 다리 하나. x는 다리 가운데다 */
const Leg = ({ x, top, skin, bend }: { x: number; top: number; skin: string; bend: number }) => (
  <>
    <path d={`M${x - 4.6} ${top} C${x - 4 + bend} ${top * 0.66} ${x - 3.4 + bend} ${top * 0.42} ${x - 3.1} -5 L${x + 3.1} -5 C${x + 3 + bend} ${top * 0.42} ${x + 4.2 + bend} ${top * 0.66} ${x + 4.8} ${top} Z`} fill={skin} />
    <path d={`M${x - 3.3} -6.4 L${x - 4.2} 0.2 L${x + 4.4} 0.2 L${x + 3.3} -6.4 Z`} fill={HOOF} />
    <path d={`M${x + 0.2} -4.6 V0.2`} fill="none" strokeWidth={LINE * 0.8} />
  </>
);

const parts = partsOf(K, () => ({
  farLegs: [
    <g key="far">
      <Leg x={-21} top={-34} skin={SKIN_FAR} bend={-1.6} />
      <Leg x={24} top={-36} skin={SKIN_FAR} bend={0.6} />
    </g>,
  ],
  nearLegs: [
    <g key="near">
      <Leg x={-33} top={-34} skin={SKIN} bend={-2} />
      <Leg x={12} top={-34} skin={SKIN} bend={0.6} />
    </g>,
  ],
  tail: [<path key="tail" d={fluffOf(-47, -46, 5, 9.6, 7, 0.16, 0.4)} fill={WOOL} />, -44, -54],
  body: [
    <g key="body">
      <path d={fluffOf(-7, -47, 38, 24.5, 15, 0.13, 0.2)} fill={WOOL} />
      <path
        d="M-30 -60 C-26 -64 -20 -61 -22 -56.6 C-23.4 -54 -27 -55 -26.4 -57.4 M-9 -64.6 C-4.6 -68 1 -64.6 -1.4 -60.6 C-3 -58.4 -6.4 -59.8 -5.4 -62 M-37 -44 C-33 -48 -27 -45 -29 -40.6 C-30.4 -38 -34 -39 -33.4 -41.4 M-16 -45 C-11.6 -49 -5.4 -46 -7.4 -41.4 C-9 -38.8 -12.6 -39.8 -12 -42.4 M4 -48 C8.4 -52 14.6 -49 12.6 -44.4 C11 -41.8 7.4 -42.8 8 -45.4 M-25 -32 C-21 -35.6 -15.4 -33 -17.2 -29 M0 -32 C4 -35.6 9.6 -33 7.8 -29"
        fill="none"
        stroke={CURL}
        strokeWidth={1.7}
      />
    </g>,
    -7,
    -24,
  ],
  neck: [
    <g key="neck">
      <path d="M8 -60 C12 -74 22 -88 34 -92 C44 -92 48 -82 45 -74 C42 -64 41 -56 36 -46 C28 -38 12 -42 8 -60 Z" fill={WOOL} stroke="none" />
      <path d="M13 -66 C14 -72 17 -73 19.6 -77.4 C20 -81 24 -83 27 -86 M44 -71 C45.4 -66 41.6 -64 42 -59.6 C43.6 -55 39 -53 38.4 -49 C38.6 -44.6 33 -43 31 -41.6" fill="none" strokeWidth={LINE} />
      <path d="M20 -62 C24 -66 29.6 -63 27.8 -58.6 C26.4 -56 23 -57 23.4 -59.4 M30 -50 C33 -53 37 -51 36 -47.6" fill="none" stroke={CURL} strokeWidth={1.7} />
    </g>,
    ...WITHERS,
  ],
  earL: [
    <g key="earL">
      <path d="M30 -88 C23 -92.6 14.4 -90.6 11.6 -85.4 C15.6 -80.6 24 -80 30 -83.4 Z" fill={SKIN} />
      <path d="M27 -87 C22 -89.6 17 -88.6 14.6 -85.4 C18.4 -82.8 23.4 -82.8 27 -84.4 Z" fill={EAR} stroke="none" />
    </g>,
    30,
    -86,
  ],
  earR: [
    <g key="earR">
      <path d="M50 -88 C57 -92.6 65.6 -90.6 68.4 -85.4 C64.4 -80.6 56 -80 50 -83.4 Z" fill={SKIN} />
      <path d="M53 -87 C58 -89.6 63 -88.6 65.4 -85.4 C61.6 -82.8 56.6 -82.8 53 -84.4 Z" fill={EAR} stroke="none" />
    </g>,
    50,
    -86,
  ],
  head: [<path key="head" d="M40 -94 C48 -94 53 -89 52.4 -82 C52 -75 49.6 -69 47.6 -63.6 C46 -58.8 44 -57 40 -57 C36 -57 34 -58.8 32.4 -63.6 C30.4 -69 28 -75 27.6 -82 C27 -89 32 -94 40 -94 Z" fill={SKIN} />, ...POLL],
  cap: [
    <g key="cap">
      <path d={fluffOf(40, -92.4, 12.6, 6.8, 9, 0.2, 0.3)} fill={WOOL} />
      <path d="M33.6 -93 C36 -96.4 40.6 -94.6 39.4 -91.4 M43.4 -93 C45.6 -95.8 49 -94 48 -91.4" fill="none" stroke={CURL} strokeWidth={1.5} />
    </g>,
    ...POLL,
  ],
  nose: [
    <g key="nose">
      <ellipse cx="31.6" cy="-73.4" rx="2.9" ry="1.8" fill={BLUSH} fillOpacity={0.6} stroke="none" />
      <ellipse cx="48.4" cy="-73.4" rx="2.9" ry="1.8" fill={BLUSH} fillOpacity={0.6} stroke="none" />
      <path d="M36.2 -66.6 C38 -67.6 42 -67.6 43.8 -66.6 C43.4 -64.4 41.4 -63.4 40 -63 C38.6 -63.4 36.6 -64.4 36.2 -66.6 Z" fill="#d8988e" stroke="none" />
      <path d="M36.4 -66.4 C36.6 -65 37.4 -64.2 38.4 -64.2 M43.6 -66.4 C43.4 -65 42.6 -64.2 41.6 -64.2 M40 -63 V-61.4" fill="none" strokeWidth={LINE} />
    </g>,
    ...POLL,
  ],
  mouth: [<path key="mouth" d="M36.6 -61 C37.8 -59.4 39.4 -59.6 40 -61.2 C40.6 -59.6 42.2 -59.4 43.4 -61" fill="none" strokeWidth={LINE} />, 40, -61],
  open: [<>{EYES.map(x => <OpenEye key={x} {...EYE} x={x} />)}</>, 40, -80],
  half: [<>{EYES.map(x => <HalfEye key={x} {...EYE} x={x} lid={SKIN} />)}</>, 40, -80],
  shut: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} w={2.9} bulge={0.7} />)}</>, 40, -80],
  glad: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} w={3} bulge={-0.9} />)}</>, 40, -80],
}), ["farLegs", "tail", "nearLegs", "body", "neck", "earL", "earR", "head", "nose", "mouth", "open", "cap"]);

const munchOf = (m: IMood) => Math.max(m.doing("graze") > 0.8 ? 1 : 0, m.doing("chew")) * Math.sin(m.time * 11);
/** 풀을 뜯을 때는 목을 땅까지 내리고, 얼굴은 목이 내려간 만큼 되돌려 땅을 본다 */
const DOWN = 1.28;
const neckOf = (m: IMood): IJoint => {
  const graze = m.doing("graze");
  return { y: m.breath * 0.5 + graze * 12, x: m.side * 1.4 * m.pet + graze * 7, turn: graze * DOWN + m.look * (1 - graze) * 0.05 + m.side * 0.05 * m.pet };
};
const headOf = (m: IMood): IJoint => {
  const graze = m.doing("graze");
  return { turn: -graze * DOWN * 0.9 + m.look * (1 - graze) * 0.05 + m.side * (0.2 * m.pet + 0.05 * m.rub) + 0.05 * Math.sin(m.time * 0.5), y: -1.4 * m.pet + munchOf(m) * 0.5 };
};

export const SHEEP: ICritter = {
  k: K,
  still: parts.still,
  node: parts.node,
  tall: 101,
  span: [-54, 69],
  touch: { head: [40, -98], back: [-18, -72] },
  shadow: [-4, 42],
  mind: {
    idles: [
      { name: "graze", seconds: 5.2 },
      { name: "graze", seconds: 3.8 },
      { name: "chew", seconds: 3 },
      { name: "wag", seconds: 1.3 },
    ],
    breath: 3.4,
    rest: [2.5, 7],
  },
  limbs: m => ({ head: [[WITHERS, neckOf(m)], [POLL, headOf(m)]], back: [] }),
  draw(pen, m) {
    const p = parts();
    const graze = m.doing("graze");
    const breath = 1 + m.breath * 0.01;
    const body: IJoint = { sx: 2 - breath, sy: breath };
    pen.put(p.farLegs);
    pen.put(p.tail, { turn: Math.sin(m.time * 1.1) * 0.05 + Math.sin(m.time * 19) * (0.24 * m.doing("wag") + 0.1 * m.glad * m.pet) });
    pen.put(p.nearLegs);
    pen.put(p.body, body);
    const munch = munchOf(m);
    const look = m.look * (1 - graze);
    pen.join(WITHERS, neckOf(m), () => {
      pen.put(p.neck);
      pen.join(POLL, headOf(m), () => {
        // 기분이 좋으면 귀가 뒤로 늘어진다.
        const droop = 0.12 + 0.34 * m.pet + 0.2 * m.glad - 0.16 * m.near * (1 - m.glad);
        const flap = Math.max(0, Math.sin(m.time * 0.71) - 0.9) * 9 * Math.sin(m.time * 21);
        pen.put(p.earL, { turn: -droop + flap * 0.4, x: -look });
        pen.put(p.earR, { turn: droop - flap * 0.3, x: -look });
        pen.put(p.head);
        const face = { x: look * 2.4 };
        pen.put(p.nose, face);
        pen.put(p.mouth, { x: face.x + munch * 0.9, y: Math.abs(munch) * 0.5 });
        pen.put(Math.max(m.pet, m.glad - 0.25) > 0.45 ? p.glad : m.lid > 0.72 ? p.shut : m.lid > 0.3 || graze > 0.7 ? p.half : p.open, face);
        pen.put(p.cap, { x: -look * 0.6 });
      });
    });
  },
};
