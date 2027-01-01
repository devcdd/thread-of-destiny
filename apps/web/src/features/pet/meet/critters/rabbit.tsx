import { BLUSH, HalfEye, NOSE, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 웅크리고 앉은 토끼. 귀 끝까지 100이고 몸은 오른쪽을 보며 얼굴은 이쪽으로 돌렸다 */
const K = 0.315;
const LINE = lineOf(K);
const FUR = "#f6eadb";
const PATCH = "#d3ac88";
const WHITE = "#fffaf3";
const EAR = "#eeb1aa";

const NECK = [17, -42] as const;
const EYES = [7.4, 31] as const;
const EYE = { y: -55, w: 3.7, h: 4.5, iris: "#8a5a48", pupil: [0.66, 0.7], lash: 1.7 } as const;

const parts = partsOf(K, () => ({
  tail: [<path key="tail" d="M-40 -24 C-47 -26 -53 -20 -51 -13 C-50 -6 -42 -4 -37 -8 Z" fill={WHITE} />, -38, -14],
  body: [
    <g key="body">
      <path d="M26 -2 C33 -14 33 -30 26 -41 C20 -50 8 -53 -4 -52 C-24 -51 -40 -38 -43 -21 C-44.6 -9 -41 -1 -32 0 L20 0 Z" fill={FUR} />
      <path d="M-43 -21 C-40 -38 -24 -51 -4 -52 C2 -52.4 8 -51.8 13 -50 C8 -42 -2 -38 -12 -37 C-24 -35.6 -34 -30 -43 -21 Z" fill={PATCH} stroke="none" />
      <path d="M-43 -21 C-40 -38 -24 -51 -4 -52 C2 -52.4 8 -51.8 13 -50" fill="none" strokeWidth={LINE} />
      <path d="M31 -24 C27 -16 20 -12 13 -13 C18 -6 24 -2 28.4 -6 C31 -11 32 -17 31 -24 Z" fill={WHITE} stroke="none" />
    </g>,
    -6,
    0,
  ],
  haunch: [
    <g key="haunch">
      <path d="M-34 -1 C-41 -13 -36 -32 -20 -34 C-5 -35.6 4 -24 1 -12 C0 -5 -5 0 -12 0.4 Z" fill={FUR} />
      <path d="M-29 1 C-33 -1 -32 -7 -25 -7.6 C-15 -8.6 -2 -8 1 -4 C2.6 -0.6 0 1 -5 1 Z" fill={WHITE} />
      <path d="M-4.6 1 C-4.2 -0.6 -4.4 -2 -5.4 -3.2 M-0.6 0.6 C-0.2 -0.8 -0.6 -2.2 -1.4 -3.2" fill="none" strokeWidth={LINE * 0.8} />
    </g>,
    -18,
    0,
  ],
  paws: [
    <g key="paws">
      <path d="M17 -22 C17 -14 17.4 -8 18 -5 L26 -5 C28 -12 29 -18 28.6 -24 Z" fill={FUR} stroke="none" />
      <path d="M16.6 -17 C16.8 -12 17.4 -8 18 -5 M26.4 -5 C28 -10 29 -15 29.4 -19" fill="none" strokeWidth={LINE} />
      <path d="M17.4 -6.6 C15.4 -2 16.6 1 21 1 L29 1 C33.6 1 33.6 -3.6 29.6 -5.4 C25.6 -7.4 20.6 -7.6 17.4 -6.6 Z" fill={WHITE} />
      <path d="M25.6 1 C26 -0.4 25.8 -1.8 25 -2.8 M29.4 0.8 C29.6 -0.4 29.4 -1.6 28.6 -2.6" fill="none" strokeWidth={LINE * 0.8} />
    </g>,
    22,
    0,
  ],
  /** 세수할 때 얼굴에 대는 두 앞발 */
  wash: [
    <g key="wash">
      <path d="M7 -22 C3.6 -28 4.6 -37 9.4 -40.6 C13.6 -43.4 18 -40 17 -34.6 C16 -29.6 15 -25 15.6 -20 Z" fill={WHITE} />
      <path d="M31.4 -22 C34.8 -28 33.8 -37 29 -40.6 C24.8 -43.4 20.4 -40 21.4 -34.6 C22.4 -29.6 23.4 -25 22.8 -20 Z" fill={WHITE} />
    </g>,
    19,
    -22,
  ],
  earL: [
    <g key="earL">
      <path d="M7 -61 C-0.4 -70 -3.6 -84 -0.6 -94 C1.4 -101 7.6 -101 10.6 -95 C15 -86 16.4 -74 16 -64 Z" fill={FUR} />
      <path d="M8.6 -66 C3.4 -74 1.2 -84 3 -92 C4 -96 7 -96 8.6 -92 C11.8 -84 13 -75 12.8 -67 Z" fill={EAR} stroke="none" />
    </g>,
    11,
    -64,
  ],
  earR: [
    <g key="earR">
      <path d="M31 -61 C38.4 -70 41.6 -84 38.6 -94 C36.6 -101 30.4 -101 27.4 -95 C23 -86 21.6 -74 22 -64 Z" fill={PATCH} />
      <path d="M29.4 -66 C34.6 -74 36.8 -84 35 -92 C34 -96 31 -96 29.4 -92 C26.2 -84 25 -75 25.2 -67 Z" fill={EAR} stroke="none" />
    </g>,
    26,
    -64,
  ],
  head: [
    <g key="head">
      <path d="M19 -71 C29 -71 35.4 -64.6 36.4 -56 C38.6 -52 39 -47 36 -43.4 C32 -37.6 26 -35.4 19 -35.4 C12 -35.4 6 -37.6 2 -43.4 C-1 -47 -0.6 -52 1.6 -56 C2.6 -64.6 9 -71 19 -71 Z" fill={FUR} />
      <path d="M21.6 -70.8 C29.8 -70 35.4 -64.2 36.4 -56 C37.6 -53.8 38.2 -51.4 38 -49 C32 -46 25.6 -50 24.4 -58 C23.8 -62 23 -67 21.6 -70.8 Z" fill={PATCH} stroke="none" />
      <path d="M21.6 -70.8 C29.8 -70 35.4 -64.2 36.4 -56 C37.6 -53.8 38.2 -51.4 38 -49" fill="none" strokeWidth={LINE} />
    </g>,
    ...NECK,
  ],
  muzzle: [
    <g key="muzzle">
      <path d="M19 -52 C25 -51.6 28.6 -47 27.6 -42.6 C26.6 -38.4 23 -36.4 19 -36.4 C15 -36.4 11.4 -38.4 10.4 -42.6 C9.4 -47 13 -51.6 19 -52 Z" fill={WHITE} stroke="none" />
      <ellipse cx="5.6" cy="-46" rx="3.3" ry="2" fill={BLUSH} fillOpacity={0.6} stroke="none" />
      <ellipse cx="32.4" cy="-46" rx="3.3" ry="2" fill={BLUSH} fillOpacity={0.6} stroke="none" />
      <path d="M19 -45 V-43 M15 -41.6 C15.8 -39.8 18.4 -40.2 19 -43 C19.6 -40.2 22.2 -39.8 23 -41.6" fill="none" strokeWidth={LINE} />
    </g>,
    ...NECK,
  ],
  nose: [<path key="nose" d="M16.2 -47.6 C17.4 -49 20.6 -49 21.8 -47.6 C21.4 -46 20 -44.8 19 -44.6 C18 -44.8 16.6 -46 16.2 -47.6 Z" fill={NOSE} strokeWidth={LINE * 1.6} />, 19, -45],
  open: [<>{EYES.map(x => <OpenEye key={x} {...EYE} x={x} />)}</>, 19, -55],
  half: [<>{EYES.map((x, i) => <HalfEye key={x} {...EYE} x={x} lid={i ? PATCH : FUR} />)}</>, 19, -55],
  shut: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} bulge={0.7} />)}</>, 19, -55],
}), ["tail", "body", "haunch", "paws", "earL", "earR", "head", "muzzle", "nose", "open"]);

/** 쓰다듬으면 몸을 납작하게 낮추고 귀를 등에 붙인다 */
const lowOf = (m: IMood) => m.pet * 0.85 + m.glad * 0.15;
/** 세수할 때 앞발이 오가는 정도 */
const scrubOf = (m: IMood) => Math.sin(m.since("wash") * 15);
const BODY = [-6, 0] as const;
const bodyOf = (m: IMood): IJoint => {
  const [low, breath] = [lowOf(m), m.breath * 0.014];
  return { sy: 1 - 0.13 * low + breath, sx: 1 + 0.06 * low - breath * 0.5 };
};
const headOf = (m: IMood): IJoint => {
  const [low, wash, sniff, rub] = [lowOf(m), m.doing("wash"), m.doing("sniff"), scrubOf(m)];
  const look = m.look * (1 - wash);
  return {
    x: look * 1.4 + m.side * m.rub * 1.2 + 2 * low,
    y: 9.6 * low - m.breath * 0.4 - sniff * 2.4 + wash * (2.4 + rub * 0.8),
    turn: look * 0.06 + m.side * m.rub * 0.05 + 0.06 * low - 0.1 * sniff + wash * rub * 0.05,
  };
};

export const RABBIT: ICritter = {
  k: K,
  still: parts.still,
  tall: 92,
  span: [-52, 42],
  touch: { head: [19, -70], back: [-10, -51] },
  shadow: [-4, 42],
  mind: {
    idles: [
      { name: "wash", seconds: 2.8 },
      { name: "listen", seconds: 2 },
      { name: "sniff", seconds: 2.2 },
    ],
    breath: 1.5,
    rest: [2.5, 7],
  },
  limbs: m => ({ head: [[NECK, headOf(m)]], back: [[BODY, bodyOf(m)]] }),
  draw(pen, m) {
    const p = parts();
    const wash = m.doing("wash");
    const listen = m.doing("listen");
    const sniff = m.doing("sniff");
    const rub = scrubOf(m);
    const low = lowOf(m);
    const breath = m.breath * 0.014;
    pen.put(p.tail, { turn: Math.sin(m.time * 14) * 0.1 * m.glad, y: 2 * low });
    pen.put(p.body, bodyOf(m));
    pen.put(p.haunch, { sy: 1 - 0.06 * low + breath * 0.6 });
    if (wash < 0.4) pen.put(p.paws, { sy: 1 - 0.1 * low });
    const look = m.look * (1 - wash);
    pen.join(
      NECK,
      headOf(m),
      () => {
        // 평소에는 두 귀가 따로 돌고, 소리를 들을 때는 하나씩 기울인다.
        const swivel = Math.sin(m.time * 0.9) * 0.05;
        const back = -1.24 * low;
        pen.put(p.earL, { turn: back - 0.07 + swivel - 0.32 * listen * Math.max(0, Math.sin(m.since("listen") * 3.4)), sy: 1 - 0.06 * low });
        pen.put(p.earR, { turn: back * 1.02 + 0.07 + swivel * 0.6 + 0.36 * listen * Math.max(0, -Math.sin(m.since("listen") * 3.4)), sy: 1 - 0.06 * low });
        pen.put(p.head);
        const face = { x: look * 3.6 };
        pen.put(p.muzzle, face);
        // 코는 쉬지 않고 씰룩이다가 편해지면 느려진다.
        const twitch = Math.sin(m.time * (sniff > 0.3 ? 34 : 24)) * (0.45 + 0.55 * Math.sin(m.time * 1.7)) * (1 - 0.8 * low);
        pen.put(p.nose, { x: face.x, y: twitch * 0.7, sx: 1 - twitch * 0.07 });
        const lid = Math.max(m.lid, wash, m.glad * 1.3 - 0.5);
        pen.put(lid > 0.72 ? p.shut : lid > 0.3 ? p.half : p.open, face);
      },
    );
    if (wash >= 0.4) pen.put(p.wash, { y: (1 - wash) * 14 - rub * 2.6, x: 0.6 });
  },
};
