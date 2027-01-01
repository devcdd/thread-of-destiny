import { GLINT } from "./bits";
import { lineOf, partsOf } from "./puppet";
import type { ICritter } from "./types";

/** 옆으로 걷는 게. 눈 위까지 38이고 이쪽을 본다 */
const K = 0.34;
const LINE = lineOf(K);
const SHELL = "#e08a74";
const SHELL_DARK = "#c56f5c";
const BELLY = "#f6d3bd";

/** 마디가 꺾인 다리 하나. 몸에서 나와 위로 꺾였다가 바닥을 찍는다 */
const Leg = ({ flip, x, out, knee }: { flip: number; x: number; out: number; knee: number }) => (
  <path
    transform={`scale(${flip} 1)`}
    d={`M${x} -12 C${x + 3} ${-13 - knee} ${x + out * 0.55} ${-14 - knee} ${x + out * 0.7} ${-12 - knee} C${x + out * 0.86} ${-8 - knee * 0.5} ${x + out * 0.96} -4 ${x + out} 1 C${x + out * 0.84} -2.4 ${x + out * 0.7} -5 ${x + out * 0.54} ${-8 - knee * 0.6} C${x + out * 0.34} -8.6 ${x + 3} -8 ${x} -7.6 Z`}
    fill={SHELL_DARK}
  />
);

const Claw = ({ flip }: { flip: number }) => (
  <g transform={`scale(${flip} 1)`}>
    <path d="M14 -16 C19 -17.6 24 -19 27 -22.6 L30.6 -19 C27 -14.6 20 -12.6 15 -12 Z" fill={SHELL_DARK} />
    <path d="M26 -21 C23 -27 25 -34.6 31.6 -37.4 C30.6 -33.4 31.6 -31 33.6 -29.4 C35 -32 37.4 -33.4 40 -33 C41.4 -26 37 -18.6 30.6 -18 C28.4 -18 26.8 -19.2 26 -21 Z" fill={SHELL} />
  </g>
);

const Stalk = ({ x }: { x: number }) => (
  <>
    <path d={`M${x * 0.86 - 1.4} -20 L${x - 1.3} -29 L${x + 1.3} -29 L${x * 0.86 + 1.4} -20 Z`} fill={SHELL_DARK} />
    <ellipse cx={x} cy="-32" rx="3.5" ry="4" fill="#4a332d" />
    <ellipse cx={x - 1.1} cy="-33.6" rx="1.1" ry="1.2" fill={GLINT} stroke="none" />
  </>
);

const parts = partsOf(K, () => ({
  legsA: [<><Leg flip={-1} x={11} out={19} knee={3} /><Leg flip={1} x={13} out={12} knee={-1} /></>, 0, -10],
  legsB: [<><Leg flip={-1} x={13} out={12} knee={-1} /><Leg flip={1} x={11} out={19} knee={3} /></>, 0, -10],
  clawL: [<Claw key="L" flip={-1} />, -15, -14],
  clawR: [<Claw key="R" flip={1} />, 15, -14],
  eyes: [<><Stalk x={-5.6} /><Stalk x={5.6} /></>, 0, -20],
  body: [
    <g key="body">
      <path d="M0 -24 C10 -24 20 -20.6 22 -14.6 C22.6 -9 15 -3 0 -3 C-15 -3 -22.6 -9 -22 -14.6 C-20 -20.6 -10 -24 0 -24 Z" fill={SHELL} />
      <path d="M-16 -7.6 C-8 -5.6 8 -5.6 16 -7.6 C11 -4 6 -3.6 0 -3.6 C-6 -3.6 -11 -4 -16 -7.6 Z" fill={BELLY} stroke="none" />
      <path d="M-9 -16.6 C-7 -14.6 -7 -12.6 -8.4 -11 M9 -16.6 C7 -14.6 7 -12.6 8.4 -11" fill="none" stroke={SHELL_DARK} strokeWidth={1.9} />
      <path d="M-2.6 -9.4 C-1.4 -8.2 1.4 -8.2 2.6 -9.4" fill="none" strokeWidth={LINE} />
    </g>,
    0,
    -6,
  ],
}), ["legsA", "legsB", "clawL", "clawR", "eyes", "body"]);

export const CRAB: ICritter = {
  k: K,
  still: parts.still,
  tall: 38,
  span: [-41, 41],
  shadow: [0, 27],
  mind: {
    idles: [
      { name: "snap", seconds: 1.6 },
      { name: "feed", seconds: 2.6 },
      { name: "peer", seconds: 1.8 },
    ],
    breath: 1.8,
    rest: [3, 7],
  },
  draw(pen, m, { phase, pace } = { phase: 0, pace: 0 }) {
    const p = parts();
    const snap = m.doing("snap") * Math.sin(m.since("snap") * 12);
    const feed = m.doing("feed");
    const nibble = Math.sin(m.since("feed") * 7);
    const swing = Math.sin(phase) * pace;
    pen.put(p.legsA, { x: swing * 2, y: -Math.max(0, Math.cos(phase)) * 1.6 * pace });
    pen.put(p.legsB, { x: -swing * 2, y: -Math.max(0, -Math.cos(phase)) * 1.6 * pace });
    pen.join([0, 0], { y: -Math.abs(swing) * 0.9 - m.breath * 0.3 }, () => {
      // 먹을 때는 집게를 번갈아 입으로 가져간다.
      pen.put(p.clawL, { turn: 0.3 * Math.abs(snap) + feed * (0.16 + 0.24 * nibble) + swing * 0.05 });
      pen.put(p.clawR, { turn: -0.3 * Math.abs(snap) - feed * (0.16 - 0.24 * nibble) + swing * 0.05 });
      // 눈자루는 사람이 오는 쪽으로 기운다.
      pen.put(p.eyes, { turn: m.look * 0.24, sy: 1 + 0.16 * m.doing("peer") - 0.55 * (m.lid > 0.5 ? 1 : 0) });
      pen.put(p.body);
    });
  },
};
