import { BLUSH, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf } from "./puppet";
import type { ICritter } from "./types";

/** 종종거리는 병아리. 정수리까지 50이고 오른쪽을 본다 */
const K = 0.34;
const LINE = lineOf(K);
const DOWN = "#f8dc7c";
const DOWN_LIGHT = "#fdeba8";
const LEG = "#e5a15e";
const EYE = { x: 14.6, y: -38.4, w: 2.5, h: 2.8, iris: "#5c4038", pupil: [0.8, 0.8], lash: 1.2 } as const;

const Leg = ({ x }: { x: number }) => (
  <path d={`M${x} -11 L${x} -1 M${x - 3} 0.4 L${x} -1.4 L${x + 5} 0.4 M${x} -1.4 L${x + 2.4} 1.4`} fill="none" stroke={LEG} strokeWidth={2.1} />
);

const parts = partsOf(K, () => ({
  farLeg: [<Leg key="far" x={-1.6} />, -1.6, -11],
  nearLeg: [<Leg key="near" x={4} />, 4, -11],
  body: [
    <g key="body">
      <path d="M-17 -25 C-21 -27 -24 -28 -26.6 -27 C-25.6 -21 -22 -13 -15 -9.4 C-7 -5.4 6 -5.6 12 -10.4 C18 -15.4 18.6 -24 14 -30 C6 -36 -8 -31 -17 -25 Z" fill={DOWN} />
      <path d="M14.6 -24 C14 -15 8 -9.6 0 -8.6 C7 -7.2 14 -10 16 -16 C17 -19 16.4 -22 14.6 -24 Z" fill={DOWN_LIGHT} stroke="none" />
    </g>,
    0,
    -8,
  ],
  wing: [<path key="wing" d="M4 -24 C2 -29 -6 -28 -12 -23 C-15 -20.6 -17 -19.6 -19 -19.4 C-15 -14 -4 -12 1.4 -16 C4.6 -18.4 5.4 -21 4 -24 Z" fill={DOWN_LIGHT} />, 3, -23],
  head: [
    <g key="head">
      <path d="M9 -51 C17 -51.6 22.4 -45.6 22 -38 C21.6 -30.6 16 -25.6 8.6 -26 C1.6 -26.4 -3 -31.6 -2.6 -38.6 C-2 -45.6 2.6 -50.4 9 -51 Z" fill={DOWN} />
      <path d="M8 -50.6 C7 -53.6 8 -55.4 10 -56.4 M10.4 -50.8 C10.6 -53 11.8 -54.4 13.4 -54.8" fill="none" strokeWidth={LINE} />
      <ellipse cx="9.4" cy="-33.4" rx="2.8" ry="1.7" fill={BLUSH} fillOpacity={0.7} stroke="none" />
    </g>,
    6,
    -28,
  ],
  beak: [<path key="beak" d="M20.6 -40.4 C24 -40.6 27.6 -38.4 28.4 -36.4 C26.4 -34.6 23 -34 20.2 -34.4 Z" fill={LEG} />, 21, -37],
  open: [<OpenEye key="open" {...EYE} />, EYE.x, EYE.y],
  shut: [<ShutEye key="shut" {...EYE} bulge={0.8} />, EYE.x, EYE.y],
}), ["farLeg", "nearLeg", "body", "beak", "head", "open", "wing"]);

export const CHICK: ICritter = {
  k: K,
  still: parts.still,
  tall: 54,
  span: [-27, 29],
  shadow: [0, 17],
  mind: {
    idles: [
      { name: "peck", seconds: 2.4 },
      { name: "peck", seconds: 1.7 },
      { name: "cheep", seconds: 1.2 },
    ],
    breath: 1.2,
    rest: [2.5, 6],
  },
  draw(pen, m, { phase, pace } = { phase: 0, pace: 0 }) {
    const p = parts();
    const peck = m.doing("peck");
    const cheep = m.doing("cheep");
    const tap = peck * (0.75 + 0.25 * Math.sin(m.since("peck") * 12));
    const step = Math.sin(phase) * pace;
    const hop = Math.abs(Math.cos(phase)) * pace * 1.8;
    pen.put(p.farLeg, { turn: -step * 0.5, y: -Math.max(0, Math.cos(phase)) * pace * 1.6 });
    pen.put(p.nearLeg, { turn: step * 0.5, y: -Math.max(0, -Math.cos(phase)) * pace * 1.6 });
    pen.join([2, -10], { turn: step * 0.05 + tap * 0.62, y: -hop + m.breath * -0.3 }, () => {
      pen.put(p.body);
      pen.join([6, -28], { turn: tap * 0.5 - cheep * 0.2, x: pace * Math.cos(phase * 2) * 0.8 }, () => {
        pen.put(p.beak, { sy: cheep > 0.3 ? 1 + 0.5 * Math.max(0, Math.sin(m.since("cheep") * 20)) : 1 });
        pen.put(p.head);
        pen.put(m.lid > 0.5 ? p.shut : p.open);
      });
      pen.put(p.wing, { turn: 0.5 * cheep * Math.sin(m.since("cheep") * 24) + step * 0.08 });
    });
  },
};
