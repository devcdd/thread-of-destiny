import { clamp } from "@/features/pet/timing";
import { BLUSH, HalfEye, NOSE, OpenEye, ShutEye } from "./bits";
import type { IMood } from "./mind";
import type { ICritter } from "./types";
import { lineOf, partsOf, type IJoint } from "./puppet";

/** 앉아 있는 치즈 고양이. 귀 끝까지 100이고 가슴이 이쪽을 보고 꼬리가 오른쪽으로 감긴다 */
const K = 0.37;
const LINE = lineOf(K);
const FUR = "#eeb075";
const FUR_LIGHT = "#f5c793";
const STRIPE = "#cf8748";
const WHITE = "#fff8ee";
const EAR = "#eeb3ab";
const IRIS = "#a9b36a";

const NECK = [-3, -62] as const;
const EYES = [
  { x: -11.6, turn: 5 },
  { x: 5.6, turn: -5 },
] as const;
const EYE = { y: -75.4, w: 4.5, h: 4.9, iris: IRIS, pupil: [0.46, 0.72], lash: 1.9 } as const;

const parts = partsOf(K, () => ({
  tail: [
    <g key="tail">
      <path d="M16 -13 C27 -14 41 -12 48 -7 C52 -4 50 0.6 44 1 C32 2.4 20 1.6 12 0 Z" fill={FUR} />
      <path d="M26 -12.6 C28.5 -9 29 -4 27 1 M36 -11.4 C38.5 -8 39 -3.6 37.4 1" fill="none" stroke={STRIPE} strokeWidth={4.4} />
    </g>,
    16,
    -6,
  ],
  tip: [
    <g key="tip">
      <path d="M43 1.2 C37 -2 40 -8.6 46 -9.6 C52.6 -11 55 -16 53 -22 C51.6 -27 57.4 -30.4 61 -26.4 C67.6 -18 64 -3.6 52 0.2 C49 1.2 46 1.6 43 1.2 Z" fill={FUR} />
      <path d="M53.2 -21.4 C51.4 -27 57.4 -30.4 61 -26.4 C63 -23.8 64 -21 63.9 -18 C60 -20.6 57 -21.4 53.2 -21.4 Z" fill={WHITE} />
      <path d="M51 -11 C54.4 -8.4 56.6 -5.4 57.4 -2.4" fill="none" stroke={STRIPE} strokeWidth={4} />
    </g>,
    44,
    -4,
  ],
  body: [
    <g key="body">
      <path d="M-3 -71 C-11 -71 -15 -66 -17 -58 C-20.6 -47 -21 -36 -19 -22 C-18 -12 -17.6 -6 -18 0 L26 0 C34 -1.4 38.4 -10 37.4 -20 C36 -37 25 -49 13 -58 C8 -62 6 -71 -3 -71 Z" fill={FUR} />
      <path d="M13 -56 C14.6 -51 14 -46.6 11.4 -43 M21.6 -48.6 C22.6 -43.4 21.4 -39.4 18.6 -36 M29.4 -39.6 C29.4 -35 27.6 -31.6 24.8 -29" fill="none" stroke={STRIPE} strokeWidth={4.2} />
      <path d="M-14.4 -60 C-17 -49 -16.4 -38 -11.4 -28 C-9 -24 -4.6 -23.4 -1.6 -27 C4.4 -36 6.4 -48 4.6 -60 C-1.6 -57 -8.6 -57 -14.4 -60 Z" fill={WHITE} stroke="none" />
      <path d="M-12.4 -41 l2.4 4.4 l1.4 -3.6 l2.4 5 l1.8 -4.4 l2.2 4" fill="none" stroke="#d9c3ac" strokeWidth={1.5} />
      <path d="M10 -2 C5.6 -14 9.4 -28 20 -29.6 C31 -31 38 -21.6 37.4 -11.4 C37 -4.4 33 0 26 0 L12 0.2 Z" fill={FUR} />
      <path d="M33.4 -20 C30.4 -19.4 28.4 -17.6 27.4 -15 M35.6 -12.4 C32.4 -12.6 30.2 -11.4 28.8 -9" fill="none" stroke={STRIPE} strokeWidth={3.8} />
      <path d="M14.4 0.6 C11 -0.4 11 -6.4 16 -7.2 C22 -8 28.4 -6.4 28.4 -2.6 C28.4 0.4 25 0.8 21 0.8 Z" fill={WHITE} />
    </g>,
    6,
    0,
  ],
  legs: [
    <g key="legs">
      <path d="M-2 -38 C1 -22 1.4 -12 0.4 -5 L10.6 -4.6 C12.4 -16 12.6 -26 9.6 -38 Z" fill={FUR} stroke="none" />
      <path d="M-0.2 -27 C1.2 -19 1.2 -11 0.4 -5 M10.6 -4.6 C12 -14 12.6 -23 11 -31" fill="none" strokeWidth={LINE} />
      <path d="M2.4 -24 C5.6 -23 8.6 -23 11.4 -24.4 M2.4 -16.4 C5.4 -15.6 8.4 -15.6 11.2 -16.8" fill="none" stroke={STRIPE} strokeWidth={2.8} />
      <path d="M-0.6 -7.4 C-2.2 -2.4 -1.4 1 3 1 L9 1 C13 1 13.4 -3 11.2 -7.4 C7.4 -9 3 -9 -0.6 -7.4 Z" fill={WHITE} />
      <path d="M3.4 1 v-3.2 M7.4 1 v-3.2" fill="none" strokeWidth={1} />
      <path d="M-20.4 -44 C-20.2 -28 -17.8 -13 -17 -5 L-6.4 -5 C-5 -14 -4.4 -23 -6 -31 C-9 -34 -14 -40 -16 -48 Z" fill={FUR} stroke="none" />
      <path d="M-20.3 -36 C-19.8 -25 -17.8 -13 -17 -5 M-6.4 -5 C-5 -14 -4.6 -22 -5.8 -29" fill="none" strokeWidth={LINE} />
      <path d="M-18 -24 C-15 -23 -12 -23 -9 -24 M-17.4 -16.4 C-14.4 -15.4 -11.4 -15.4 -8.6 -16.4" fill="none" stroke={STRIPE} strokeWidth={2.8} />
      <path d="M-17.8 -7.4 C-20 -2.4 -19.4 1.4 -14.6 1.4 L-8.6 1.4 C-4.4 1.4 -3.8 -3 -5.8 -7.4 C-9.6 -9 -14 -9 -17.8 -7.4 Z" fill={WHITE} />
      <path d="M-14 1.4 v-3.4 M-10 1.4 v-3.4" fill="none" strokeWidth={1} />
    </g>,
    -3,
    0,
  ],
  /** 세수할 때 드는 앞발 */
  paw: [
    <g key="paw">
      <path d="M-18 -42 C-25 -36 -27.6 -42 -25 -50 C-23.4 -55.4 -20.6 -60.6 -17 -62.4 C-11.4 -65 -7.4 -60 -9.6 -54.6 C-11.6 -49.6 -12.6 -46 -12 -40 Z" fill={FUR} />
      <path d="M-20.6 -58.6 C-21.6 -64.6 -16 -69.4 -11.4 -67 C-6.6 -64.4 -7.4 -58 -10.4 -55 C-14 -54.4 -18 -55.6 -20.6 -58.6 Z" fill={WHITE} />
    </g>,
    -16,
    -38,
  ],
  earL: [
    <g key="earL">
      <path d="M-21.4 -78 C-22.4 -86 -21.8 -94 -19.6 -99.4 C-18.8 -101 -17.4 -101 -16.4 -100 C-11.6 -96 -7.6 -91.6 -5 -86.4 Z" fill={FUR} />
      <path d="M-18.8 -82 C-19.4 -88 -19 -93 -18 -96 C-14.4 -93 -11.4 -89.6 -9.2 -86 Z" fill={EAR} stroke="none" />
    </g>,
    -14,
    -84,
  ],
  earR: [
    <g key="earR">
      <path d="M15.4 -78 C16.4 -86 15.8 -94 13.6 -99.4 C12.8 -101 11.4 -101 10.4 -100 C5.6 -96 1.6 -91.6 -1 -86.4 Z" fill={FUR} />
      <path d="M12.8 -82 C13.4 -88 13 -93 12 -96 C8.4 -93 5.4 -89.6 3.2 -86 Z" fill={EAR} stroke="none" />
    </g>,
    8,
    -84,
  ],
  head: [
    <g key="head">
      <path d="M-3 -90.6 C7 -91 15.6 -86 17 -77.4 C18.4 -74 18 -70.6 15.4 -67 C11.6 -61 5 -57.6 -3 -57.6 C-11 -57.6 -17.6 -61 -21.4 -67 C-24 -70.6 -24.4 -74 -23 -77.4 C-21.6 -86 -13 -91 -3 -90.6 Z" fill={FUR} />
      <path d="M-3 -90 v6.6 M-7.8 -89.6 C-7.6 -87 -7.4 -85.4 -6.8 -83.6 M1.8 -89.6 C1.6 -87 1.4 -85.4 0.8 -83.6 M-22.4 -72 C-20 -72 -18.4 -71.6 -17 -70.6 M16.4 -72 C14 -72 12.4 -71.6 11 -70.6 M-20.4 -66.8 C-18.6 -67.6 -17.4 -67.6 -16 -67.2 M14.4 -66.8 C12.6 -67.6 11.4 -67.6 10 -67.2" fill="none" stroke={STRIPE} strokeWidth={2.5} />
    </g>,
    ...NECK,
  ],
  muzzle: [
    <g key="muzzle">
      <path d="M-4.8 -81 C-5.2 -76 -6.4 -72 -10.4 -69.4 C-13.6 -66.6 -12 -60.4 -3 -59.4 C6 -60.4 7.6 -66.6 4.4 -69.4 C0.4 -72 -0.8 -76 -1.2 -81 Z" fill={WHITE} stroke="none" />
      <ellipse cx="-16" cy="-67.4" rx="3.2" ry="1.9" fill={BLUSH} fillOpacity={0.55} stroke="none" />
      <ellipse cx="10" cy="-67.4" rx="3.2" ry="1.9" fill={BLUSH} fillOpacity={0.55} stroke="none" />
      <path d="M-5.2 -70.6 C-4 -71.6 -2 -71.6 -0.8 -70.6 C-1.2 -69 -2.2 -67.8 -3 -67.6 C-3.8 -67.8 -4.8 -69 -5.2 -70.6 Z" fill={NOSE} strokeWidth={1.1} />
      <path d="M-3 -67.6 v1.8 M-7.4 -65.6 C-6.4 -63.6 -3.8 -63.8 -3 -65.8 C-2.2 -63.8 0.4 -63.6 1.4 -65.6" fill="none" strokeWidth={1.1} />
      <path d="M-13 -67 L-25.4 -69.4 M-13 -65 L-25 -63.6 M7 -67 L19.4 -69.4 M7 -65 L19 -63.6" fill="none" stroke="#8d6a58" strokeWidth={0.62} />
    </g>,
    ...NECK,
  ],
  open: [<>{EYES.map(at => <OpenEye key={at.x} {...EYE} {...at} />)}</>, -3, -75.4],
  half: [<>{EYES.map(at => <HalfEye key={at.x} {...EYE} {...at} lid={FUR_LIGHT} />)}</>, -3, -75.4],
  shut: [<>{EYES.map(at => <ShutEye key={at.x} {...EYE} {...at} bulge={0.55} />)}</>, -3, -75.4],
  glad: [<>{EYES.map(at => <ShutEye key={at.x} {...EYE} {...at} y={-74.4} bulge={-0.8} />)}</>, -3, -75.4],
  tongue: [<path key="tongue" d="M-4.8 -64.6 C-5 -60.8 -1 -60.8 -1.2 -64.6 Z" fill="#ec9a9a" strokeWidth={0.9} />, -3, -65],
}), ["tip", "tail", "body", "legs", "earL", "earR", "head", "muzzle", "open"]);

/** 손이 닿으면 머리를 손 쪽으로 밀어 올리고 비빈다 */
const headOf = (m: IMood): IJoint => {
  const wash = m.doing("wash");
  const lick = Math.sin(m.since("wash") * 8.4);
  const look = m.look * (1 - wash);
  return {
    x: look * 1.6 + m.side * (2.6 * m.pet + m.rub * 1.8) - wash * 2,
    y: -m.breath * 0.5 - 3.6 * m.pet - Math.abs(m.rub) * 0.8 + wash * (4 + lick * 1.3),
    turn: look * 0.07 + m.side * (0.16 * m.pet + m.rub * 0.07) - wash * (0.16 + lick * 0.05) + m.doing("gaze") * 0.2,
  };
};

export const CAT: ICritter = {
  k: K,
  still: parts.still,
  tall: 100,
  span: [-26, 66],
  touch: { head: [-3, -92], back: [22, -50] },
  shadow: [5, 31],
  mind: {
    idles: [
      { name: "wash", seconds: 3.6 },
      { name: "gaze", seconds: 2.4 },
      { name: "flick", seconds: 0.9 },
    ],
    breath: 3,
  },
  limbs: m => ({ head: [[NECK, headOf(m)]], back: [] }),
  draw(pen, m) {
    const p = parts();
    const wash = m.doing("wash");
    const lick = Math.sin(m.since("wash") * 8.4);
    // 꼬리 끝은 느리게 말렸다 펴지다가 가끔 탁 친다. 쓰다듬으면 꼬리를 들어 천천히 흔든다.
    const sweep = Math.sin(m.time * 1.3) * 0.5 + Math.sin(m.time * 0.47) * 0.5;
    const flick = m.doing("flick") * Math.sin(m.since("flick") * 15);
    pen.join([44, -4], { turn: -0.1 * sweep - 0.2 * m.glad }, () => {
      pen.put(p.tip, { turn: 0.16 * sweep + 0.34 * flick - 0.36 * m.glad + Math.sin(m.time * 3.2) * 0.14 * m.glad });
    });
    pen.put(p.tail, { turn: -0.02 * sweep });
    const breath = 1 + m.breath * 0.011;
    pen.put(p.body, { sx: 2 - breath, sy: breath });
    pen.put(p.legs, { sy: 1 + (breath - 1) * 0.5 });
    const look = m.look * (1 - wash);
    const push = m.pet;
    pen.join(
      NECK,
      headOf(m),
      () => {
        // 귀는 가끔 쫑긋하고, 쓰다듬으면 옆으로 눕는다.
        const twitch = Math.max(0, Math.sin(m.time * 0.83) - 0.93) * 14 * Math.sin(m.time * 26);
        const fold = 0.34 * push + 0.12 * m.glad;
        pen.put(p.earL, { x: -look * 1.2, turn: -fold + twitch * 0.5 - m.near * 0.03, sy: 1 - 0.14 * push });
        pen.put(p.earR, { x: -look * 1.2, turn: fold + 0.02 * look, sy: 1 - 0.14 * push });
        pen.put(p.head);
        const face = { x: look * 4, y: -m.doing("gaze") * 2 };
        pen.put(p.muzzle, face);
        if (wash > 0.5 && lick > 0.2) pen.put(p.tongue, face);
        const lid = Math.max(m.lid, clamp(wash * 1.2, 0, 1));
        pen.put(Math.max(push, m.glad - 0.25) > 0.45 ? p.glad : lid > 0.72 ? p.shut : lid > 0.3 ? p.half : p.open, face);
      },
    );
    if (wash > 0.02) pen.put(p.paw, { x: 2 * wash, y: (1 - wash) * 22 + lick * 1.8, turn: -0.12 + lick * 0.1, sy: 0.4 + 0.6 * wash });
  },
};
