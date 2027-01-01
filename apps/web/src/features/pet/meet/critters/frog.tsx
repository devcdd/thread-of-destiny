import { BLUSH, HalfEye, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 웅크린 청개구리. 눈 위까지 60이고 이쪽을 본다 */
const K = 0.35;
const LINE = lineOf(K);
const SKIN = "#a3cf86";
const SKIN_DARK = "#86b56c";
const BELLY = "#f2f3dc";
const STREAK = "#71795a";

const EYES = [-13.6, 13.6] as const;
const EYE = { y: -47.6, w: 4.6, h: 4.8, iris: "#dfa85a", pupil: [0.82, 0.46], lash: 1.7 } as const;

const Side = ({ flip }: { flip: number }) => (
  <g transform={`scale(${flip} 1)`}>
    <path d="M13 -22 C24 -28 35 -22 35 -12 C35 -5 29 -1 20 0 L12 -2 Z" fill={SKIN} />
    <path d="M18 -3.6 C26 -4.6 36 -4 39.4 -1.6 C40.4 0.6 37 1.4 33 1.2 L20 1 C16 0.6 15.6 -2.8 18 -3.6 Z" fill={SKIN_DARK} />
    <path d="M32.6 -18 C29 -14 24 -11.4 19 -10.6" fill="none" stroke={SKIN_DARK} strokeWidth={2.2} />
  </g>
);

const Arm = ({ flip }: { flip: number }) => (
  <g transform={`scale(${flip} 1)`}>
    <path d="M7.4 -19 C6.4 -12 8 -6 9.4 -2.4 L14.4 -2.4 C16.6 -8 17.4 -14 16 -20 Z" fill={SKIN} stroke="none" />
    <path d="M7.4 -14 C7.4 -9 8.4 -5 9.4 -2.4 M14.4 -2.4 C16 -7 17 -12 16.6 -17" fill="none" strokeWidth={LINE} />
    <path d="M6 1 C5 -0.4 6.4 -2.6 8.6 -2.6 L15 -2.6 C17.4 -2.6 18.8 -0.4 17.8 1 Z" fill={SKIN} />
    <path d="M9.8 1 v-1.8 M13.8 1 v-1.8" fill="none" strokeWidth={LINE * 0.9} />
  </g>
);

const parts = partsOf(K, () => ({
  sides: [<><Side flip={-1} /><Side flip={1} /></>],
  body: [
    <g key="body">
      <path d="M0 -38 C15 -38 25 -28 25 -15 C25 -4 16 0 0 0 C-16 0 -25 -4 -25 -15 C-25 -28 -15 -38 0 -38 Z" fill={SKIN} />
      <path d="M0 -31 C11 -31 18 -24 18 -14 C18 -4 11 -1.4 0 -1.4 C-11 -1.4 -18 -4 -18 -14 C-18 -24 -11 -31 0 -31 Z" fill={BELLY} stroke="none" />
    </g>,
    0,
    0,
  ],
  arms: [<><Arm flip={-1} /><Arm flip={1} /></>],
  /** 울 때 부푸는 턱밑 */
  sac: [<path key="sac" d="M0 -32 C9 -32 13.6 -26 13.6 -20.4 C13.6 -13.6 7.4 -9.4 0 -9.4 C-7.4 -9.4 -13.6 -13.6 -13.6 -20.4 C-13.6 -26 -9 -32 0 -32 Z" fill={BELLY} />, 0, -29],
  head: [
    <g key="head">
      <path d="M-21.4 -50 C-20 -56.6 -10.6 -58.4 -6.4 -52 C-3 -53 3 -53 6.4 -52 C10.6 -58.4 20 -56.6 21.4 -50 C27.4 -44 29 -36 25 -31 C19 -25 8 -24 0 -24 C-8 -24 -19 -25 -25 -31 C-29 -36 -27.4 -44 -21.4 -50 Z" fill={SKIN} />
      <path d="M-22.6 -32.6 C-15 -28 -7 -27.4 0 -27.4 C7 -27.4 15 -28 22.6 -32.6 C19 -26.4 8 -24.8 0 -24.8 C-8 -24.8 -19 -26.4 -22.6 -32.6 Z" fill={BELLY} stroke="none" />
      <path d="M-18.6 -45 C-22 -42.6 -24.8 -40 -26.4 -36.6 M18.6 -45 C22 -42.6 24.8 -40 26.4 -36.6" fill="none" stroke={STREAK} strokeWidth={2.7} />
      <path d="M-1.8 -42.4 h0.01 M1.8 -42.4 h0.01" fill="none" strokeWidth={1.5} />
      <ellipse cx="-18.6" cy="-36.4" rx="3.3" ry="1.9" fill={BLUSH} fillOpacity={0.6} stroke="none" />
      <ellipse cx="18.6" cy="-36.4" rx="3.3" ry="1.9" fill={BLUSH} fillOpacity={0.6} stroke="none" />
    </g>,
    0,
    -28,
  ],
  mouth: [<path key="mouth" d="M-19.6 -34.6 C-13 -31 -6.6 -32 0 -33 C6.6 -32 13 -31 19.6 -34.6" fill="none" strokeWidth={LINE * 1.2} />, 0, -33],
  smile: [<path key="smile" d="M-20 -36.4 C-14 -29 -6 -30.4 0 -31.4 C6 -30.4 14 -29 20 -36.4" fill="none" strokeWidth={LINE * 1.2} />, 0, -33],
  open: [<>{EYES.map(x => <OpenEye key={x} {...EYE} x={x} />)}</>, 0, EYE.y],
  half: [<>{EYES.map(x => <HalfEye key={x} {...EYE} x={x} lid={SKIN} />)}</>, 0, EYE.y],
  shut: [<>{EYES.map(x => <ShutEye key={x} {...EYE} x={x} bulge={0.7} />)}</>, 0, EYE.y],
}), ["sides", "body", "arms", "sac", "head", "mouth", "open"]);

const NAPE = [0, -28] as const;
const croakOf = (m: IMood) => m.doing("croak") * (0.55 + 0.45 * Math.sin(m.since("croak") * 11));
const headOf = (m: IMood): IJoint => ({ y: 4.6 * m.pet - croakOf(m) * 1.4 - m.breath * 0.3, turn: m.look * 0.05 + m.side * (0.07 * m.pet + 0.05 * m.rub), x: m.look * 0.8 });

export const FROG: ICritter = {
  k: K,
  still: parts.still,
  tall: 57,
  span: [-40, 40],
  shadow: [0, 34],
  touch: { head: [0, -53], back: [-14, -50] },
  mind: {
    idles: [
      { name: "croak", seconds: 2.6 },
      { name: "gulp", seconds: 1 },
      { name: "hop", seconds: 0.9 },
    ],
    breath: 1.1,
    rest: [2.5, 7],
  },
  limbs: m => ({ head: [[NAPE, headOf(m)]], back: [[NAPE, headOf(m)]] }),
  draw(pen, m) {
    const p = parts();
    const croak = croakOf(m);
    const hop = m.doing("hop") * Math.max(0, Math.sin((m.since("hop") / 0.9) * Math.PI));
    const crouch = m.pet * 0.12;
    pen.join([0, 0], { y: -7 * hop, sy: 1 + hop * 0.05 }, () => {
      pen.put(p.sides, { sy: 1 - crouch * 0.5 });
      pen.put(p.body, { sy: 1 - crouch, sx: 1 + crouch * 0.3 });
      pen.put(p.arms, { sy: 1 - crouch * 0.6 });
      // 턱밑은 쉬지 않고 볼록거린다.
      const pulse = 0.5 + 0.5 * m.breath;
      const sac = { sx: 0.84 + 0.08 * pulse + 0.34 * croak, sy: 0.5 + 0.12 * pulse + 0.6 * croak };
      if (croak <= 0.1) pen.put(p.sac, sac);
      pen.join(NAPE, headOf(m), () => {
        pen.put(p.head);
        if (croak > 0.1) pen.put(p.sac, { ...sac, y: 2 });
        pen.put(m.glad > 0.4 ? p.smile : p.mouth, { x: m.look * 1.6 });
        const gulp = m.doing("gulp");
        // 삼킬 때는 눈이 머리 안으로 들어가며 감긴다.
        const face = { x: m.look * 1.2, y: gulp * 2.4 };
        const lid = Math.max(m.lid, gulp);
        pen.put(lid > 0.66 ? p.shut : lid > 0.3 ? p.half : p.open, face);
      });
    });
  },
};
