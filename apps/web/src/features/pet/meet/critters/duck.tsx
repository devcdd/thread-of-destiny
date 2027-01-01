import { BLUSH, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf } from "./puppet";
import type { ICritter } from "./types";

/** 물에 뜬 오리. y = 0이 물의 겉이고 오른쪽을 본다. 색만 다른 오리를 함께 띄운다 */
const K = 0.62;
const LINE = lineOf(K);
const BILL = "#eda55c";
const EYE = { x: 22.4, y: -34, w: 2.1, h: 2.5, iris: "#5c4038", pupil: [0.8, 0.8], lash: 1 } as const;
const NECK = [13, -14] as const;

const SHADES: Record<string, string> = { "#ffffff": "#e3ded6", "#f6e3a0": "#e3c87c", "#f2c9a8": "#d9ab88", "#cfe0f2": "#b2c6dc" };

const partsIn = (body: string) => {
  const shade = SHADES[body] ?? "#ddd0bf";
  return partsOf(K, () => ({
    tail: [<path key="tail" d="M-18 -13 C-25 -15 -31 -19 -34 -23 C-36 -17 -34 -8 -26 -2 Z" fill={body} />, -22, -8],
    body: [
      <g key="body">
        <path d="M-29 -6 C-27 -13 -18 -16.6 -6 -17 C4 -17.4 14 -16 21 -11 C25 -6 22 0.6 15 2.4 C4 4.6 -12 4.6 -20 2.4 C-26 0.6 -29 -2 -29 -6 Z" fill={body} />
        <path d="M-27.6 -3 C-20 0.6 4 1.4 22 -4.4 C21 -0.6 18.6 1.4 15 2.4 C4 4.6 -12 4.6 -20 2.4 C-24 1.2 -26.6 -0.6 -27.6 -3 Z" fill={shade} stroke="none" />
      </g>,
    ],
    wing: [
      <g key="wing">
        <path d="M8 -12 C4 -18 -8 -18.6 -17 -14.6 C-23 -12 -28 -11.6 -31 -13 C-29 -6 -20 -1 -9 -1.6 C1 -2.2 9 -6 8 -12 Z" fill={body} />
        <path d="M-22 -8 C-15 -5 -6 -5 1 -8 M-15 -4.2 C-9 -3 -4 -3.4 0.6 -5" fill="none" stroke={shade} strokeWidth={1.5} />
      </g>,
      6,
      -12,
    ],
    head: [
      <g key="head">
        <path d="M6 -14 C9 -19 10.6 -23 10 -28 C9.4 -37 14.6 -42 20.6 -41.6 C27 -41 30.6 -36 29.4 -30.4 C28.6 -26.6 26 -24.6 24 -22.6 C23 -18.6 23.6 -14 22 -9.6 C16 -5.4 8 -7.6 6 -14 Z" fill={body} stroke="none" />
        <path d="M7 -15.6 C9.4 -19.6 10.6 -23.6 10 -28 C9.4 -37 14.6 -42 20.6 -41.6 C27 -41 30.6 -36 29.4 -30.4 C28.6 -26.6 26 -24.6 24 -22.6 C23.2 -19.4 23.6 -16 22.8 -12.4" fill="none" strokeWidth={LINE} />
        <ellipse cx="19" cy="-28.6" rx="2.4" ry="1.5" fill={BLUSH} fillOpacity={0.7} stroke="none" />
      </g>,
      ...NECK,
    ],
    /** 물속으로 숙인 목. 머리는 잠겨서 보이지 않는다 */
    dive: [
      <g key="dive">
        <path d="M6 -12 C10 -19 22 -22 29 -16 C33.6 -11.6 34.4 -5 33.4 2 L21 2.4 C21.4 -3 19 -5.4 14 -5 Z" fill={body} stroke="none" />
        <path d="M7 -13.4 C11 -19.4 22 -22 29 -16 C33.6 -11.6 34.4 -5 33.4 2 M21 2.4 C21.4 -1.4 20.4 -3.8 18 -4.8" fill="none" strokeWidth={LINE} />
      </g>,
      12,
      -10,
    ],
    bill: [
      <g key="bill">
        <path d="M28.6 -34.4 C31 -33.4 34.6 -31.6 38.4 -31.4 C40.4 -31 40.4 -28.6 38.4 -28.2 C34.6 -27.4 31 -27 28 -27.6 Z" fill={BILL} />
        <path d="M30 -30 C33 -29.6 36 -29.6 38.6 -29.8" fill="none" strokeWidth={LINE * 0.8} />
      </g>,
      29,
      -31,
    ],
    open: [<OpenEye key="open" {...EYE} />, EYE.x, EYE.y],
    shut: [<ShutEye key="shut" {...EYE} bulge={0.8} />, EYE.x, EYE.y],
  }), ["tail", "body", "wing", "bill", "head", "open"]);
};

export const duckOf = (body: string): ICritter => {
  const parts = partsIn(body);
  return {
    k: K,
    still: parts.still,
    tall: 42,
    span: [-36, 41],
    mind: {
      idles: [
        { name: "dip", seconds: 2.6 },
        { name: "preen", seconds: 3 },
        { name: "shake", seconds: 1.1 },
      ],
      breath: 2.4,
      rest: [3, 8],
    },
    draw(pen, m, { phase, pace } = { phase: 0, pace: 0 }) {
      const p = parts();
      const dip = m.doing("dip");
      const preen = m.doing("preen");
      const shake = m.doing("shake") * Math.sin(m.since("shake") * 30);
      pen.join([0, 0], { turn: dip * 0.09 + Math.sin(phase * 0.5) * 0.015 }, () => {
        pen.put(p.tail, { turn: shake * 0.3 + Math.sin(m.time * 2) * 0.03 });
        const neck = {
          turn: dip * 2.2 - preen * (0.34 + 0.06 * Math.sin(m.since("preen") * 12)) + m.look * 0.03,
          // 헤엄칠 때 발을 젓는 만큼 고개가 앞뒤로 까딱인다.
          x: Math.sin(phase) * 1.1 * pace - preen * 3,
          y: preen * 1.6 + dip * 2,
        };
        const head = () =>
          pen.join(NECK, neck, () => {
            pen.put(p.bill);
            pen.put(p.head);
            pen.put(m.lid > 0.5 || preen > 0.5 ? p.shut : p.open);
          });
        pen.put(p.body);
        pen.put(p.wing, { turn: -Math.abs(shake) * 0.16 + m.breath * 0.01 });
        if (dip > 0.4) pen.put(p.dive, { sy: 0.8 + dip * 0.2, x: Math.sin(m.since("dip") * 8) * 0.8 });
        else head();
      });
    },
  };
};
