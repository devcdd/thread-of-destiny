/** 허수아비나 붕어빵처럼 물건에 그리는 얼굴과, 모래에 놓인 불가사리. 살아 움직이는 동물은 critters에 있다 */

const INK = "#2d2b28";
const SNOW = "#ffffff";
const BLUSH = "#f79aa6";

interface IFace {
  x?: number;
  y: number;
  /** 가운데에서 한쪽까지의 거리 */
  gap: number;
  r?: number;
}

/** 눈 하나 */
export const Eye = ({ x, y, r = 2.8 }: { x: number; y: number; r?: number }) => (
  <g stroke="none">
    <ellipse cx={x} cy={y} rx={r} ry={r * 1.18} fill={INK} />
    <circle cx={x - r * 0.3} cy={y - r * 0.46} r={r * 0.4} fill={SNOW} />
    <circle cx={x + r * 0.34} cy={y + r * 0.46} r={r * 0.2} fill={SNOW} fillOpacity={0.7} />
  </g>
);

export const Eyes = ({ x = 0, y, gap, r }: IFace) => (
  <>
    <Eye x={x - gap} y={y} r={r} />
    <Eye x={x + gap} y={y} r={r} />
  </>
);

export const Blush = ({ x = 0, y, gap, r = 3 }: IFace) => (
  <g stroke="none" fill={BLUSH} fillOpacity={0.62}>
    <ellipse cx={x - gap} cy={y} rx={r} ry={r * 0.68} />
    <ellipse cx={x + gap} cy={y} rx={r} ry={r * 0.68} />
  </g>
);

const STAR = "#e9a06f";

/** 모래에 놓인 불가사리. 동물(critters)과 같은 갈색 선으로 그린다 */
export const Starfish = () => (
  <g stroke="#5b4038" strokeWidth={0.9}>
    <path
      d="M0.6 -14.4 C2.8 -14.2 3 -8.8 4.2 -6.8 C5.8 -5.4 11.4 -7.2 12.4 -5 C13 -2.8 8 -1 7 1 C6.6 3.2 10 7.4 8.4 9 C6.4 10.4 3 5.8 0.8 5.4 C-1.6 5.4 -5.4 10 -7.4 8.6 C-9 7 -5.8 3 -6.2 0.8 C-7 -1.2 -12.2 -3 -11.6 -5.2 C-10.6 -7.4 -5 -5.4 -3.4 -6.8 C-2.2 -8.8 -1.6 -14.4 0.6 -14.4 Z"
      fill={STAR}
    />
    <path d="M0.6 -11 V-4 M9.6 -4.2 L3.4 -1.6 M6.6 6.8 L2.4 2 M-5.6 6.4 L-1.4 2 M-9 -4.2 L-2.6 -1.6" fill="none" stroke="#f6cfa4" strokeWidth={1.5} />
    <path d="M0.4 -0.6 h0.01 M3.6 -4 h0.01 M-2.6 -4 h0.01 M0.4 3 h0.01" fill="none" stroke="#c97f52" strokeWidth={1.2} />
  </g>
);
