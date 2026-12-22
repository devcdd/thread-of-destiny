// 안경과 선글라스. 눈은 (80, 94)와 (120, 94)에 있고, 얼굴 옆선은 x = 40과 160이다. 왼쪽 알만 그리고 뒤집는다.
import { C, dark, INK, isDeep, light, mirror, NOSTROKE, P, thin } from "./draw.js";

const SILVER = "#d9dbe3", SMOKE = "#3a3b46", AMBER = "#c98a4b";

// 테는 어두운 선 위에 테 색을 얇게 겹쳐서, 밝은 색 테도 얼굴 위에서 또렷하다.
const rim = (d, c, w = 3) => thin(d, INK, w + 2.4) + thin(d, c, w);
const lens = (d, c, op) => `<path d="${d}" fill="${c}" fill-opacity="${op}" stroke="none"/>`;
// 투명한 알은 눈이 흐려지지 않을 만큼만 하얗게 칠한다
const clear = (d) => lens(d, "#ffffff", 0.1);
// 짙은 알은 눈이 비칠 만큼만 가린다. 표정이 보여야 한다.
const shades = (d, c = SMOKE, op = 0.8) => lens(d, c, op);
const glare = (d, w = 2.6, op = 0.75) => thin(d, "#ffffff", w, op);
const temple = (x, y, c, w = 2.6) => rim(`M${x} ${y} L43 ${y - 2.4}`, c, w);
const bridge = (d, c, w) => rim(d, c, w);

const ROUND = "M80 80.4 a13.6 13.6 0 1 1 -0.01 0 Z";
const SQUARE = "M69.4 83.4 H90.4 C93.4 83.4 94.6 85 94.2 87.6 L92.8 97.6 C92.2 101.8 89.8 103.8 85.8 103.8 H74.6 C70.2 103.8 67.4 101.8 66.6 97.6 L64.8 87.8 C64.4 85 66 83.4 69.4 83.4 Z";
const NARROW = "M67.4 87.4 H91.4 C93.4 87.4 94.4 88.6 94.2 90.4 L93.2 97.4 C92.8 99.8 91.2 101 88.8 101 H71.2 C68.6 101 66.8 99.8 66.2 97.4 L64.6 90.4 C64.2 88.6 65.4 87.4 67.4 87.4 Z";
const OVAL = "M80 85.4 C89 85.4 95 89 95 94 C95 99.4 89 103 80 103 C71 103 64.6 99.4 64.6 94 C64.6 89 71 85.4 80 85.4 Z";
const AVIATOR = "M69 83 H90 C94 83 95.6 86 95 90.4 C93.8 99.4 89 107.6 80.4 107.6 C71.4 107.6 65.4 99.4 64 90 C63.4 85.6 65 83 69 83 Z";
const HALF = "M65.4 90 C65.8 99.4 71 105 79.6 105 C88.4 105 93.4 99.4 93.8 90";
const CAT = "M59.6 80.6 C68 82.2 85 83 92.6 85.6 C95.4 87 95 91.4 93.4 95.6 C91 101.8 86.4 104.4 80 104.4 C71.4 104.4 66.4 100 65 93 C64.2 88.6 62.6 84.4 59.6 80.6 Z";
const BIG = "M66.4 81 H91 C94.4 81 95.8 83 95.6 86 L93.6 98 C92.8 102.8 90 105 85.4 105 H73.4 C68.4 105 65.2 102.8 64.2 98 L62 86 C61.6 83 63 81 66.4 81 Z";
const HEART = "M79.6 107.4 C69 101 61.8 94 63.8 86.4 C65.8 79.8 75.4 79.6 79.6 86.6 C83.8 79.6 93.4 79.8 95.4 86.4 C97.4 94 90.2 101 79.6 107.4 Z";
const SHIELD = "M56 84.4 C70 80.4 130 80.4 144 84.4 C146.6 85.4 147 88.4 146 92 C143.4 101.6 136 106.4 124 106.4 C114 106.4 107.4 104 103.6 99 C101.8 96.8 98.2 96.8 96.4 99 C92.6 104 86 106.4 76 106.4 C64 106.4 56.6 101.6 54 92 C53 88.4 53.4 85.4 56 84.4 Z";
const PETALS = "M90.4 93.4 A5.6 5.6 0 1 1 85.2 102.4 A5.6 5.6 0 1 1 74.8 102.4 A5.6 5.6 0 1 1 69.6 93.4 A5.6 5.6 0 1 1 74.8 84.4 A5.6 5.6 0 1 1 85.2 84.4 A5.6 5.6 0 1 1 90.4 93.4 Z";
const PETAL_LENS = "M80 83 a10.4 10.4 0 1 1 -0.01 0 Z";

const pair = (d, c, { w = 3, inner = clear(d), arm = 90, from = 66, bar = "M93.6 91.6 Q100 88 106.4 91.6", barWidth = w, shine = "" }) =>
  mirror(inner + shine + temple(from, arm, c, Math.min(w, 2.8)) + rim(d, c, w)) + bridge(bar, c, barWidth);

/** 안경과 선글라스. c는 테 색이고, 알에 색을 넣는 것은 알에도 쓴다 */
export const GLASSES = {
  none: () => "",
  round: (c) => pair(ROUND, c, { w: 1.6, bar: "M93.4 92.4 Q100 89 106.6 92.4", shine: glare("M72.6 91 Q74 86.4 78 85.4", 2, 0.8) }),
  horn: (c) => pair(SQUARE, c, { w: 4, bar: "M94.4 90 Q100 87.6 105.6 90", shine: glare("M72.6 95 L77 87.6", 2.4, 0.7) }),
  slim: (c) => pair(NARROW, c, { w: 2.8, bar: "M94 91.6 Q100 89.6 106 91.6", shine: glare("M71 96 L74.6 90.6", 2, 0.7) }),
  oval: (c) => pair(OVAL, c, { w: 1.4, arm: 92, from: 65, bar: "M94.6 92 Q100 89.6 105.4 92", shine: glare("M70.4 94 Q71.8 90 76 89", 1.9, 0.8) }),
  metal: (c) => pair(AVIATOR, c, { w: 1, bar: "M93 85.4 H107", shine: glare("M70.6 93 Q70.8 88.4 74 87", 1.9, 0.8) }) + thin("M94.6 92 Q100 88.4 105.4 92", INK, 2),
  // 투명 뿔테. 테 색을 옅게 비치게 칠한다.
  clear: (c) => mirror(clear(SQUARE) + thin("M66.4 89.6 L43 87.2", INK, 4) + thin("M66.4 89.6 L43 87.2", light(c, 0.72), 1.8) + thin(SQUARE, dark(c, 0.62), 6.2, 0.75) + thin(SQUARE, light(c, 0.72), 3.8) + glare("M72.6 95 L77 87.6", 2.4, 0.8)) +
    thin("M94.6 90 Q100 87.6 105.4 90", dark(c, 0.62), 5.6, 0.75) + thin("M94.6 90 Q100 87.6 105.4 90", light(c, 0.72), 3.2),
  // 하금테. 위쪽만 굵은 뿔테이고 아래는 얇은 금속이다.
  browline: (c) => mirror(clear(`${HALF} Z`) + thin(HALF, INK, 2.4) + thin(HALF, SILVER, 0.9) + temple(65.6, 88, c, 2.8) + rim("M65.2 89 C64.8 86.8 65.2 85.2 66.4 84.6 C71.4 83 87.4 83 92.8 84.6 C94 85.2 94.4 86.8 94 89", c, 4.2) + glare("M71.6 96 Q71.4 92.6 73.4 90.8", 1.9, 0.75)) + thin("M94.4 90.4 Q100 87 105.6 90.4", INK, 3.8) + thin("M94.4 90.4 Q100 87 105.6 90.4", SILVER, 1.5),
  cateye: (c) => mirror(clear(CAT) + temple(63, 86, c, 2.6) + rim(CAT, c, 2.8) + P("M58.4 79.4 C66 81.4 76 82.2 84 83 L83.4 86.4 C76 86 69.4 86.4 65.6 88.6 C64 85 61.4 82 58.4 79.4 Z", c, 'stroke-width="1.4"') + C(63.4, 82.6, 1, "#ffffff", NOSTROKE) + glare("M72 97 L76 90.4", 2.1, 0.7)) + bridge("M94 90.6 Q100 88 106 90.6", c, 2.4),

  // 보잉 선글라스. 위가 짙고 아래로 갈수록 옅은 알에 다리를 두 줄로 잇는다.
  aviator: (c) => pair(AVIATOR, c, { w: 1.2, inner: shades(AVIATOR, SMOKE, 0.62) + shades("M69 83 H90 C94 83 95.6 86 95 90.4 L94 95 H65 L64 90 C63.4 85.6 65 83 69 83 Z", SMOKE, 0.5), bar: "M92.6 84.6 H107.4", shine: glare("M70 96 L77.6 86.4 M75.4 97.6 L80.6 91", 2.6, 0.6) }) + thin("M94.8 91.6 Q100 88.4 105.2 91.6", INK, 3) + thin("M94.8 91.6 Q100 88.4 105.2 91.6", c, 1.1),
  square: (c) => pair(BIG, c, { w: 4, inner: shades(BIG), arm: 88, from: 63, bar: "M95.4 88 Q100 85.6 104.6 88", shine: glare("M71 98 L79 86 M77 99.6 L82 92", 2.8, 0.5) }),
  // 알이 작고 납작한 선글라스
  slimsun: (c) => pair(NARROW, c, { w: 2.8, inner: shades(NARROW, SMOKE, 0.86), bar: "M94 91.6 Q100 89.6 106 91.6", shine: glare("M71.4 96.6 L75.4 90.4", 2.2, 0.6) }),
  ovalsun: (c) => pair(OVAL, c, { w: 3.2, inner: shades(OVAL, SMOKE, 0.82), arm: 91, from: 65, bar: "M95 92 Q100 89.6 105 92", shine: glare("M70 96 L75 89", 2.4, 0.6) }),
  // 틴트 선글라스. 얇은 금속 테에 알만 색이 들었고, 어두운 색을 고르면 갈색 알이다.
  tint: (c) => pair(OVAL, SILVER, { w: 1.2, inner: lens(OVAL, isDeep(c) ? AMBER : c, 0.62), arm: 92, from: 65, bar: "M94.6 92 Q100 89.6 105.4 92", shine: glare("M70.4 96 L75.4 89", 2.3, 0.8) }),
  // 고글 선글라스. 앞이 한 장으로 이어진 알이 얼굴 옆까지 감싼다.
  goggle: (c) =>
    mirror(temple(56, 89.6, c, 4)) + shades(SHIELD, isDeep(c) ? SMOKE : dark(c, 0.62), 0.8) + rim(SHIELD, c, 2) + glare("M63 98 L72.6 86.6 M69 100.4 L76.6 91.4", 3, 0.55) + glare("M116 86.6 Q128 86.2 138 88.4", 2.2, 0.5) + thin("M96 85 h8", isDeep(c) ? light(c, 0.5) : "#ffffff", 1.6, 0.8),
  heart: (c) => pair(HEART, c, { w: 3, inner: lens(HEART, isDeep(c) ? SMOKE : dark(c, 0.78), 0.7), arm: 88.6, from: 65, bar: "M94.8 88.6 Q100 86.4 105.2 88.6", shine: glare("M69.4 92 Q69.4 87.4 73 86.2", 2.6, 0.75) }),
  // 꽃 선글라스. 둥근 알을 꽃잎이 두르고 다리 연결부에 진주를 단다.
  petal: (c) =>
    mirror(temple(64, 90.4, c, 2.6) + `<path d="${PETALS} ${PETAL_LENS}" fill="${c}" fill-rule="evenodd" stroke-width="2.4"/>` + lens(PETAL_LENS, isDeep(c) ? SMOKE : dark(c, 0.6), 0.6) + thin(PETAL_LENS, INK, 2.2) + glare("M73.6 94.6 Q74 89.4 78.4 88", 2.4, 0.8)) +
    [96, 100, 104].map((x) => C(x, x === 100 ? 90 : 91, 2, "#fff8ee", 'stroke-width="1.3"')).join(""),
};
