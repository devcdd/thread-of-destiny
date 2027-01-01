// 모자와 머리 장식. 함수마다 (색, 포인트 색, 뒤에서 본 모습인지)를 받는다. 좌표는 hairTools.js의 norm과 같이 머리 크기를 1로 잡고 적는다. 머리에 쓴 후드는 outers.js에 있다.
import { CROWN, CX, M } from "./body.js";
import { C, clipped, dark, fine, FINE, flat, flip, isDeep, light, LINE, mirror, n2, NOSTROKE, P, PEN, shadeOf } from "./draw.js";
import { norm, scaled } from "./hairTools.js";

const { a, h } = M;

/** 머리를 덮는 모자. 이런 모자를 쓰면 앞머리 대신 모자 밑으로 보이는 구레나룻만 그려서, 정수리나 옆머리가 모자 밖으로 삐져나오지 않는다 */
export const COVERING_HATS = new Set(["cap", "beanie", "straw", "bucket"]);

const X = (x) => n2(CX + x * a);
const Y = (y) => n2(CROWN + y * h);
/** 리본과 꽃처럼 가로세로 비율을 지켜야 하는 작은 장식을 (x, y)에 놓는다. d는 머리 높이의 10분의 1을 1로 잡고 적는다 */
const UNIT = h * 0.1;
const pinned = (x, y, d) => scaled(d, UNIT, UNIT, X(x), Y(y));
const turned = (angle, x, y, svg) => `<g transform="rotate(${angle} ${X(x)} ${Y(y)})">${svg}</g>`;

/** 천 위의 이음매. 짙은 천에서는 갈색 선이 묻혀서 천보다 밝은 선으로 긋는다 */
const seam = (d, c, op = 0.45) => fine(norm(d), op, FINE, isDeep(c) ? light(c, 0.45) : PEN);
/** 리본 띠와 보석의 색. 모자도 같은 빨강이면 묻히지 않게 흰색을 쓴다 */
const accentOn = (c) => (c.toLowerCase() === RED ? CREAM : RED);
/** 챙이나 접은 단처럼 바탕과 살짝 다른 같은 계열의 색. 짙은 색은 더 어둡게 하면 안 보여서 밝은 쪽으로 간다 */
const stepOf = (c, k = 0.82) => (isDeep(c) ? light(c, 0.2) : dark(c, k));
/** 한 가지 색 면에 한 톤 그늘(shade)과 무늬(inner)를 넣고 선을 두른다. d와 shade는 norm을 거친 path다 */
const piece = (d, c, shade = "", inner = "") => flat(d, c) + clipped(d, (shade && flat(shade, shadeOf(c))) + inner) + P(d);
/** 굵기가 있는 띠나 줄기. 선 색을 먼저 굵게 긋고 그 위에 제 색을 얹는다 */
const strap = (d, c, w) => `<path d="${d}" fill="none" stroke-width="${n2(w + LINE * 2)}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
/** 가장자리가 몽글몽글한 방울 */
const fluff = (x, y, r, c, puffs = 9) => {
  const spot = (i, far) => {
    const angle = (i / puffs) * Math.PI * 2;
    return `${n2(x + Math.sin(angle) * r * far)} ${n2(y - Math.cos(angle) * r * far)}`;
  };
  const d = `M${spot(0, 0.92)} ${Array.from({ length: puffs }, (_, i) => `Q${spot(i + 0.5, 1.28)} ${spot(i + 1, 0.92)}`).join(" ")} Z`;
  return piece(d, c, `M${n2(x + r * 0.2)} ${n2(y - r * 1.25)} Q${n2(x + r * 0.9)} ${n2(y + r * 0.5)} ${n2(x - r * 0.7)} ${n2(y + r * 0.8)} L${n2(x + r * 1.5)} ${n2(y + r * 1.5)} L${n2(x + r * 1.5)} ${n2(y - r * 1.25)} Z`);
};

const CREAM = "#fffaf2", BLUSH = "#ffb3b8", LEAF = "#9ccf9a", YOLK = "#f6cf5f", RED = "#e8695a", BLUE = "#8fb4e3";
/** 머리를 덮는 모자의 오른쪽에 지는 그늘. 모자의 꼭대기(top)보다 높이 그리면 rig.ts가 머리의 맨 위를 실제보다 높게 잰다 */
const sideShade = (top) => norm(`M0.5 ${top} C0.96 -0.1 1.04 0.1 0.96 0.47 L1.32 0.47 L1.32 ${top} Z`);

// 야구 모자. 챙이 앞으로 나와서 눈썹까지 가린다. 포인트 색은 챙과 꼭지 단추다. 뒤에서는 챙 대신 크기를 줄이는 끈과 그 위의 구멍이 보인다.
const cap = (c, c2, isBack) => {
  const dome = norm("M-1.2 0.30 C-1.3 -0.12 -0.72 -0.28 0 -0.28 C0.72 -0.28 1.3 -0.12 1.2 0.30 Q0 0.17 -1.2 0.30 Z");
  const brim = norm("M-1.0 0.275 C-0.6 0.205 0.6 0.205 1.0 0.275 C1.14 0.37 0.74 0.455 0 0.455 C-0.74 0.455 -1.14 0.37 -1.0 0.275 Z");
  const trim = c2 ?? stepOf(c);
  if (isBack) {
    const rear = norm("M-1.2 0.34 C-1.3 -0.12 -0.72 -0.28 0 -0.28 C0.72 -0.28 1.3 -0.12 1.2 0.34 Q0.8 0.45 0.44 0.46 C0.42 0.2 -0.42 0.2 -0.44 0.46 Q-0.8 0.45 -1.2 0.34 Z");
    return (
      strap(norm("M-0.5 0.43 Q0 0.48 0.5 0.43"), trim, 1.7) +
      piece(rear, c, sideShade(-0.28), seam("M0 -0.28 L0 0.24 M-0.1 -0.27 C-0.5 -0.15 -0.72 0.02 -0.78 0.42 M0.1 -0.27 C0.5 -0.15 0.72 0.02 0.78 0.42 M-0.52 0.44 C-0.5 0.14 0.5 0.14 0.52 0.44", c, 0.5)) +
      C(CX, Y(-0.28), 1, trim, `stroke-width="${FINE}"`)
    );
  }
  return (
    piece(dome, c, sideShade(-0.28), seam("M0 -0.28 L0 0.2 M-0.1 -0.27 C-0.5 -0.15 -0.76 0.02 -0.82 0.25 M0.1 -0.27 C0.5 -0.15 0.76 0.02 0.82 0.25", c, 0.5)) +
    flat(brim, trim) + clipped(brim, flat(norm("M-1.2 0.38 C-0.5 0.44 0.5 0.44 1.2 0.38 L1.2 0.5 L-1.2 0.5 Z"), shadeOf(trim, 0.26))) + P(brim) +
    C(CX, Y(-0.28), 1, trim, `stroke-width="${FINE}"`)
  );
};

// 비니. 접어 올린 단에 골이 지고 꼭대기에 방울이 달렸다. 포인트 색은 접은 단이다.
const beanie = (c, c2) => {
  const dome = norm("M-1.17 0.24 C-1.28 -0.16 -0.74 -0.34 0 -0.34 C0.74 -0.34 1.28 -0.16 1.17 0.24 Q0 0.12 -1.17 0.24 Z");
  const cuff = norm("M-1.18 0.13 C-0.6 0.03 0.6 0.03 1.18 0.13 C1.27 0.2 1.28 0.3 1.21 0.37 C0.6 0.285 -0.6 0.285 -1.21 0.37 C-1.28 0.3 -1.27 0.2 -1.18 0.13 Z");
  const fold = c2 ?? stepOf(c, 0.9);
  const ribs = [-0.96, -0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72, 0.96].map((x) => `M${x} ${0.09 + x * x * 0.055} L${x * 1.02} ${0.272 + x * x * 0.046}`).join(" ");
  return (
    fluff(CX, Y(-0.38), h * 0.125, CREAM) +
    piece(dome, c, sideShade(-0.34), seam("M-0.5 0.1 C-0.54 -0.1 -0.4 -0.24 -0.14 -0.33 M0 0.1 L0 -0.33 M0.5 0.1 C0.54 -0.1 0.4 -0.24 0.14 -0.33", c, 0.35)) +
    piece(cuff, fold, sideShade(0), seam(ribs, fold, 0.5))
  );
};

// 베레모. 왼쪽으로 처진 납작한 모자에 짧은 꼭지가 달렸다.
const beret = (c) =>
  piece(norm("M-0.16 -0.34 C-0.14 -0.42 -0.1 -0.46 -0.02 -0.5 L0.08 -0.47 C0.03 -0.43 0.02 -0.4 0.02 -0.34 Z"), c) +
  piece(
    norm("M-1.18 0.24 C-1.52 0.2 -1.54 -0.08 -1.14 -0.22 C-0.66 -0.38 0.3 -0.42 0.82 -0.3 C1.22 -0.2 1.3 -0.02 1.12 0.08 C0.5 0 -0.5 0.05 -1.18 0.24 Z"),
    c,
    norm("M1.3 -0.45 L0.72 -0.45 C1.06 -0.24 0.9 -0.11 0.2 -0.1 C-0.4 -0.09 -1 0 -1.5 0.13 L-1.5 0.3 L1.3 0.3 Z"),
    flat(norm("M-1.3 0.27 C-0.5 0.05 0.5 0 1.2 0.09 L1.2 0.025 C0.5 -0.06 -0.5 -0.015 -1.3 0.195 Z"), shadeOf(c, 0.42)) + seam("M-1.3 0.195 C-0.5 -0.015 0.5 -0.06 1.2 0.025", c, 0.7) + seam("M-0.98 0.06 C-1.16 0.02 -1.24 -0.04 -1.24 -0.1 M-0.62 -0.02 C-0.72 -0.06 -0.76 -0.1 -0.76 -0.15", c),
  );

// 밀짚모자. 챙이 머리의 한 배 반 넘게 넓고 리본 띠를 둘렀다. 포인트 색은 리본 띠다.
const straw = (c, c2) => {
  const brim = norm("M-1.68 0.27 C-1.46 0.12 -0.8 0.06 0 0.06 C0.8 0.06 1.46 0.12 1.68 0.27 C1.54 0.37 0.9 0.43 0 0.43 C-0.9 0.43 -1.54 0.37 -1.68 0.27 Z");
  const crown = norm("M-1.09 0.2 C-1.14 -0.1 -1.0 -0.36 -0.5 -0.4 C-0.2 -0.425 0.2 -0.425 0.5 -0.4 C1.0 -0.36 1.14 -0.1 1.09 0.2 C0.6 0.29 -0.6 0.29 -1.09 0.2 Z");
  const ribbon = c2 ?? accentOn(c);
  const plaits = [-1.3, -0.95, -0.55, -0.15, 0.25, 0.65, 1.05].map((x) => `M${x} ${0.345 - x * x * 0.035} L${x + 0.1} ${0.395 - x * x * 0.045}`).join(" ");
  const band = norm("M-1.14 0.02 C-0.6 0.12 0.6 0.12 1.14 0.02 L1.14 0.19 C0.6 0.29 -0.6 0.29 -1.14 0.19 Z");
  return (
    piece(brim, c, norm("M0.7 0 C1.1 0.2 0.9 0.36 0.4 0.5 L1.7 0.5 L1.7 0 Z"), seam(`M-1.42 0.29 C-0.9 0.375 0.9 0.375 1.42 0.29 ${plaits}`, c)) +
    piece(crown, c, sideShade(-0.41), seam("M-1.0 -0.14 C-0.5 -0.05 0.5 -0.05 1.0 -0.14 M-0.84 -0.28 C-0.4 -0.21 0.4 -0.21 0.84 -0.28 M-0.5 -0.17 L-0.42 -0.1 M0.1 -0.155 L0.18 -0.085 M-0.2 -0.31 L-0.12 -0.24 M0.42 -0.315 L0.48 -0.25", c) + piece(band, ribbon, sideShade(0))) +
    P(crown)
  );
};

// 벙거지. 위가 판판하고 챙이 아래로 처졌다.
const bucket = (c) => {
  const crown = norm("M-0.84 -0.25 C-0.5 -0.36 0.5 -0.36 0.84 -0.25 C0.98 -0.12 1.07 0.02 1.11 0.18 C0.6 0.26 -0.6 0.26 -1.11 0.18 C-1.07 0.02 -0.98 -0.12 -0.84 -0.25 Z");
  const brim = norm("M-1.1 0.12 C-0.6 0.2 0.6 0.2 1.1 0.12 C1.22 0.19 1.38 0.29 1.47 0.39 C0.9 0.47 -0.9 0.47 -1.47 0.39 C-1.38 0.29 -1.22 0.19 -1.1 0.12 Z");
  return (
    piece(crown, c, sideShade(-0.33), seam("M-0.84 -0.25 C-0.45 -0.165 0.45 -0.165 0.84 -0.25", c, 0.6)) +
    piece(brim, c, norm("M-1.47 0.11 C-0.6 0.235 0.6 0.235 1.47 0.11 L1.47 0.5 L1.0 0.5 C1.14 0.4 1.1 0.3 0.96 0.22 C0.4 0.255 -0.4 0.255 -1.47 0.155 Z"), seam("M-1.25 0.225 C-0.7 0.3 0.7 0.3 1.25 0.225 M-1.37 0.31 C-0.8 0.385 0.8 0.385 1.37 0.31", c))
  );
};

// 왕관. 앞머리 위에 얹고 보석 셋을 박는다.
const crown = (c = YOLK, c2, isBack) => {
  const tips = [[-0.7, -0.37], [0, -0.45], [0.7, -0.37]];
  const gem = (x, y, r, color) => C(X(x), Y(y), n2(h * r), color, `stroke-width="${FINE}"`);
  return (
    piece(
      norm("M-0.58 -0.07 L-0.7 -0.37 L-0.35 -0.22 L0 -0.45 L0.35 -0.22 L0.7 -0.37 L0.58 -0.07 C0.3 -0.015 -0.3 -0.015 -0.58 -0.07 Z"),
      c,
      norm("M0.18 -0.45 L0.3 0 L0.72 0 L0.72 -0.45 Z"),
      seam("M-0.64 -0.13 C-0.3 -0.075 0.3 -0.075 0.64 -0.13", c, 0.6),
    ) +
    tips.map(([x, y]) => gem(x, y, 0.038, c)).join("") + (isBack ? "" : gem(0, -0.195, 0.046, accentOn(c)) + gem(-0.39, -0.175, 0.032, BLUE) + gem(0.39, -0.175, 0.032, BLUE))
  );
};

// 리본. 머리 오른쪽 위에 비스듬히 단다.
const ribbon = (c) => {
  const [x, y] = [0.72, -0.03];
  const flipped = (d, s) => scaled(d, UNIT * s, UNIT, X(x), Y(y));
  const loop = (s) =>
    piece(
      flipped("M0 0 C0.7 -1.0 1.8 -1.65 2.35 -1.25 C2.7 -0.8 2.7 0.75 2.35 1.15 C1.8 1.5 0.7 0.9 0 0 Z", s),
      c,
      flipped("M0 0 C0.8 0.1 1.6 0.5 3 0.3 L3 2 L0 2 Z", s),
      fine(flipped("M0.5 -0.15 C0.9 -0.4 1.2 -0.5 1.5 -0.5 M0.5 0.15 C0.9 0.25 1.1 0.3 1.3 0.45", s), 0.6, FINE, isDeep(c) ? light(c, 0.45) : PEN),
    );
  const tail = (s) => piece(flipped("M0.1 0.1 C0.4 0.9 0.7 1.6 1.0 2.3 L1.35 1.75 L1.95 1.95 C1.5 1.2 1.0 0.5 0.5 0 Z", s), c, flipped("M0 0 L0 2.4 L0.6 2.4 L0.9 0 Z", s));
  return turned(16, x, y, tail(-1) + tail(1) + loop(-1) + loop(1) + piece(pinned(x, y, "M-0.45 -0.5 C-0.2 -0.65 0.2 -0.65 0.45 -0.5 C0.62 -0.2 0.62 0.2 0.45 0.5 C0.2 0.65 -0.2 0.65 -0.45 0.5 C-0.62 0.2 -0.62 -0.2 -0.45 -0.5 Z"), c));
};

/** 동물 귀 머리띠의 띠. 양 끝은 귀 밑에 숨는다 */
const band = (c) => strap(norm("M-0.78 0 C-0.5 -0.08 -0.25 -0.1 0 -0.1 C0.25 -0.1 0.5 -0.08 0.78 0"), c, 1.1);

// 고양이 귀 머리띠
const catears = (c, c2, isBack) =>
  band(c) +
  mirror(
    piece(norm("M-0.28 -0.1 C-0.42 -0.26 -0.64 -0.4 -0.9 -0.45 C-1.06 -0.3 -1.12 -0.1 -1.06 0.09 C-0.84 -0.02 -0.56 -0.09 -0.28 -0.1 Z"), c) +
      (isBack ? "" : flat(norm("M-0.48 -0.135 C-0.58 -0.24 -0.7 -0.32 -0.85 -0.355 C-0.94 -0.25 -0.97 -0.13 -0.95 -0.02 C-0.8 -0.08 -0.64 -0.12 -0.48 -0.135 Z"), BLUSH)),
  );

// 토끼 귀 머리띠. 오른쪽 귀는 끝이 접혔다.
const bunny = (c = "#ffffff", c2, isBack) =>
  band(c) +
  piece(norm("M-0.66 -0.05 C-0.84 -0.26 -0.86 -0.56 -0.56 -0.575 C-0.26 -0.58 -0.16 -0.3 -0.24 -0.085 C-0.38 -0.12 -0.54 -0.1 -0.66 -0.05 Z"), c) +
  (isBack ? "" : flat(norm("M-0.56 -0.13 C-0.68 -0.28 -0.7 -0.49 -0.54 -0.5 C-0.38 -0.5 -0.32 -0.3 -0.36 -0.15 Z"), BLUSH)) +
  piece(norm("M0.24 -0.085 C0.18 -0.3 0.24 -0.5 0.46 -0.53 C0.6 -0.54 0.7 -0.48 0.74 -0.4 C0.76 -0.28 0.74 -0.14 0.66 -0.05 C0.54 -0.1 0.38 -0.12 0.24 -0.085 Z"), c) +
  (isBack ? "" : flat(norm("M0.37 -0.15 C0.34 -0.28 0.36 -0.38 0.46 -0.42 L0.62 -0.36 C0.62 -0.26 0.6 -0.18 0.56 -0.13 Z"), BLUSH)) +
  piece(norm("M0.3 -0.45 C0.38 -0.55 0.62 -0.57 0.82 -0.48 C1.04 -0.38 1.14 -0.22 1.1 -0.1 C0.92 -0.11 0.74 -0.2 0.62 -0.31 C0.52 -0.39 0.42 -0.43 0.3 -0.45 Z"), c, norm("M0.2 -0.44 C0.6 -0.4 0.8 -0.24 1.2 -0.16 L1.2 0 L0.2 0 Z"));

// 고깔. 살짝 기울여 얹는다. 포인트 색은 줄무늬와 방울이다.
const party = (c, c2) => {
  const trim = c2 ?? CREAM;
  const stripe = (y) => flat(norm(`M-0.6 ${y + 0.07} L0.6 ${y - 0.07} L0.6 ${y} L-0.6 ${y + 0.14} Z`), trim);
  const cone = norm("M-0.45 -0.08 L-0.05 -0.49 Q0 -0.53 0.05 -0.49 L0.45 -0.08 C0.24 0 -0.24 0 -0.45 -0.08 Z");
  return turned(8, 0, -0.05, flat(cone, c) + clipped(cone, [-0.1, -0.25, -0.4].map(stripe).join("") + flat(norm("M0.04 -0.53 L0.18 0.1 L0.5 0.1 L0.5 -0.53 Z"), PEN, 0.14)) + P(cone) + fluff(CX, Y(-0.5), h * 0.056, trim, 7));
};

// 새싹. 정수리에서 잎 두 장이 돋는다.
const sprout = () => {
  const leaf = (s, size) => {
    const placed = (d) => scaled(d, UNIT * s * size, UNIT * size, CX, Y(-0.31));
    return piece(placed("M0 0 C-0.5 -1.3 -2.0 -1.9 -3.1 -1.2 C-3.0 0 -1.3 0.8 0 0 Z"), LEAF, placed("M0 0 C-1.0 -0.5 -2.0 -0.9 -3.1 -1.2 L-3.1 1 L0 1 Z")) + fine(placed("M-0.1 -0.05 C-0.9 -0.5 -1.6 -0.75 -2.3 -0.92"), 0.6);
  };
  return strap(norm("M0.02 -0.13 C-0.06 -0.2 0.04 -0.25 0 -0.31"), "#7fb87d", 1) + leaf(-1, 0.86) + leaf(1, 1);
};

// 헤드폰. 띠가 머리 위를 지나고 귀마개가 귀를 덮는다. 포인트 색은 귀에 닿는 쿠션이다.
const headphones = (c, c2) =>
  piece(norm("M-1.25 0.5 C-1.32 0.03 -0.8 -0.225 0 -0.225 C0.8 -0.225 1.32 0.03 1.25 0.5 L1.11 0.5 C1.17 0.08 0.7 -0.145 0 -0.145 C-0.7 -0.145 -1.17 0.08 -1.11 0.5 Z"), c, sideShade(-0.22)) +
  mirror(
    P(norm("M-0.97 0.47 C-0.98 0.41 -1.16 0.41 -1.18 0.46 L-1.18 0.78 C-1.16 0.83 -0.98 0.83 -0.97 0.77 Z"), c2 ?? (isDeep(c) ? light(c, 0.3) : shadeOf(c, 0.5))) +
      piece(norm("M-1.12 0.42 C-1.36 0.39 -1.52 0.47 -1.52 0.62 C-1.52 0.77 -1.36 0.85 -1.12 0.82 Z"), c, norm("M-1.1 0.72 C-1.3 0.76 -1.42 0.7 -1.52 0.6 L-1.52 0.9 L-1.1 0.9 Z")) +
      seam("M-1.3 0.48 C-1.4 0.52 -1.43 0.57 -1.43 0.63", c, 0.5),
  );

// 꽃 핀. 머리 오른쪽에 다섯 장 꽃잎과 잎 하나를 꽂는다.
const flower = (c) => {
  const [x, y] = [0.84, 0.09];
  const petal = pinned(x, y, "M0 0 C-1.2 -0.5 -1.15 -1.75 -0.4 -1.85 Q0 -1.6 0.4 -1.85 C1.15 -1.75 1.2 -0.5 0 0 Z");
  return (
    P(pinned(x, y, "M0.4 0.6 C0.9 2.1 2.0 2.7 2.9 2.5 C3.0 1.5 2.0 0.5 0.4 0.6 Z"), LEAF) + fine(pinned(x, y, "M0.9 1.1 C1.5 1.5 1.9 1.8 2.3 2.1"), 0.6) +
    [0, 72, 144, 216, 288].map((angle) => turned(angle, x, y, P(petal, c))).join("") +
    C(X(x), Y(y), n2(UNIT * 0.85), shadeOf(c), NOSTROKE) + C(X(x), Y(y), n2(UNIT * 0.56), YOLK, `stroke-width="${FINE}"`)
  );
};

export const HAT = {
  none: () => "",
  cap,
  beanie,
  beret,
  straw,
  bucket,
  crown,
  ribbon,
  catears,
  bunny,
  party,
  sprout,
  headphones,
  flower,
  // 곰돌이 후드는 머리 뒤와 앞을 따로 그려야 해서 parts.js가 hoodBack, hoodFront로 직접 그린다.
  bearhood: () => "",
};

/** 왼쪽과 오른쪽이 달라서 뒤에서 보면 뒤집히는 모자 */
const LOPSIDED = new Set(["beret", "ribbon", "flower", "bunny", "party", "sprout"]);
/** 뒤에서 본 모자 */
export const hatRear = (name, c, c2) => {
  const svg = (HAT[name] ?? BATH_HAT[name])(c, c2, true);
  return svg && LOPSIDED.has(name) ? flip(svg) : svg;
};

/** 베레모 안을 지나는 선. 솟은 앞머리가 모자 위로 나오지 않게 이 선 아래만 그린다. 모자보다 바깥은 자르지 않아야 양갈래의 윗부분이 잘려 보이지 않는다 */
const UNDER_BERET = norm("M-6 -6 L-1.3 -6 L-1.3 0.12 C-0.5 -0.06 0.5 -0.1 1.15 -0.05 L1.15 -6 L6 -6 L6 6 L-6 6 Z");
export const underBeret = (svg) => clipped(UNDER_BERET, svg);

/* 만나기에서 물에 들어갈 때만 쓰는 모자. 상점과 꾸미기에는 나오지 않는다. */
export const BATH_HAT = {
  // 머리에 얹은 접은 수건. 탕에 담그지 않으려고 얹는다.
  towel: (c = "#fff7ea", c2) => {
    const d = norm("M-0.58 -0.17 C-0.56 -0.37 0.56 -0.37 0.58 -0.17 L0.62 0.01 C0.2 0.09 -0.2 0.09 -0.62 0.01 Z");
    const stripe = c2 ?? shadeOf(c);
    return flat(d, c) + clipped(d, [-0.4, 0.4].map((x) => `<path d="${norm(`M${x} -0.4 L${x * 1.08} 0.12`)}" fill="none" stroke="${stripe}" stroke-width="1.1"/>`).join("")) + fine(norm("M-0.6 -0.08 C-0.2 0 0.2 0 0.6 -0.08"), 0.45) + P(d);
  },
};
