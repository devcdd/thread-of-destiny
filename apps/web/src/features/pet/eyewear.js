// 안경과 선글라스. 알의 좌표는 눈 가운데가 (0, 0)이고 눈 너비가 1이다. x는 얼굴 바깥쪽, y는 아래쪽이 양수고 얼굴 가운데가 x = -1이다.
import { CX, M } from "./body.js";
import { C, clipped, dark, FINE, flat, isDeep, light, LINE, n2, P, PEN } from "./draw.js";
import { norm, scaled } from "./hairTools.js";

const { a, ew, ecx, ecy } = M;
const SILVER = "#d9dbe3", SMOKE = "#3a3b46", AMBER = "#c98a4b", PEARL = "#fff8ee";

/** 알의 path를 눈에 놓는다. side가 -1이면 화면 왼쪽 눈이다 */
const on = (side, d) => scaled(d, side * ew, ew, CX + side * ecx, ecy);
const both = (draw) => draw(-1) + draw(1);

const stroke = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n2(w)}"/>`;
/** 테. 선 색을 굵게 긋고 테 색을 얹어서 밝은 색 테도 얼굴 위에서 또렷하다 */
const rim = (d, c, w) => stroke(d, PEN, w + LINE * 1.2) + stroke(d, c, w);

/** 다리가 귀에 닿는 자리 */
const EAR_X = (a * 0.97 - ecx) / ew;
const temple = (side, [x, y], c, w) => rim(on(side, `M${x} ${y} L${EAR_X} ${y - 0.05}`), c, w);
const bridge = ([x, y, rise], c, w) => rim(`M${n2(CX + (x + 1) * ew)} ${n2(ecy + y * ew)} Q${CX} ${n2(ecy + (y - rise * 2) * ew)} ${n2(CX - (x + 1) * ew)} ${n2(ecy + y * ew)}`, c, w);

const CURVE = 0.5523;
const oval = (rx, ry, x = 0.02, y = 0.02) => {
  const [kx, ky] = [rx * CURVE, ry * CURVE];
  return `M${x} ${y - ry} C${x + kx} ${y - ry} ${x + rx} ${y - ky} ${x + rx} ${y} C${x + rx} ${y + ky} ${x + kx} ${y + ry} ${x} ${y + ry} C${x - kx} ${y + ry} ${x - rx} ${y + ky} ${x - rx} ${y} C${x - rx} ${y - ky} ${x - kx} ${y - ry} ${x} ${y - ry} Z`;
};
const ROUND = oval(0.66, 0.66, 0.02, 0.03);
const OVAL = oval(0.75, 0.53);
const SQUARE = "M-0.46 -0.56 L0.52 -0.58 C0.68 -0.58 0.75 -0.5 0.73 -0.36 L0.67 0.26 C0.64 0.48 0.52 0.57 0.32 0.57 L-0.28 0.57 C-0.48 0.57 -0.58 0.47 -0.6 0.27 L-0.64 -0.36 C-0.65 -0.5 -0.58 -0.56 -0.46 -0.56 Z";
const NARROW = "M-0.54 -0.46 L0.68 -0.5 C0.82 -0.5 0.87 -0.42 0.85 -0.3 L0.76 0.22 C0.72 0.37 0.62 0.43 0.46 0.43 L-0.38 0.43 C-0.54 0.43 -0.62 0.35 -0.64 0.21 L-0.69 -0.3 C-0.7 -0.41 -0.65 -0.46 -0.54 -0.46 Z";
const AVIATOR = "M-0.52 -0.52 L0.5 -0.54 C0.74 -0.54 0.83 -0.4 0.79 -0.16 C0.71 0.36 0.42 0.72 0.06 0.72 C-0.34 0.72 -0.62 0.36 -0.67 -0.2 C-0.69 -0.42 -0.64 -0.52 -0.52 -0.52 Z";
const AVIATOR_TOP = "M-1 -1 L1 -1 L1 -0.06 L-1 -0.06 Z";
const CAT = "M-0.48 -0.48 C-0.1 -0.56 0.4 -0.56 0.84 -0.7 C0.84 -0.46 0.8 -0.28 0.76 -0.06 C0.68 0.34 0.42 0.55 0.04 0.55 C-0.36 0.55 -0.6 0.33 -0.64 -0.06 C-0.66 -0.3 -0.64 -0.44 -0.48 -0.48 Z";
const CAT_WING = "M-0.1 -0.6 C0.36 -0.62 0.7 -0.72 1.1 -0.96 C1.08 -0.64 0.96 -0.42 0.79 -0.24 C0.76 -0.4 0.5 -0.48 -0.1 -0.46 Z";
const HALF = "M-0.65 -0.3 C-0.64 0.3 -0.38 0.62 0.02 0.62 C0.44 0.62 0.72 0.3 0.75 -0.34";
const BROW = "M-0.72 -0.14 C-0.77 -0.4 -0.7 -0.53 -0.5 -0.55 L0.6 -0.6 C0.84 -0.6 0.93 -0.42 0.84 -0.1 C0.76 -0.3 0.64 -0.37 0.4 -0.37 L-0.4 -0.33 C-0.58 -0.33 -0.65 -0.28 -0.72 -0.14 Z";
const BIG = "M-0.5 -0.62 L0.62 -0.66 C0.8 -0.66 0.89 -0.56 0.87 -0.4 L0.79 0.34 C0.75 0.58 0.6 0.68 0.38 0.68 L-0.3 0.68 C-0.54 0.68 -0.66 0.56 -0.68 0.34 L-0.73 -0.4 C-0.74 -0.54 -0.66 -0.62 -0.5 -0.62 Z";
const SLIT = "M-0.6 -0.36 L0.78 -0.46 C0.92 -0.46 0.97 -0.38 0.93 -0.26 L0.8 0.14 C0.74 0.29 0.64 0.35 0.48 0.35 L-0.4 0.35 C-0.56 0.35 -0.64 0.27 -0.67 0.13 L-0.72 -0.22 C-0.73 -0.32 -0.7 -0.36 -0.6 -0.36 Z";
const HEART = "M0.05 0.78 C-0.36 0.52 -0.76 0.16 -0.76 -0.22 C-0.76 -0.62 -0.2 -0.74 0.05 -0.34 C0.3 -0.74 0.88 -0.64 0.86 -0.22 C0.84 0.16 0.46 0.52 0.05 0.78 Z";
const SHIELD =
  "M-0.9 0.495 C-0.4 0.46 0.4 0.46 0.9 0.495 C0.97 0.51 0.98 0.58 0.96 0.64 C0.9 0.75 0.72 0.79 0.5 0.79 C0.28 0.79 0.16 0.75 0.1 0.72 C0.04 0.695 -0.04 0.695 -0.1 0.72 C-0.16 0.75 -0.28 0.79 -0.5 0.79 C-0.72 0.79 -0.9 0.75 -0.96 0.64 C-0.98 0.58 -0.97 0.51 -0.9 0.495 Z";
const PETALS = 6;
const petalAt = (i, far) => `${n2(0.02 + Math.sin((i / PETALS) * Math.PI * 2) * far)} ${n2(0.02 - Math.cos((i / PETALS) * Math.PI * 2) * far)}`;
const BLOSSOM = `M${petalAt(0.5, 0.7)} ${Array.from({ length: PETALS }, (_, i) => `C${petalAt(i + 0.62, 1.04)} ${petalAt(i + 1.38, 1.04)} ${petalAt(i + 1.5, 0.7)}`).join(" ")} Z`;
const BLOSSOM_LENS = oval(0.52, 0.52);

/** 투명한 알은 눈이 흐려지지 않을 만큼만 하얗다 */
const clear = (d, side) => flat(on(side, d), "#ffffff", 0.12);
/** 비스듬히 한 줄로 밝은 면. 두 알에 같은 쪽으로 기운다 */
const GLINT = "M0.16 -1 L0.44 -1 L-0.1 1 L-0.38 1 Z";
/** 짙은 알. 눈과 표정이 비칠 만큼만 가린다 */
const shaded =
  (c, op, upper = "") =>
  (d, side) =>
    clipped(on(side, d), flat(on(side, d), c, op) + (upper && flat(on(side, upper), c, 0.45)) + flat(scaled(GLINT, ew, ew, CX + side * ecx, ecy), "#ffffff", 0.2));

/** 알 두 개를 잇는 안경 한 벌. arm은 다리가 붙는 자리, bar는 코걸이가 붙는 자리와 솟은 정도다 */
const pair = (d, c, { w, lens = clear, arm = [0.7, -0.3], bar = [-0.64, -0.14, 0.08], barWidth = w }) =>
  both((side) => temple(side, arm, c, Math.min(w, 0.9)) + lens(d, side) + rim(on(side, d), c, w)) + bridge(bar, c, barWidth);
const SECOND_BAR = [-0.62, -0.06, 0.1];

/** 뒤에서 본 안경다리. 귀 뒤로 넘어간 끝만 보인다. 오른쪽 것이다 */
export const templeTip = (c) => rim(norm("M0.96 0.52 C1.04 0.47 1.12 0.5 1.1 0.58 C1.09 0.63 1.05 0.67 1.02 0.69"), c, 0.5);

/** 안경과 선글라스. c는 테 색이고, 알에 색을 넣는 것은 알에도 쓴다 */
export const GLASSES = {
  none: () => "",
  round: (c) => pair(ROUND, c, { w: 0.5, arm: [0.66, -0.12] }),
  horn: (c) => pair(SQUARE, c, { w: 1.5, arm: [0.74, -0.36], bar: [-0.62, -0.22, 0.05], barWidth: 1.1 }),
  slim: (c) => pair(NARROW, c, { w: 0.75, arm: [0.86, -0.3], bar: [-0.68, -0.16, 0.05] }),
  oval: (c) => pair(OVAL, c, { w: 0.4, arm: [0.76, -0.06], bar: [-0.73, -0.02, 0.07] }),
  // 코걸이가 두 줄인 얇은 금속 테
  metal: (c) => pair(AVIATOR, c, { w: 0.3, arm: [0.8, -0.3], bar: [-0.58, -0.5, 0] }) + bridge(SECOND_BAR, c, 0.3),
  // 투명 뿔테. 테 색을 옅게 비치게 칠한다.
  clear: (c) => {
    const [edge, tint] = [dark(c, 0.72), light(c, 0.7)];
    const frame = (d, w) => stroke(d, edge, w + LINE) + stroke(d, tint, w);
    return both((side) => frame(on(side, `M0.74 -0.36 L${EAR_X} -0.41`), 0.8) + clear(SQUARE, side) + frame(on(side, SQUARE), 1.5)) + frame(`M${n2(CX - 0.38 * ew)} ${n2(ecy - 0.22 * ew)} Q${CX} ${n2(ecy - 0.32 * ew)} ${n2(CX + 0.38 * ew)} ${n2(ecy - 0.22 * ew)}`, 1.1);
  },
  // 하금테. 위쪽만 굵은 뿔테이고 아래는 얇은 금속이다.
  browline: (c) => both((side) => temple(side, [0.84, -0.34], c, 0.9) + clear(`${HALF} Z`, side) + rim(on(side, HALF), SILVER, 0.35) + P(on(side, BROW), c, `stroke-width="${FINE}"`)) + bridge([-0.7, -0.3, 0.06], SILVER, 0.45),
  // 캣아이. 바깥쪽 위가 날개처럼 솟는다.
  cateye: (c) => pair(CAT, c, { w: 0.8, arm: [0.9, -0.5], bar: [-0.64, -0.2, 0.06] }) + both((side) => P(on(side, CAT_WING), c, `stroke-width="${FINE}"`)),

  // 보잉 선글라스. 알의 위쪽 절반이 한 톤 더 짙고 코걸이가 두 줄이다.
  aviator: (c) => pair(AVIATOR, c, { w: 0.35, lens: shaded(SMOKE, 0.62, AVIATOR_TOP), arm: [0.8, -0.3], bar: [-0.58, -0.5, 0] }) + bridge(SECOND_BAR, c, 0.35),
  square: (c) => pair(BIG, c, { w: 1.5, lens: shaded(SMOKE, 0.8), arm: [0.88, -0.4], bar: [-0.7, -0.26, 0.05], barWidth: 1.2 }),
  // 알이 작고 납작한 선글라스
  slimsun: (c) => pair(SLIT, c, { w: 0.7, lens: shaded(SMOKE, 0.84), arm: [0.94, -0.3], bar: [-0.72, -0.14, 0.04] }),
  ovalsun: (c) => pair(OVAL, c, { w: 1.2, lens: shaded(SMOKE, 0.8), arm: [0.77, -0.08], bar: [-0.73, -0.04, 0.06], barWidth: 0.9 }),
  // 틴트 선글라스. 얇은 금속 테에 알만 색이 들었고, 어두운 색을 고르면 갈색 알이다.
  tint: (c) => pair(ROUND, SILVER, { w: 0.35, lens: shaded(isDeep(c) ? AMBER : c, 0.6), arm: [0.66, -0.12] }),
  // 고글 선글라스. 앞이 한 장으로 이어진 알이 얼굴 옆까지 감싼다.
  goggle: (c) => {
    const d = norm(SHIELD);
    return flat(d, isDeep(c) ? SMOKE : dark(c, 0.6), 0.8) + clipped(d, both((side) => flat(scaled(GLINT, ew, ew, CX + side * ecx, ecy), "#ffffff", 0.2))) + rim(d, c, 0.9);
  },
  heart: (c) => pair(HEART, c, { w: 0.9, lens: shaded(isDeep(c) ? SMOKE : dark(c, 0.72), 0.7), arm: [0.86, -0.3], bar: [-0.74, -0.3, 0.05] }),
  // 꽃 선글라스. 둥근 알을 꽃잎이 두르고 코걸이에 진주를 단다.
  petal: (c) =>
    both((side) => temple(side, [0.84, 0], c, 0.7) + (isDeep(c) ? shaded(SMOKE, 0.42) : shaded(dark(c, 0.55), 0.66))(BLOSSOM_LENS, side) + `<path d="${on(side, BLOSSOM)} ${on(side, BLOSSOM_LENS)}" fill="${c}" fill-rule="evenodd"/>`) +
    C(CX, n2(ecy - ew * 0.02), 1.1, PEARL, `stroke-width="${FINE}"`),
};
