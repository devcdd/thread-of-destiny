/** 동물이 같이 쓰는 눈과 색. 사람의 눈(face.js)처럼 홍채와 눈동자, 반사광 둘, 위 눈꺼풀 선으로 그린다 */

export const GLINT = "#fffdf8";
export const PUPIL = "#3b2a27";
export const BLUSH = "#f3a9a4";
export const NOSE = "#dd8f8c";

interface IEye {
  x: number;
  y: number;
  /** 가로와 세로의 반지름 */
  w: number;
  h: number;
  iris: string;
  /** 눈동자의 [가로, 세로]를 눈에 견준 비율 */
  pupil?: readonly [number, number];
  /** 위 눈꺼풀 선의 굵기 */
  lash: number;
  turn?: number;
}

export const OpenEye = ({ x, y, w, h, iris, pupil = [0.56, 0.66], lash, turn = 0 }: IEye) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <ellipse cx="0" cy="0" rx={w} ry={h} fill={iris} strokeWidth={lash * 0.9} />
    <ellipse cx="0" cy={h * 0.06} rx={w * pupil[0]} ry={h * pupil[1]} fill={PUPIL} stroke="none" />
    <ellipse cx={-w * 0.34} cy={-h * 0.4} rx={w * 0.27} ry={w * 0.29} fill={GLINT} stroke="none" />
    <ellipse cx={w * 0.36} cy={h * 0.42} rx={w * 0.14} ry={w * 0.15} fill={GLINT} fillOpacity={0.85} stroke="none" />
    <path d={`M${-w * 1.08} ${-h * 0.1} C${-w * 0.86} ${-h * 1.02} ${w * 0.86} ${-h * 1.02} ${w * 1.08} ${-h * 0.1}`} fill="none" strokeWidth={lash} />
  </g>
);

/** 반쯤 감은 눈. 눈꺼풀이 둥글게 내려와서 졸리고 편안해 보인다. lid는 눈꺼풀을 덮을 털의 색이다 */
export const HalfEye = ({ lid, ...eye }: IEye & { lid: string }) => {
  const { x, y, w, h, lash } = eye;
  return (
    <>
      <OpenEye {...eye} turn={0} />
      <g transform={`translate(${x} ${y})`}>
        <path d={`M${-w * 1.4} ${-h * 0.02} C${-w * 1.3} ${-h * 1.5} ${w * 1.3} ${-h * 1.5} ${w * 1.4} ${-h * 0.02} C${w * 0.7} ${-h * 0.5} ${-w * 0.7} ${-h * 0.5} ${-w * 1.4} ${-h * 0.02} Z`} fill={lid} stroke="none" />
        <path d={`M${-w * 1.14} ${h * 0.02} C${-w * 0.6} ${-h * 0.5} ${w * 0.6} ${-h * 0.5} ${w * 1.14} ${h * 0.02}`} fill="none" strokeWidth={lash} />
      </g>
    </>
  );
};

/** 감은 눈. bulge가 양수면 아래로, 음수면 웃는 눈처럼 위로 휜다 */
export const ShutEye = ({ x, y, w, h, lash, turn = 0, bulge = 0.5 }: Pick<IEye, "x" | "y" | "w" | "h" | "lash" | "turn"> & { bulge?: number }) => (
  <path transform={`translate(${x} ${y}) rotate(${turn})`} d={`M${-w * 1.1} ${-h * bulge * 0.3} Q0 ${h * bulge * 1.5} ${w * 1.1} ${-h * bulge * 0.3}`} fill="none" strokeWidth={lash * 1.15} />
);

/** 외곽이 뭉게뭉게한 털 뭉치. 가운데와 반지름, 몽우리의 수를 적는다 */
export const fluffOf = (cx: number, cy: number, rx: number, ry: number, count: number, puff = 0.16, turn = 0) => {
  const at = (i: number, k = 1) => {
    const angle = turn + (i / count) * Math.PI * 2;
    // 몽우리마다 크기가 조금씩 다르다.
    const own = k * (1 + Math.sin(i * 2.7) * 0.03);
    return `${(cx + Math.cos(angle) * rx * own).toFixed(2)} ${(cy + Math.sin(angle) * ry * own).toFixed(2)}`;
  };
  let d = `M${at(0)}`;
  for (let i = 0; i < count; i++) d += ` C${at(i + 0.12, 1 + puff * 1.25)} ${at(i + 0.88, 1 + puff * 1.25)} ${at(i + 1 === count ? 0 : i + 1)}`;
  return `${d} Z`;
};
