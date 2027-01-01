// 옷. 몸판(BODY), 소매(SLEEVE), 바지통(LEG)을 옷마다 다르게 골라서 품과 기장이 다른 핏을 만든다.
// 좌표는 parts.js와 같다. 어깨는 (82, 128), 겨드랑이는 (72, 146) 근처이고 턱이 y = 138까지 내려와 목둘레를 덮는다.
import { C, dark, heart, INK, isDeep, light, mirror, NOSTROKE, P, star, thin } from "./draw.js";

const LEATHER = "#42444d", LEATHER_LIGHT = "#5b5d69", LEATHER_SHINE = "#a3a5b3", SILVER = "#e4e5ea", GOLD = "#f6cf5f", DENIM = "#6f8ec6", STITCH = "#f7e3a6", FLEECE = "#fff3df";
/** 상의 색을 안에 받쳐 입은 티에 쓰고 겉옷은 정해진 색으로 그리는 상의 */
export const FIXED_BODY = { leather: LEATHER, denim: DENIM };

// 왼쪽 윤곽만 적으면 오른쪽을 뒤집어 닫는다. 마디는 [x, y] 직선이거나 [x1, y1, x2, y2, x, y] 베지어다. sag는 밑단 가운데가 처지는 폭이다.
const sym = (from, segments, sag = 0) => {
  const points = [from, ...segments.map((s) => s.slice(-2))];
  const [ex, ey] = points.at(-1);
  const bottom = ex === 100 ? "" : ` Q100 ${ey + sag * 2} ${200 - ex} ${ey}`;
  const back = segments.map((s, i) => {
    const [x, y] = points[i];
    return s.length === 2 ? `L${200 - x} ${y}` : `C${200 - s[2]} ${s[3]} ${200 - s[0]} ${s[1]} ${200 - x} ${y}`;
  }).reverse().join(" ");
  return `M${from.join(" ")} ${segments.map((s) => (s.length === 2 ? "L" : "C") + s.join(" ")).join(" ")}${bottom} ${back} Z`;
};

// 천 위의 박음질과 주름. 어두운 천에는 밝은 선을 긋는다.
const seam = (d, c, w = 2, op = 0.4) => thin(d, isDeep(c) ? light(c, 0.42) : dark(c, 0.5), w, op);
const shade = (c, k = 0.86) => (isDeep(c) ? light(c, 0.12) : dark(c, k));

const SHOULDER = [80, 128];
const BODY = {
  slim: sym(SHOULDER, [[74.6, 137, 73.6, 141, 73.6, 146], [73.6, 150, 75.8, 151, 75.8, 155], [75.8, 159, 73.2, 162, 73, 167]], 0.6),
  regular: sym(SHOULDER, [[73.6, 139, 72, 143, 72, 147], [72, 153, 71.2, 158, 71, 167]], 0.6),
  boxy: sym(SHOULDER, [[73, 137, 70.6, 142, 70.2, 147], [69.8, 153, 69, 160, 68.8, 168]], 0.6),
  roomy: sym(SHOULDER, [[72, 137, 69, 143, 68.6, 148], [68.2, 156, 66.6, 164, 66.4, 172]], 0.8),
  // 밑단을 조여서 허리 위로 부푼 몸판. 조임단은 ribHem이 따로 그린다.
  blouson: sym(SHOULDER, [[73, 137, 70.4, 142, 69.8, 147], [68.8, 152, 64.8, 158, 69.6, 163]], 1),
  crop: sym(SHOULDER, [[73, 137, 70.6, 142, 70.2, 147], [69.8, 151, 69.2, 156, 69.2, 160.5]], 0.5),
  tailored: sym(SHOULDER, [[73.4, 138, 72.4, 142, 72.6, 147], [72.8, 150, 75, 151.6, 74.8, 155.4], [74.6, 160, 70.6, 167, 69.4, 174.5]], 0.8),
  long: sym(SHOULDER, [[73, 138, 70.6, 143, 70.4, 149], [70, 160, 67.6, 176, 67, 189]], 0.8),
  flared: sym(SHOULDER, [[73, 138, 71.4, 143, 71.6, 149], [71.8, 152, 72.8, 154, 72.6, 157], [72, 166, 65.6, 177, 63, 189]], 1.4),
  puffy: sym(SHOULDER, [[72, 135, 67.2, 137, 67.4, 144.4], [63.4, 147, 63.4, 153, 66.8, 155.4], [63.2, 158, 63.4, 165, 69.4, 167.6]], 0.8),
};
const PIT = { slim: [73.6, 146], regular: [72, 147], boxy: [70.2, 148], roomy: [68.8, 149.5], blouson: [69.8, 148], crop: [70.2, 148], tailored: [72.6, 146.5], long: [70.4, 148.5], flared: [71.5, 148], puffy: [67.6, 147] };

const body = (fit, c, inner = "") => P(BODY[fit], c) + inner + P(BODY[fit]);
// 밑단을 조이는 단. 세로 골을 넣는다.
const ribHem = (c, top = 162, bottom = 168.5) =>
  P(sym([70.6, top], [[71.4, bottom]], 0.8), c, 'stroke-width="3.2"') + seam(`M79 ${top + 2.4} V${bottom - 1.6} M86 ${top + 2.8} V${bottom - 1.2} M93 ${top + 3} V${bottom - 1} M100 ${top + 3} V${bottom - 1} M107 ${top + 3} V${bottom - 1} M114 ${top + 2.8} V${bottom - 1.2} M121 ${top + 2.4} V${bottom - 1.6}`, c, 1.6, 0.45);

// 소매통. e는 팔꿈치, w는 소매 끝이 보통보다 넓은 폭이다.
const SLEEVE = { slim: { e: -1.6, w: -1.4 }, regular: { e: 0, w: 0 }, loose: { e: 2.8, w: 1.2 }, wide: { e: 3.4, w: 3.4 }, puffy: { e: 5, w: 1.6 } };
const n1 = (v) => Math.round(v * 10) / 10;
const LONG = {
  down: ([px, py], { e, w }) => `M82 128 C${n1(68.6 - e * 0.6)} ${n1(129.4 - e * 0.5)} ${n1(57 - e)} ${n1(142 - e * 0.5)} ${n1(51 - w)} ${n1(156 - w * 0.5)} L${n1(64.5 + w * 0.5)} ${n1(162.5 + w * 0.3)} C${n1(66.6 + e * 0.2)} ${n1(157 + e * 0.4)} ${n1((66 + px) / 2)} ${n1(153 + e * 0.3)} ${px} ${py}`,
  // 물건을 옆으로 들어 올린 팔. 손은 HOLD_HAND 자리에 온다.
  hold: ([px, py], { e, w }) => `M82 128 C${n1(70 - e * 0.3)} ${n1(128.8 - e * 0.5)} ${n1(56 - e * 0.4)} ${n1(135 - e * 0.9)} ${n1(45.5 - w * 0.3)} ${n1(141.5 - w * 0.9)} L${n1(51.5 + w * 0.3)} ${n1(156 + w * 0.7)} C${n1(59 + e * 0.2)} ${n1(153.4 + e * 0.8)} ${n1(px - 5)} ${n1(py + 3.6)} ${px} ${py}`,
  // 두 손으로 가슴 앞에 든 팔. 손은 FRONT_HAND 자리에 온다.
  front: ([px, py], { e, w }) => `M82 128 C${n1(68 - e * 0.4)} ${n1(130 - e * 0.5)} ${n1(54 - e * 0.7)} ${n1(140 - e * 0.3)} ${n1(55 - e * 0.7)} 152 C${n1(56 - e * 0.6)} ${n1(162 + e * 0.3)} 64 ${n1(165.5 + w * 0.5)} 76 ${n1(164.5 + w * 0.5)} L76 ${n1(151 - w * 0.3)} L${px} ${py}`,
};
const SHORT = {
  down: ([px, py], { w }) => `M82 128 C${n1(70.6 - w * 0.4)} ${n1(129.6 - w * 0.2)} ${n1(61 - w * 0.8)} 136 ${n1(56 - w)} ${n1(145.6 + w * 0.2)} L${n1(69.2 - w * 0.1)} ${n1(152.6 + w * 0.5)} C${n1(70 - w * 0.1)} ${n1(150.6 + w * 0.4)} ${n1(px - 0.8)} ${n1(py + 2)} ${px} ${py}`,
  hold: ([px, py], { w }) => `M82 128 C${n1(72 - w * 0.2)} 128.8 ${n1(63 - w * 0.6)} ${n1(131.6 - w * 0.2)} ${n1(56.5 - w)} ${n1(135.6 - w * 0.1)} L${n1(62.4 - w * 0.6)} ${n1(150.4 + w * 0.5)} C${n1(66 - w * 0.4)} ${n1(149.2 + w * 0.6)} ${n1(px - 2)} ${n1(py + 0.8)} ${px} ${py}`,
  front: ([px, py], { w }) => `M82 128 C${n1(70 - w * 0.3)} 129.8 ${n1(60.6 - w * 0.8)} 136 ${n1(57.6 - w)} ${n1(145.6 + w * 0.3)} L${n1(71 - w * 0.3)} ${n1(150.6 + w * 0.5)} L${px} ${py}`,
};
const BARE = {
  down: "M72 134 C61 141 54 151 51.5 160 C49 170 62 173.5 65.5 164.5 C67.5 157 70 151 72.6 146",
  hold: "M72 134 C62 137 52 141 46 144 L51.5 157.5 C58 155 66 151 72.6 146",
  front: "M64 140 C54 146 53 160 64 164.5 L76 164.5 L76 151 L72.6 146",
};
/** 짧은 소매 밑으로 보이는 맨팔. 위쪽 끝이 소매 안에서 끝나야 겨드랑이로 삐져나오지 않는다 */
const UNDER = {
  down: "M66 138.6 C59.6 144 54 151 51.5 160 C49 170 62 173.5 65.5 164.5 C66.6 160 67.6 156 68.8 151.6",
  hold: "M66 135.6 C58 138.6 51 142 46 144 L51.5 157.5 C55.6 155.6 59.6 153.4 63.4 151",
  front: BARE.front,
};
const flip = (inner) => `<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;
const open = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
// 몸판의 어깨 테두리를 소매 색으로 덮어서 어깨선이 팔 바깥선으로 이어지게 한다. 끝이 잘린(butt) 선이라는 것으로 rig.ts가 알아본다.
const shoulderCover = (c, [px, py]) => `<path d="M81 126 C76.5 133 ${n1(px + 1.6)} 138 ${n1(px + 0.4)} ${n1(py - 1.6)}" fill="none" stroke="${c}" stroke-width="6.6" stroke-linecap="butt"/>`;

// 손목의 가운데와 팔이 뻗는 방향. 소매 끝에 두르는 단을 여기에 맞춘다. 앞으로 모은 팔(front)은 손과 물건에 가려서 그리지 않는다.
const WRIST = { down: [57.6, 159.2, -0.434, 0.901], hold: [48.6, 148.8, -0.925, 0.38] };
const band = (pose, from, to, half, c, extra = 'stroke-width="3.2"') => {
  if (!WRIST[pose]) return "";
  const [x, y, dx, dy] = WRIST[pose];
  const at = (along, side) => `${n1(x + dx * along - dy * side)} ${n1(y + dy * along + dx * side)}`;
  return P(`M${at(from, half)} L${at(to, half * 0.96)} L${at(to, -half * 0.96)} L${at(from, -half)} Z`, c, extra);
};
// 소매를 따라 내려가는 줄, 가로지르는 줄, 어깨 아래로 내려온 박음질
const ALONG = { down: "M78 133.5 C70 136 62 144.5 57 154", hold: "M79 133 C70 134.5 60 139 51.5 144.5", front: "M79 133.5 C70 136 60 142.5 60.5 152 C61 157.5 66 160.3 72 160" };
const ACROSS = { down: "M59 145.6 L66.6 151.2", hold: "M60.4 137 L63 148.6", front: "M61 141 L69.6 147" };
const DROP = { down: "M69.4 131.6 C67.2 137.6 67.4 143.6 70 149.6", hold: "M68.6 130.6 C66.4 137 66.4 143.6 68.4 150", front: "M69 131.6 C66.8 137.4 67 143 69.4 148.4" };
const FOLD = { down: "M58.6 151.6 Q63 151.4 66.4 154.2 M61.6 146.8 Q65 146.6 67.6 148.8", hold: "M55 143.6 Q57 147.4 56.4 151.6 M61 141.6 Q62.6 145 62.2 148.6", front: "M58.6 150 Q62 151.4 63.4 155" };
// 짧은 소매의 밑단 박음질. 소매 끝에서 소매를 따라 조금 올라간 자리에 긋는다.
const hemline = (pose, { w }) => {
  const [[ox, oy], [ix, iy]] = pose === "down" ? [[56 - w, 145.6 + w * 0.2], [69.2 - w * 0.1, 152.6 + w * 0.5]] : pose === "hold" ? [[56.5 - w, 135.6 - w * 0.1], [62.4 - w * 0.6, 150.4 + w * 0.5]] : [[57.6 - w, 145.6 + w * 0.3], [71 - w * 0.3, 150.6 + w * 0.5]];
  const long = Math.hypot(ix - ox, iy - oy), ux = (ix - ox) / long, uy = (iy - oy) / long;
  return `M${n1(ox + uy * 3.6 + ux * 2.6)} ${n1(oy - ux * 3.6 + uy * 2.6)} L${n1(ix + uy * 3.6 - ux * 3.2)} ${n1(iy - ux * 3.6 - uy * 3.2)}`;
};

const sleeveOf = (pose, c, skin, pit, { cut = "regular", short, bare, rib, cuff, stripe, cross, shine, hem, drop, folds, puff, over }) => {
  const size = SLEEVE[cut];
  if (bare) return open(pose === "down" ? BARE.down : LONG[pose](pit, size), c);
  // 짧은 소매는 겨드랑이를 깊게 파서 소매 밑단과 옆선이 한 줄로 만난다
  if (short) return open(UNDER[pose], skin) + open(SHORT[pose]([pit[0] - 0.2, pit[1] + 2.6], size), c) + (hem ? thin(hemline(pose, size), ...hem) : "") + (drop ? seam(DROP[pose], c, 1.8, 0.4) : "");
  const half = 7 + size.w * 0.5;
  return (
    (pose === "down" ? C(rib ? 56.9 : 57.5, rib ? 165.4 : 163.5, 7.5, skin) : "") +
    (rib ? band(pose, -2, 4.4, 6.2, rib) : "") +
    open(LONG[pose](pit, size), c) +
    (stripe ? thin(ALONG[pose], ...stripe) : "") +
    (cross ? thin(ACROSS[pose], ...cross) + open(LONG[pose](pit, size), "none") : "") +
    (puff ? seam(PUFF[pose], c, 2.2, 0.55) : "") +
    (shine ? `<path d="${ALONG[pose]}" fill="none" stroke="${shine}" stroke-width="2.6" stroke-dasharray="15 4.5 3 80"/>` : "") +
    (cuff ? band(pose, -4.8, 0.6, half + 0.5, cuff) : "") +
    (drop ? seam(DROP[pose], c, 1.8, 0.4) : "") +
    (folds ? seam(FOLD[pose], c, 1.8, 0.36) : "") +
    (over?.[pose] ?? "")
  );
};
const PUFF = { down: "M53.6 146 Q61 148 67.6 154.6 M60.4 136.6 Q66.6 139.6 70 145.4", hold: "M55 135 Q58.6 143.6 58 153.6 M65 130.6 Q68 138 67.6 146.6", front: "M54 146 Q61 147 66.6 151.6 M61 135.4 Q66.6 139 69.6 145" };

/** 두 소매. canvas에서 팔을 따로 움직이도록 몸판과 다른 부위로 나눈다 */
const arms = (fit, po, c, skin, options = {}) =>
  ["l", "r"].map((side, i) => {
    const one = shoulderCover(c, PIT[fit]) + sleeveOf(po[i], c, skin, PIT[fit], options);
    return `<g data-part="arm-${side}">${i ? flip(one) : one}</g>`;
  }).join("");

const crewNeck = (c) => P("M84 130 C90 141 110 141 116 130 L118.5 135 C110 147.5 90 147.5 81.5 135 Z", c, 'stroke-width="3"');
const shirtCollar = (c) => mirror(P("M100 139.4 L89 131.6 L84.4 142.6 L95 150.4 Z", c, 'stroke-width="3"'));
const standCollar = (c) => P("M83 130 C89 142 111 142 117 130 L120 136.5 C111 149.5 89 149.5 80 136.5 Z", c, 'stroke-width="3.4"');
const zipper = (y1, y2, color = "#ffffff") => thin(`M100 ${y1} V${y2}`, INK, 4.4) + thin(`M100 ${y1} V${y2}`, color, 1.7);
const pull = (y) => P(`M97.8 ${y} h4.4 v4.8 h-4.4 Z`, SILVER, 'stroke-width="1.7"');
const button = (x, y, c = "#ffffff", r = 1.8) => C(x, y, r, c, 'stroke-width="1.4"');
// 겉옷 앞을 열어서 보이는 안쪽 옷. 짧은 겉옷 밑으로도 조금 나온다.
const inside = (c, bottom = 167.5) => P(sym([76, 140], [[73.4, bottom]], 0.6), c, 'stroke-width="3.2"');

// 털이나 양털처럼 보송보송한 테두리. 점을 차례로 바깥쪽으로 볼록하게 잇는다(시계 방향).
const fluffy = (points, bend = 0.42) => {
  const closed = [...points, points[0]];
  return `M${points[0].join(" ")} ` + closed.slice(1).map(([x, y], i) => { const [x0, y0] = closed[i]; return `Q${n1((x0 + x) / 2 + (y - y0) * bend)} ${n1((y0 + y) / 2 - (x - x0) * bend)} ${x} ${y}`; }).join(" ") + " Z";
};
const both = (left) => [...left.map(([x, y]) => [200 - x, y]), ...[...left].reverse()];
const FUZZ = "M78 152 q1.6 2 3.4 0 M88 156.6 q1.6 2 3.4 0 M108.6 156.6 q1.6 2 3.4 0 M118.6 152 q1.6 2 3.4 0 M81 161.4 q1.6 2 3.4 0 M115.6 161.4 q1.6 2 3.4 0 M98 162.4 q1.6 2 3.4 0";
const lapel = (c, peak) => mirror(P(peak ? "M88.6 131 L97.4 153 L84.4 148.8 L77.8 141 L85.8 142.6 L83.4 133.6 Z" : "M88.6 131 L99.8 155.4 L83.6 148 L87.2 144.6 L80.6 141.6 L83.2 133.6 Z", c, 'stroke-width="2.8"'));
const vee = (c, y = 156) => P(`M87 130 L113 130 L100 ${y} Z`, c, 'stroke-width="2.8"');
const HOOD_DOWN = "M80.6 131 C86 146 114 146 119.4 131 L126.6 138.4 C119 154 81 154 73.4 138.4 Z";
const strings = (y) => mirror(thin(`M94 145.6 V${y}`, INK, 4.6) + thin(`M94 145.6 V${y}`, "#ffffff", 2) + C(94, y + 1, 2, "#ffffff", 'stroke-width="1.6"'));
const lined = (c, op = 0.4, w = 1.8) => [isDeep(c) ? light(c, 0.42) : dark(c, 0.5), w, op];
const zigzag = (y, h = 3.2, from = 71, to = 129, step = 4.15) => { let d = `M${from} ${y}`; for (let i = 1, x = from + step; x <= to + 0.1; i++, x += step) d += ` L${n1(x)} ${i % 2 ? n1(y + h) : y}`; return d; };

/** 상의. c는 옷 색, c2는 포인트 색이고 겉옷에서는 안에 받쳐 입은 옷 색이다 */
export const TOP = {
  tee: (c, c2, skin, po) =>
    body("boxy", c, seam("M71 164 H129", c, 1.6, 0.35) + seam("M75.4 154 Q79.4 157.6 78 162.4 M124.6 154 Q120.6 157.6 122 162.4", c, 1.8, 0.28)) +
    arms("boxy", po, c, skin, { short: true, cut: "wide", hem: lined(c) }) + crewNeck(shade(c, 0.92)),
  stripe: (c, c2, skin, po) =>
    body("regular", c, thin("M72 147.4 H128 M71.6 154 H128.4 M71 160.6 H129", c2 ?? INK, 3)) +
    arms("regular", po, c, skin, { short: true, cut: "loose", hem: [c2 ?? INK, 3] }) + crewNeck(c2 ?? shade(c)),
  long: (c, c2, skin, po) =>
    body("slim", c, seam("M75 163.6 H125", c, 1.6, 0.35) + seam("M77.6 151 Q82 153.6 81.6 157.4 M122.4 151 Q118 153.6 118.4 157.4", c, 1.8, 0.3)) +
    arms("slim", po, c, skin, { cut: "slim", cuff: shade(c, 0.9), folds: true }) + crewNeck(shade(c, 0.9)),
  // 민소매. 어깨끈만 남기고 팔과 어깨는 맨살로 그린다.
  tank: (c, c2, skin, po) =>
    P(BODY.slim, skin) + arms("slim", po, skin, skin, { cut: "slim", bare: true }) +
    P(sym([86.6, 129], [[87.4, 138, 84.6, 145, 74.2, 147.4], [74.4, 150, 75.8, 151.4, 75.8, 155], [75.8, 159, 73.2, 162, 73, 167.4]], 0.6), c) + P("M91.6 130 C93.4 146.4 106.6 146.4 108.4 130 Z", skin, 'stroke-width="3"') + seam("M76 163.8 H124", c, 1.6, 0.35),
  // 후드는 모자를 머리에 쓴 모습이다. 모자는 머리 뒤와 앞을 따로 그려야 해서 character가 그리고, 여기서는 몸통과 끈, 앞주머니만 그린다.
  hoodie: (c, c2, skin, po) =>
    body("blouson", c) + ribHem(shade(c)) + P("M83.6 163.4 L87.8 153.6 Q100 151.8 112.2 153.6 L116.4 163.4 Q100 165.4 83.6 163.4 Z", shade(c, 0.92), 'stroke-width="2.8"') +
    arms("blouson", po, c, skin, { cut: "loose", rib: shade(c), drop: true, folds: true }) + strings(150.6),
  // 맨투맨. 가슴의 하트는 포인트 색이다.
  sweatshirt: (c, c2, skin, po) =>
    body("blouson", c, seam("M74.4 156 Q78.6 158 78 161.6 M125.6 156 Q121.4 158 122 161.6", c, 1.8, 0.3)) + ribHem(shade(c)) +
    arms("blouson", po, c, skin, { cut: "loose", rib: shade(c), drop: true, folds: true }) + seam("M96.4 143.6 L100 148 L103.6 143.6", c, 1.6, 0.5) + crewNeck(shade(c)) + heart(100, 155, 0.72, c2 ?? "#e8695a"),
  // 넥타이는 포인트 색이 있을 때만 맨다. 없으면 단추를 그린다.
  shirt: (c, c2, skin, po) =>
    P(sym(SHOULDER, [[73.6, 139, 72, 143, 72, 147], [72, 153, 72, 158, 71.6, 162.4], [76, 169.4, 88, 170.6, 100, 170.4]]), c) + seam("M97 146 V169.6 M103 146 V169.6", c, 1.6, 0.35) +
    P("M77.6 150.4 h8.6 v7 l-4.3 2.2 l-4.3 -2.2 Z", shade(c, 0.95), 'stroke-width="2"') +
    arms("regular", po, c, skin, { cut: "regular", cuff: light(c, 0.55), folds: true }) +
    (c2 ? P("M97.4 146.4 L102.6 146.4 L104.8 160.6 L100 165.4 L95.2 160.6 Z", c2, 'stroke-width="2.8"') + P("M96.6 142.4 L103.4 142.4 L102.2 148 L97.8 148 Z", c2, 'stroke-width="2.4"') : button(100, 153) + button(100, 160)) +
    shirtCollar("#ffffff"),
  // 체크 셔츠. 체크 줄은 포인트 색이다. 품이 넉넉한 셔츠 자켓처럼 입는다.
  flannel: (c, c2, skin, po) =>
    body("roomy", c, thin("M82 132 V172 M118 132 V172 M68.6 151 H131.4 M67 163.6 H133", c2 ?? "#ffffff", 4, 0.85) + thin("M88 134 V172 M112 134 V172 M68.4 156.4 H131.6 M66.8 169 H133.2 M75.6 140 V172 M124.4 140 V172", dark(c, 0.6), 1.5, 0.75)) +
    seam("M100 146 V172", c, 2.2, 0.8) + arms("roomy", po, c, skin, { cut: "loose", stripe: [c2 ?? "#ffffff", 3.4, 0.85], cross: [c2 ?? "#ffffff", 3.4, 0.85], cuff: shade(c), drop: true }) +
    mirror(P("M75.4 150.6 h10.4 v3.4 l-5.2 2.4 l-5.2 -2.4 Z", shade(c, 0.9), 'stroke-width="2"')) + button(100, 153) + button(100, 161.4) + shirtCollar(shade(c, 0.92)),
  sweater: (c, c2, skin, po) =>
    body("blouson", c, thin("M69 153 H131", c2 ?? shade(c), 4.4) + seam("M69 148.6 H131 M68 157.4 H132", c, 1.5, 0.35)) + ribHem(c2 ?? shade(c)) +
    arms("blouson", po, c, skin, { cut: "loose", rib: c2 ?? shade(c), drop: true }) + crewNeck(c2 ?? shade(c)),
  turtleneck: (c, c2, skin, po) =>
    body("slim", c, seam("M80.6 146 V167 M87 149 V167 M93.5 150 V167 M100 151 V167 M106.5 150 V167 M113 149 V167 M119.4 146 V167", c, 1.6, 0.32)) + arms("slim", po, c, skin, { cut: "slim", cuff: shade(c, 0.9) }) +
    P("M82 129 C80.6 139 83.6 146 91 148.6 C97 150.4 103 150.4 109 148.6 C116.4 146 119.4 139 118 129 Z", c) + seam("M85.4 142.4 C94 147.4 106 147.4 114.6 142.4", c, 2, 0.5),
  cardigan: (c, c2, skin, po) =>
    body("roomy", c, seam("M72 155 V167 M128 155 V167", c, 1.6, 0.3)) + P(sym([66.8, 166.4], [[66.4, 172.6]], 0.8), shade(c), 'stroke-width="3"') +
    mirror(P("M72.6 157.4 h12.6 v9.6 h-12.6 Z", shade(c, 0.94), 'stroke-width="2.4"') + thin("M72.6 160 h12.6", c2 ?? "#ffffff", 1.8)) +
    arms("roomy", po, c, skin, { cut: "loose", rib: shade(c), drop: true }) + P("M87 130 L113 130 L100 158 Z", "#ffffff", NOSTROKE) +
    thin("M87 130 L100 158 L113 130 M100 158 V173", INK, 7.2) + thin("M87 130 L100 158 L113 130 M100 158 V172.4", c2 ?? "#ffffff", 3.4) + C(100, 161, 1.5, INK, NOSTROKE) + C(100, 167.4, 1.5, INK, NOSTROKE),
  // 니트 조끼. 흰 셔츠 위에 입고, 브이넥 테두리와 밑단 줄은 포인트 색이다.
  vest: (c, c2, skin, po) =>
    P(BODY.regular, "#ffffff") + arms("regular", po, "#ffffff", skin, { cut: "loose", cuff: "#ffffff", folds: true }) +
    P(sym([85, 129], [[79.6, 134, 77.6, 141, 77.4, 148.4], [73.4, 150, 71, 156, 70.6, 168.4]], 0.6), c) + thin("M72.4 163.6 H127.6", c2 ?? "#ffffff", 2.8) + seam("M86 150 l3 3 l-3 3 l-3 -3 Z M114 150 l3 3 l-3 3 l-3 -3 Z M100 158 l3 3 l-3 3 l-3 -3 Z", c, 1.7, 0.55) +
    P("M88 130 L112 130 L100 155 Z", "#ffffff", NOSTROKE) + thin("M88 130 L100 155 L112 130", INK, 7.2) + thin("M88 130 L100 155 L112 130", c2 ?? "#ffffff", 3.4) + shirtCollar("#ffffff"),
  // 져지(트랙 재킷). 소매 줄은 포인트 색이다.
  jersey: (c, c2, skin, po) =>
    body("blouson", c, thin("M69.6 151.4 L86 148 M130.4 151.4 L114 148", c2 ?? "#ffffff", 3.2)) + ribHem(shade(c)) +
    arms("blouson", po, c, skin, { cut: "loose", rib: shade(c), stripe: [c2 ?? "#ffffff", 3.6] }) + standCollar(c) + thin("M84 138.6 C92 147.4 108 147.4 116 138.6", c2 ?? "#ffffff", 1.7) + zipper(142, 168) + pull(148),
  // 야구 점퍼. 몸통은 상의 색, 소매와 가슴의 별은 포인트 색이다.
  varsity: (c, c2, skin, po) =>
    body("blouson", c) + mirror(thin("M76 160.4 L80.6 153", INK, 4.2) + thin("M76 160.4 L80.6 153", c2 ?? "#fff6ec", 1.8)) + ribHem(shade(c, 0.78)) + thin("M71.4 165 Q100 166.6 128.6 165", c2 ?? "#fff6ec", 1.6) +
    arms("blouson", po, c2 ?? "#fff6ec", skin, { cut: "loose", rib: shade(c, 0.78), drop: true, folds: true }) + standCollar(shade(c, 0.78)) + thin("M84 139.4 C92 147.8 108 147.8 116 139.4", c2 ?? "#fff6ec", 1.6) +
    seam("M100 148 V162", c, 2, 0.6) + button(100, 151) + button(100, 156) + button(100, 161) + P(star(87, 151.4, 5), c2 ?? "#fff6ec", 'stroke-width="1.8"'),
  // 청자켓은 청색으로만 그리고, 상의 색은 안에 받쳐 입은 티에 쓴다. 허리에서 끊기는 기장이라 티가 밑으로 보인다.
  denim: (c, c2, skin, po) =>
    inside(c) + body("crop", DENIM) + P("M90 131 L110 131 L107.4 161.4 L92.6 161.4 Z", c, 'stroke-width="2.8"') + mirror(P("M69.4 156 L92.6 156.8 L92.6 161.6 L69.2 160.8 Z", dark(DENIM, 0.86), 'stroke-width="2.6"')) +
    mirror(P("M76 147.4 h11 v3 l-5.5 2.8 l-5.5 -2.8 Z", light(DENIM, 0.24), 'stroke-width="2.2"') + C(81.5, 149.4, 1.2, GOLD, NOSTROKE) + thin("M78.4 153 L80 156 M85 153 L84 156 M90 148 L91.4 156", STITCH, 1.4, 0.95)) +
    arms("crop", po, DENIM, skin, { cut: "regular", cuff: dark(DENIM, 0.86), drop: true, folds: true }) + mirror(P("M90 131 L97 146.6 L84.6 146 L79 136.6 Z", light(DENIM, 0.24), 'stroke-width="2.8"')),
  // 라이더 자켓. 앞을 열어 입어서 안에 받쳐 입은 티가 보이고, 상의 색은 그 티에 쓴다. 가죽은 검은색으로만 그린다.
  leather: (c, c2, skin, po) =>
    inside(c) + body("crop", LEATHER) + P("M90 131 L110 131 L109.4 161.4 L91.6 161.4 Z", c, 'stroke-width="2.8"') +
    mirror(P("M69.4 156 L91.6 156.8 L91.6 162 L69.2 161 Z", LEATHER_LIGHT, 'stroke-width="2.4"') + thin("M91 148 V161", SILVER, 1.6)) + P("M110 155.4 h6.4 v7.6 h-6.4 Z", SILVER, 'stroke-width="1.9"') + thin("M75 152.6 L83 149", SILVER, 1.7) +
    arms("crop", po, LEATHER, skin, { cut: "slim", shine: LEATHER_SHINE, cuff: LEATHER_LIGHT }) +
    mirror(P("M90 131.4 L75.6 139.6 L81 143.4 L77.6 147 L91.2 154.4 Z", LEATHER_LIGHT, 'stroke-width="2.6"') + C(79.8, 140.6, 1.4, SILVER, NOSTROKE)),
  // 패딩. 칸마다 부푼 윤곽과 누빔선으로 빵빵한 모양을 낸다.
  padding: (c, c2, skin, po) =>
    body("puffy", c, seam("M67.6 145.4 Q100 151 132.4 145.4 M66.8 155.6 Q100 161 133.2 155.6", c, 2.4, 0.6) + thin("M72.6 149 q4 2 9 2.6 M72 159.4 q4 2 9 2.6", "#ffffff", 2.2, 0.45)) +
    arms("puffy", po, c, skin, { cut: "puffy", rib: shade(c), puff: true }) + P("M80.4 129 C80 139 84 146 91.6 148.4 C97 150 103 150 108.4 148.4 C116 146 120 139 119.6 129 Z", c, 'stroke-width="3.4"') + seam("M83 139.6 C92 147 108 147 117 139.6", c, 2, 0.6) + zipper(143, 168) + pull(150),
  // 코트. 한 줄 단추로 곧게 떨어지고 무릎까지 온다. 안에 받쳐 입은 옷은 포인트 색이다.
  coat: (c, c2, skin, po) =>
    body("long", c, seam("M100 155 C100.6 166 101.6 178 102.6 190", c, 2.2, 0.75) + mirror(seam("M75.6 171.4 L83.4 168.6", c, 3, 0.7))) + arms("long", po, c, skin, { cut: "regular", folds: true }) +
    vee(c2 ?? "#ffffff", 156) + lapel(shade(c, 0.9)) + button(100, 160.4, dark(c, 0.55), 2) + button(100.6, 168.4, dark(c, 0.55), 2) + button(101.2, 176.4, dark(c, 0.55), 2),
  sailor: (c, c2, skin, po) =>
    body("boxy", "#ffffff", thin("M70 163 H130", c, 2.6)) + arms("boxy", po, "#ffffff", skin, { short: true, cut: "loose", hem: [c, 3.2] }) + P("M75.4 130 L100 153.4 L124.6 130 L116 124 L100 139 L84 124 Z", c, 'stroke-width="3.2"') + thin("M81.4 132 L100 149.6 L118.6 132", "#ffffff", 1.7) +
    P("M95.5 151 L104.5 151 L109 163 L100 158.5 L91 163 Z", c2 ?? "#e8695a", 'stroke-width="2.8"') + C(100, 152, 2.6, c2 ?? "#e8695a", 'stroke-width="2.4"'),
  dress: (c, c2, skin, po) =>
    P(sym(SHOULDER, [[74.6, 137, 73.8, 142, 74, 147], [74.4, 150, 76.6, 151.6, 76.4, 154.4], [70, 164, 63, 176, 60, 187.4]], 3), c) + seam("M86 158 C83 168 80 180 78.4 191.6 M100 158 V193.6 M114 158 C117 168 120 180 121.6 191.6", c, 2, 0.4) +
    (c2 ? thin("M62.4 181.4 Q100 193.4 137.6 181.4", c2, 3.4) : "") + P("M76 153 Q100 157 124 153 L124.6 157.6 Q100 161.6 75.4 157.6 Z", c2 ?? shade(c), 'stroke-width="2.6"') +
    arms("slim", po, c, skin, { short: true, cut: "puffy", hem: c2 ? [c2, 3] : lined(c) }) + mirror(P("M100 140 C95 140 88.5 137 85 133 C82.5 140 86 147.5 93 148.5 C97 148.5 99.6 145 100 140 Z", "#ffffff", 'stroke-width="2.8"')),
  raincoat: (c, c2, skin, po) =>
    body("flared", c, seam("M100 146 V190", c, 2.4, 0.7) + mirror(P("M73.4 168 h13 v4.8 h-13 Z", shade(c, 0.9), 'stroke-width="2.4"'))) + arms("flared", po, c, skin, { cut: "loose", cuff: shade(c, 0.9) }) + P(HOOD_DOWN, shade(c, 0.92), 'stroke-width="3.2"') +
    button(96, 156, INK, 1.2) + button(96, 166, INK, 1.2) + button(96, 176, INK, 1.2),

  // 테일러드 자켓. 어깨선이 어깨에 딱 맞고 허리를 살짝 잡는다.
  blazer: (c, c2, skin, po) =>
    body("tailored", c, seam("M100 157 C100.6 163 102 170 105 176", c, 2, 0.75) + mirror(P("M75.4 162.6 h10 v3.4 h-10 Z", shade(c, 0.92), 'stroke-width="2"')) + seam("M111.6 150.6 l7 -1", c, 2.4, 0.7)) + arms("tailored", po, c, skin, { cut: "regular", folds: true }) +
    vee(c2 ?? "#ffffff", 156.6) + lapel(shade(c, 0.88)) + button(100, 159.4, dark(c, 0.55), 1.9) + button(100.8, 166, dark(c, 0.55), 1.9),
  // 더블 코트. 단추를 높게 두 줄로 잠그고 몸에 붙어 길게 떨어진다.
  doublecoat: (c, c2, skin, po) =>
    body("long", c, seam("M106.8 152 C107.4 164 108 178 108.6 190", c, 2.2, 0.75) + mirror(P("M74 170.4 h10.4 v3.8 h-10.4 Z", shade(c, 0.92), 'stroke-width="2"'))) + arms("long", po, c, skin, { cut: "regular", folds: true }) + vee(c2 ?? "#ffffff", 154) + lapel(shade(c, 0.86), true) +
    [157, 165, 173].map((y) => button(93, y, GOLD, 2.1) + button(105.4, y, GOLD, 2.1)).join(""),
  // 트렌치코트. 허리띠로 조이고 아래로 퍼진다. 앞이 벌어진 곳에 체크 안감이 보인다.
  trench: (c, c2, skin, po) =>
    body("flared", c, P("M101 162 L95 191.6 Q102 192.4 109 191.4 Z", "#f3e3c4", 'stroke-width="2.4"') + thin("M97.4 180 H106.6 M96.4 186 H107.8 M101.6 172 V191", c2 ?? "#e8695a", 1.6, 0.9) + mirror(seam("M74.6 173.6 L82.6 169.6", c, 3, 0.7))) +
    arms("flared", po, c, skin, { cut: "regular", cuff: shade(c, 0.88), folds: true }) + mirror(P("M71.8 131.8 L78.4 128.6 L80.6 133 L73.4 137 Z", shade(c, 0.92), 'stroke-width="2.2"')) +
    vee(c2 ?? "#ffffff", 151) + mirror(P("M88.4 130.6 L98.4 150.6 L86.4 151 L77 143.6 L83 141 L81.6 134 Z", shade(c, 0.92), 'stroke-width="2.8"')) + P("M72.6 154.6 Q100 158.4 127.4 154.6 L127.8 159.8 Q100 163.6 72.2 159.8 Z", shade(c, 0.84), 'stroke-width="2.6"') +
    P("M95.4 155.4 h8.6 v7 h-8.6 Z", shade(c, 0.7), 'stroke-width="2.2"') + mirror(button(90, 167.4, dark(c, 0.5), 1.9) + button(89, 176, dark(c, 0.5), 1.9)),
  // 더플코트. 뿔 단추를 끈에 걸어 잠그고 모자를 뒤로 넘겼다.
  duffle: (c, c2, skin, po) =>
    P(sym(SHOULDER, [[72.4, 138, 69.6, 143, 69.2, 149], [68.8, 160, 66.2, 171, 65.4, 183]], 0.8), c) + seam("M100 146 V184", c, 2.2, 0.75) + mirror(P("M71.4 165.6 h13.4 v11.4 h-13.4 Z M71.4 165.6 h13.4 v3.8 h-13.4 Z", shade(c, 0.94), 'stroke-width="2.2"')) + arms("long", po, c, skin, { cut: "loose", cuff: shade(c, 0.88), folds: true }) +
    [152.4, 160.4, 168.4].map((y) => thin(`M89 ${y} H111`, INK, 4.2) + thin(`M89 ${y} H111`, "#fff3df", 2) + P(`M96 ${y - 1.9} h8 a1.9 1.9 0 0 1 0 3.8 h-8 a1.9 1.9 0 0 1 0 -3.8 Z`, "#b98a62", 'stroke-width="1.8"')).join("") +
    P("M80 129 C86 147.6 114 147.6 120 129 Z", c2 ?? "#ffffff", NOSTROKE) + P(HOOD_DOWN, shade(c, 0.9), 'stroke-width="3.2"'),
  // 언밸런스 코트. 높은 깃과 한쪽으로 감아 여민 앞판, 길이가 다른 밑단이 특징이다. 깃 안쪽은 포인트 색이다.
  asym: (c, c2, skin, po) =>
    P(sym(SHOULDER, [[73, 138, 70.6, 143, 70.4, 149], [70, 160, 68.6, 170, 68, 180]], 0.6), shade(c, 0.88)) + P("M122 134 C116 147 100 157 77 163.4 C75 173 73 184 71 193.4 C82 197.6 92 194 101 189.4 C112 186 122 181 131.6 173.4 C131 163 130.4 154 128.6 147 Z", c, 'stroke-width="3.6"') +
    seam("M81 165.6 C98 162.6 114 156.6 126.6 147.6 M80.6 169 C100 169 117 164.6 129.6 157 M80 173 C94 176.6 112 175 126 168.6 M79 177 C83 184 84 189 83 194", c, 2, 0.6) + arms("long", po, c, skin, { cut: "slim", folds: true }) +
    P("M80 128 C78.6 140 83 148 91.4 150.6 C101 153 113 149.6 119 141 C121 137 121.4 132 121 128 Z", c, 'stroke-width="3.4"') + P("M86 131 C91 146 109 146 115 131 Z", c2 ?? "#ffffff", 'stroke-width="2.4"') + seam("M84.6 143.4 C91 150 106 150.6 117 143", c, 1.8, 0.6) + C(79.4, 166, 3, SILVER, 'stroke-width="2"'),
  // 무스탕. 깃과 소매 끝, 밑단에 양털이 드러난다.
  shearling: (c, c2, skin, po) =>
    body("blouson", c, seam("M79 146 C78 152 77 157 76.6 162 M121 146 C122 152 123 157 123.4 162", c, 2, 0.5)) + P(sym([69.6, 161], [[66.4, 163, 66.8, 169.4, 71, 169.8], [74, 171.8, 78, 171.6, 80.6, 170.4], [84, 172.6, 88.6, 172.4, 91.4, 170.8], [94, 172.4, 97.4, 172.6, 100, 171.2]], 0).replace(" Z", " Q100 163.4 69.6 161 Z"), FLEECE, 'stroke-width="3"') + seam("M78 166.6 q1.6 1.8 3.4 0 M90 167.4 q1.6 1.8 3.4 0 M106.6 167.4 q1.6 1.8 3.4 0 M118.6 166.6 q1.6 1.8 3.4 0", FLEECE, 1.7, 0.6) +
    arms("blouson", po, c, skin, { cut: "loose", cuff: FLEECE, drop: true, folds: true }) + vee(c2 ?? "#ffffff", 153) + zipper(153, 163) + mirror(thin("M75.6 157.4 L81 151.6", INK, 2.4, 0.6)) +
    mirror(P(fluffy([[89, 130], [97.6, 151], [91.6, 154.6], [85, 151.6], [79, 148], [74.6, 142], [77.6, 136.6], [81.6, 132]], 0.2), FLEECE, 'stroke-width="2.8"')),
  // 퍼 자켓. 온몸이 보송보송한 짧은 털옷이다.
  fur: (c, c2, skin, po) =>
    P(fluffy(both([[92, 167.6], [84.6, 169.6], [77, 168.6], [69.6, 167.4], [66.6, 161.4], [68.4, 155.4], [66.8, 149.4], [69.6, 143.4], [73, 137], [80, 128]]), 0.3), c, 'stroke-width="3.6"') + seam(FUZZ + " M74 146.6 q1.6 2 3.4 0 M122.6 146.6 q1.6 2 3.4 0 M90 150 q1.6 2 3.4 0 M106.6 150 q1.6 2 3.4 0", c, 1.9, 0.6) + seam("M100 152 V168", c, 2, 0.6) +
    arms("roomy", po, c, skin, { cut: "puffy", over: { down: seam("M62 141.6 q-.6 2.6 1.6 3.4 M57 148.6 q-.6 2.6 1.6 3.4 M64 149.6 q-.6 2.6 1.6 3.4", c, 1.9, 0.6), hold: seam("M66 137.6 q-.6 2.6 1.6 3.4 M57.6 141.6 q-.6 2.6 1.6 3.4", c, 1.9, 0.6), front: seam("M62 141.6 q-.6 2.6 1.6 3.4 M58 150 q-.6 2.6 1.6 3.4", c, 1.9, 0.6) } }) +
    P("M87 130 L113 130 L100 150 Z", c2 ?? "#ffffff", 'stroke-width="2.8"') + mirror(P(fluffy([[88.6, 129], [99.4, 151.6], [92.6, 153.6], [84.6, 150.4], [77.6, 145.4], [75.4, 138], [81, 131.4]], 0.24), light(c, 0.22), 'stroke-width="2.8"')),
  // 트위드 자켓. 깃 없이 목선과 앞섶, 주머니에 포인트 색 테두리를 두른다.
  tweed: (c, c2, skin, po) =>
    body("crop", c, `<path d="M71 144 H129 M71 148.4 H129 M70.6 152.8 H129.4 M70 157.2 H130" fill="none" stroke="${isDeep(c) ? light(c, 0.4) : dark(c, 0.72)}" stroke-width="1.7" stroke-dasharray="2.4 3.4" opacity="0.7"/><path d="M73 146.2 H129 M72.6 150.6 H129 M72 155 H129" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="1.8 4" opacity="0.8"/>`) +
    thin("M70 159.4 Q100 160.6 130 159.4", c2 ?? "#ffffff", 2.4) + P("M97.6 142 h4.8 v18.8 h-4.8 Z", c2 ?? "#ffffff", 'stroke-width="2"') + mirror(P("M76.4 150.6 h11 v6 h-11 Z", c, 'stroke-width="2"') + thin("M77 152 h9.8", c2 ?? "#ffffff", 1.8) + button(81.9, 154.6, GOLD, 1.3)) +
    arms("crop", po, c, skin, { cut: "regular", cuff: c2 ?? "#ffffff", folds: true }) + crewNeck(c2 ?? "#ffffff") + button(100, 149.4, GOLD, 1.7) + button(100, 155.4, GOLD, 1.7),
  // 페플럼 자켓. 허리를 조이고 그 밑이 치맛자락처럼 퍼진다.
  peplum: (c, c2, skin, po) =>
    P(sym(SHOULDER, [[74.6, 137, 73.6, 141, 73.8, 146], [74, 150, 78, 151.6, 78, 155], [75, 159, 66.4, 164, 62.6, 172]], 3), c) + seam("M84.6 157.6 C82 163 79 168 77.6 174.6 M93 158.4 C92 164 91 170 90.6 176.4 M107 158.4 C108 164 109 170 109.4 176.4 M115.4 157.6 C118 163 121 168 122.4 174.6", c, 2, 0.5) + seam("M78 155.6 Q100 159.4 122 155.6", c, 2.6, 0.8) +
    arms("slim", po, c, skin, { cut: "slim", folds: true }) + vee(c2 ?? "#ffffff", 152.6) + mirror(P("M88.6 131 L99.8 152.4 L84.6 147.6 L87.6 144.4 L81 141.6 L83.2 133.6 Z", shade(c, 0.88), 'stroke-width="2.8"')) + button(100, 156.8, GOLD, 2.3),
  // 워크 자켓. 허리에서 끊기는 박시한 기장, 골덴 깃, 지퍼 달린 가슴 주머니가 특징이다. 깃은 포인트 색이다.
  worker: (c, c2, skin, po) =>
    inside("#ffffff") + body("crop", c, seam("M96 146 V160 M104 146 V160", c, 1.4, 0.5) + mirror(thin("M75.4 158 L80.6 151.6", INK, 3) + seam("M73.6 157 L79 150.4", c, 1.3, 0.5))) + thin("M77.6 148 h9.6", INK, 3.4) + thin("M77.6 148 h9.6", SILVER, 1.4) + seam("M69.4 156.6 H76 M130.6 156.6 H124", c, 1.6, 0.6) +
    arms("crop", po, c, skin, { cut: "loose", cuff: shade(c, 0.9), drop: true, folds: true }) + zipper(144, 161) + pull(148) + shirtCollar(c2 ?? "#7a4a32") + mirror(seam("M88.4 136.4 L88 144.6 M92.4 138.4 L92.2 147", c2 ?? "#7a4a32", 1.4, 0.6)),
  // 바람막이. 어깨 쪽 배색은 포인트 색이다.
  wind: (c, c2, skin, po) =>
    body("blouson", c, P("M80 128 C73 137 70.4 142 69.8 147 L100 154.6 L130.2 147 C129.6 142 127 137 120 128 Z", c2 ?? "#ffffff", 'stroke-width="2.6"') + seam("M75 156.6 Q79.6 157.6 80 162 M125 156.6 Q120.4 157.6 120 162 M90 158 Q91.6 160 91 163", c, 1.8, 0.45)) + P(sym([69.8, 161.8], [[71, 166.6]], 0.8), c, 'stroke-width="3"') +
    arms("blouson", po, c, skin, { cut: "loose", rib: c, stripe: [c2 ?? "#ffffff", 3.4], folds: true }) + P("M81 129 C81 139 85 145.6 92 147.8 C97 149.2 103 149.2 108 147.8 C115 145.6 119 139 119 129 Z", c, 'stroke-width="3.2"') + zipper(141, 167) + pull(147) + mirror(thin("M76 166 v4.4", INK, 3.4) + thin("M76 166 v4", "#ffffff", 1.4)),
  // 플리스. 가슴 주머니와 테두리는 포인트 색 나일론이다.
  fleece: (c, c2, skin, po) =>
    P(fluffy(both([[92, 167.8], [84, 168.4], [76, 168], [69, 167], [68.8, 160.6], [69.4, 154], [69.6, 147.6], [71, 141.4], [74.6, 135], [80, 128]]), 0.14), c) + seam(FUZZ, c, 1.8, 0.5) + thin("M70.6 166 Q100 168 129.4 166", c2 ?? "#7f9ccb", 2.8) +
    arms("boxy", po, c, skin, { cut: "wide", cuff: c2 ?? "#7f9ccb", drop: true }) + P("M108.6 148.6 h12.6 v9.4 h-12.6 Z", c2 ?? "#7f9ccb", 'stroke-width="2.4"') + thin("M108.6 151.8 h12.6", INK, 1.8, 0.55) + standCollar(c) + thin("M83.6 139 C91.6 147.8 108.4 147.8 116.4 139", c2 ?? "#7f9ccb", 2) + zipper(142, 157) + pull(155),
  // 후드 집업. 모자를 뒤로 넘기고 지퍼를 조금 내려 안에 입은 티가 보인다.
  ziphood: (c, c2, skin, po) =>
    body("blouson", c, mirror(P("M75.6 163.6 L83.6 153.4 L92 152.6 L95.4 163.6 Z", shade(c, 0.92), 'stroke-width="2.4"'))) + ribHem(shade(c)) + arms("blouson", po, c, skin, { cut: "loose", rib: shade(c), drop: true, folds: true }) + zipper(150, 168) + P("M87 130 L113 130 L100 152 Z", c2 ?? "#ffffff", 'stroke-width="2.8"') +
    mirror(P("M89 129 L100 152 C91 153 80 149 73.4 140 C74.6 135 77 131.6 80.4 129 Z", shade(c, 0.92), 'stroke-width="3"') + thin("M93.6 147.6 V156", INK, 4.2) + thin("M93.6 147.6 V156", "#ffffff", 1.7)) + pull(156),
  // 패딩 조끼. 포인트 색 긴팔 위에 입는다.
  puffervest: (c, c2, skin, po) =>
    P(BODY.regular, c2 ?? "#ffffff") + arms("regular", po, c2 ?? "#ffffff", skin, { cut: "loose", cuff: shade(c2 ?? "#ffffff"), folds: true }) +
    P(sym([83, 128], [[77, 133, 75.4, 139, 75.6, 146], [69.6, 147.6, 69.2, 154, 71, 156], [68.4, 158.4, 68.4, 165, 71, 168]], 0.8), c, 'stroke-width="3.6"') + seam("M75 146.4 Q100 151.4 125 146.4 M71 156.2 Q100 161 129 156.2", c, 2.3, 0.6) + thin("M78.6 150 q4 1.8 8 2.2 M75.6 160 q4 1.8 8 2.2", "#ffffff", 2.1, 0.45) +
    P("M81.4 129 C81 139 85 146 92 148.2 C97 149.8 103 149.8 108 148.2 C115 146 119 139 118.6 129 Z", c, 'stroke-width="3.2"') + seam("M84 139.6 C92.6 146.8 107.4 146.8 116 139.6", c, 2, 0.6) + zipper(143, 168) + pull(150),
  // 노르딕 니트. 가슴의 무늬는 포인트 색이다.
  nordic: (c, c2, skin, po) =>
    body("blouson", c, thin(zigzag(146.6), c2 ?? "#ffffff", 2.4) + thin("M70 153.2 H130", c2 ?? "#ffffff", 1.6) + [78, 89, 100, 111, 122].map((x) => thin(`M${x} 155 v5.2 M${x - 2.4} 156.4 l4.8 2.4 M${x + 2.4} 156.4 l-4.8 2.4`, c2 ?? "#ffffff", 1.5)).join("")) + ribHem(shade(c)) +
    arms("blouson", po, c, skin, { cut: "loose", rib: shade(c), over: { down: thin("M60.4 143.8 L64 143 L63.4 147 L67 146.4 L66.6 150", c2 ?? "#ffffff", 2.2), hold: thin("M62 137 L65 139 L61.6 141.6 L64.8 144 L62.2 147", c2 ?? "#ffffff", 2.2), front: thin("M61.4 141.8 L65 141 L64.4 145 L68 144.4 L68 147.4", c2 ?? "#ffffff", 2.2) } }) + crewNeck(shade(c)),
  // 럭비 티. 굵은 가로줄에 흰 깃을 단다.
  rugby: (c, c2, skin, po) =>
    body("boxy", c, thin("M70 146.4 H130 M69 160.6 H131", c2 ?? "#ffffff", 7)) + arms("boxy", po, c, skin, { cut: "loose", cross: [c2 ?? "#ffffff", 6.4], cuff: "#ffffff", drop: true }) + P("M97 146 h6 v12.4 h-6 Z", "#ffffff", 'stroke-width="2.2"') + button(100, 154.4, "#ffffff", 1.4) + shirtCollar("#ffffff"),
};

// 물에 들어갈 때 입는 차림. 상점에서 팔지 않고 만나기가 잠깐 갈아입혀서 TOP, BOTTOM, HAT과 따로 둔다.
const NAVEL = (skin) => thin("M98.8 152.2 q1.2 1.8 2.4 0", dark(skin, 0.7), 1.8, 0.8);
// 맨살에 비치는 쇄골
const COLLARBONE = (skin) => thin("M86.4 140.6 q5 2.4 10 1.2 M113.6 140.6 q-5 2.4 -10 1.2", dark(skin, 0.74), 1.6, 0.7);
const bareBody = (skin, po) => P(BODY.slim, skin) + arms("slim", po, skin, skin, { cut: "slim", bare: true }) + COLLARBONE(skin);
// 수건 끝의 줄무늬. 몸에 두르면 겹친 자락의 끝을 따라 세로로 선다.
const towelEnd = (y, c2) => thin(`M106.4 ${y} C107.8 ${y + 9} 109.6 ${y + 18} 111.4 ${y + 26} M109.6 ${y} C111 ${y + 9} 112.8 ${y + 18} 114.6 ${y + 26}`, c2, 1.6);
// 겹친 자락의 끝선과, 밑단이 벌어져 다리가 보이는 틈
const towelFlap = (y, c, skin) => thin(`M113.4 ${y} C114.6 ${y + 7} 116.2 ${y + 13} 118 ${y + 17}`, INK, 2, 0.8) + P(`M114.8 188 L118 ${y + 16} L122.6 187.4 Z`, skin, 'stroke-width="2.2"');
const WRAP = sym([74, 147.4], [[73.4, 164, 71.4, 176, 70.4, 186.6]], 1.2);
const WAIST = sym([75, 157], [[72.6, 166, 71, 176, 70.4, 187]], 1.2);
export const BATH_TOP = {
  // 맨몸. 골반에 두른 수건 위로 배꼽이 보인다.
  bare: (c, c2, skin, po) => bareBody(skin, po) + NAVEL(skin),
  // 겨드랑이 아래로 둘러 여민 수건. 가슴 위와 어깨는 맨살이고, 자락 끝을 윗단에 말아 넣는다.
  towelwrap: (c, c2, skin, po) =>
    bareBody(skin, po) + P(WRAP, c) + towelEnd(155, c2 ?? shade(c)) + P(WRAP) +
    seam("M84.6 158 C83.4 168 82.6 177 82 186.4 M94.6 173 C94.2 178 94 183 94 188.4", c, 1.8, 0.32) + towelFlap(153, c, skin) +
    P("M73 146.6 Q100 150.4 127 146.6 L127.4 152.4 Q100 156.4 72.6 152.4 Z", c, 'stroke-width="2.8"') +
    P("M108.4 146.6 C111 144.2 116 144.6 117.6 147.4 C117.4 152 113.4 154.6 109.4 153 Z", c, 'stroke-width="2.4"') + seam("M111.4 147.6 q2.4 1.4 3 4", c, 1.5, 0.5),
};
export const BATH_BOTTOM = {
  // 골반에 둘러 여민 수건. 말아 넣은 자락 끝이 허리 아래로 늘어진다.
  towel: (c, c2, skin) =>
    P(WAIST, c) + towelEnd(163, c2 ?? shade(c)) + P(WAIST) + seam("M86 165 C85 172 84.2 179 83.8 187", c, 1.8, 0.32) + towelFlap(162, c, skin) +
    P("M74 155.4 Q100 159 126 155.4 L126.4 161 Q100 164.6 73.6 161 Z", c, 'stroke-width="2.8"') +
    P("M109.8 156.6 C112.8 155.4 117.4 156.2 118.6 158.8 C119 164.2 115.8 168.4 111.8 167 C109.6 164.8 109.2 160.4 109.8 156.6 Z", c, 'stroke-width="2.4"') + seam("M112.8 158.8 q2 2.6 1.4 5.8", c, 1.5, 0.5),
};
export const BATH_HAT = {
  // 머리에 얹은 접은 수건. 탕에 담그지 않으려고 얹는다.
  towel: (c = "#fff7ea", c2) =>
    P("M75.4 24 C76.4 15.2 123.6 15.2 124.6 24 L126 34 C109 38.8 91 38.8 74 34 Z", c, 'stroke-width="3.4"') +
    thin("M82.4 18.6 L80.8 35.4 M117.6 18.6 L119.2 35.4", c2 ?? shade(c), 2.4) + seam("M75.4 28.8 C91 33.2 109 33.2 124.6 28.8", c, 1.8, 0.45) + seam("M100 17.2 V23", c, 1.8, 0.4),
};

// 바지통. 허벅지는 넉넉하게 두고 무릎 아래로 떨어지는 모양을 바꾼다. 긴 바지는 밑단이 신발 등에 가볍게 닿는다.
const LEG = {
  slim: sym([74, 158], [[73, 164, 73, 171, 74.2, 179], [75, 186, 76.2, 192, 76.6, 198.4], [96.4, 198.4], [97.2, 192, 98.4, 185, 100, 178.5]]),
  straight: sym([74, 158], [[71.8, 164, 70.4, 171, 70.6, 179], [70.8, 187, 71.4, 194, 71.6, 200.8], [98, 200.8], [98.4, 193, 99, 186, 100, 179]]),
  wide: sym([74, 158], [[70.6, 163, 68.4, 170, 67.8, 179], [67.2, 188, 66.4, 196, 66, 203.8], [73, 205.8, 92, 205.8, 99.2, 203.8], [99.2, 196, 99.4, 186, 100, 177]]),
  bootcut: sym([74, 158], [[72.8, 164, 72.6, 171, 74, 179], [75, 186, 71, 195, 67.4, 203.4], [76, 205.4, 92, 205.4, 99, 203.4], [97.8, 196, 98.4, 187, 100, 179]]),
  balloon: sym([74, 158], [[69, 166, 65.8, 175, 67, 184], [67.6, 190, 72, 193.6, 75.6, 194.6], [97.6, 194.6], [99, 190, 99.6, 184, 100, 178]]),
  short: sym([74, 158], [[72, 164, 69.6, 173, 68.6, 187], [98.4, 187], [99, 184, 99.4, 182, 100, 179]]),
};
const pants = (cut, c, inner = "") => P(LEG[cut], c) + inner + seam("M100 168 V176.6", c, 2, 0.5) + P(LEG[cut]);
const POCKET = "M73.6 167.6 q5.6 5.6 12 3";
// 신발 등에 닿아 접힌 주름
const BREAK = "M74.4 194.6 Q81 197.8 88 195.2 M84 189.8 Q89 191.6 94.6 189.4";
const jean = (c) => mirror(thin(POCKET, STITCH, 1.6, 0.95) + thin("M86 168 V171.6", STITCH, 1.4, 0.8));
const rows = (xs, y1, y2) => xs.map((x) => `M${x} ${y1} L${n1(100 + (x - 100) * 1.06)} ${y2}`).join(" ");

/** 하의 */
export const BOTTOM = {
  none: () => "",
  shorts: (c) => pants("short", c, mirror(seam(POCKET, c, 2, 0.45) + seam("M69 183.2 H98.4", c, 1.7, 0.45) + seam("M76 176 Q79.6 178 79 181.6", c, 1.7, 0.3))),
  pants: (c) => pants("straight", c, mirror(seam(POCKET, c, 2, 0.45) + seam(BREAK, c, 1.8, 0.35) + seam("M73.4 197.6 H96.6", c, 1.5, 0.3))),
  // 청바지. 접어 올린 밑단과 주머니 박음질을 그린다.
  jeans: (c) => pants("straight", c, jean(c) + mirror(P("M70.9 192.2 L98.6 192.2 L98.4 200.8 L71.2 200.8 Z", light(c, 0.5), 'stroke-width="2.8"') + thin("M73.4 195.2 H96.6", STITCH, 1.3))),
  // 츄리닝 바지. 통이 넓고 발목을 조이는 밑단에 옆줄이 있다.
  joggers: (c) =>
    pants("balloon", c, mirror(thin("M76 166 C72.4 174 72.6 184.6 78.4 191.6", "#ffffff", 2.8) + seam("M83 189.4 Q86 191.6 86.4 194 M91 188.6 Q93 191 93 194", c, 1.8, 0.45))) + mirror(P("M76.6 194.2 L97.2 194.2 L96.6 200.8 L77.4 200.8 Z", shade(c), 'stroke-width="2.8"')) + thin("M97 168 V174 M103 168 V174", INK, 3.6) + thin("M97 168 V173.6 M103 168 V173.6", "#ffffff", 1.5),
  // 라이더 바지. 가죽 자켓처럼 검은색으로만 그리고, 허벅지의 광택과 무릎의 누빔 줄로 가죽임을 보여 준다.
  leatherpants: () =>
    pants("slim", LEATHER, mirror(thin("M79 168.5 C77.8 172 77.8 175.5 78.4 178.5", LEATHER_SHINE, 2.8) + thin("M76.6 182.4 H97 M77 186 H96.8 M77.4 189.6 H96.8", LEATHER_SHINE, 1.4, 0.8) + thin("M92.8 193.6 V198", LEATHER_SHINE, 2.2))),
  // 슬랙스. 허리 주름을 잡아 허벅지가 넉넉하고 다리 가운데에 주름선이 있다.
  slacks: (c) => pants("straight", c, mirror(seam("M84.8 167 C84.6 180 84.6 192 85 200", c, 2, 0.6) + seam("M79.6 167 L80.6 173.6", c, 1.8, 0.5) + seam("M90.4 196.4 Q93.6 197.8 96.4 196.4", c, 1.6, 0.35))),
  // 카고 바지. 허벅지 옆에 덮개 달린 주머니가 있다.
  cargo: (c) => pants("wide", c, mirror(P("M67.6 177.6 L82.6 177.6 L83 192 L66 192 Z", shade(c, 0.92), 'stroke-width="2.4"') + P("M67.4 177.4 L82.8 177.4 L82.8 182 L67 182 Z", shade(c), 'stroke-width="2.2"') + C(75, 180, 1.1, INK, NOSTROKE) + seam("M88 197.6 Q92 199.6 97 198 M68 201 Q74 203 80 201.4", c, 1.8, 0.4))),
  skirt: (c) =>
    P(sym([77, 158], [[73.6, 168, 66.8, 180, 62, 187.6]], 5), c) + seam("M89 166 L83.4 192.6 M100 166 V194.4 M111 166 L116.6 192.6 M79 168 L70.6 189.6 M121 168 L129.4 189.6", c, 2, 0.5),
  // 체크 치마
  checkskirt: (c) =>
    P(sym([77, 158], [[73.6, 168, 66.8, 180, 62, 187.6]], 5), c) + thin("M89 164 L83.6 192 M111 164 L116.4 192 M70 175.4 Q100 184.6 130 175.4", dark(c, 0.62), 3.4, 0.85) + thin("M100 164 V194 M78 168 L70.4 189 M122 168 L129.6 189 M66 183 Q100 194 134 183", "#ffffff", 1.7, 0.85) +
    P(sym([77, 158], [[73.6, 168, 66.8, 180, 62, 187.6]], 5)) + thin("M112 170.4 l4.6 7", INK, 3.6) + thin("M112 170.4 l4.6 7", GOLD, 1.8),
  // 바지는 상의 밑에, 가슴판과 어깨끈은 character가 상의 위에 overallBib으로 한 번 더 그린다.
  overall: (c) => pants("straight", c, mirror(seam(BREAK, c, 1.8, 0.35) + P("M70.9 192.6 L98.6 192.6 L98.4 200.8 L71.2 200.8 Z", light(c, 0.4), 'stroke-width="2.6"'))),

  // 와이드 데님. 물 빠진 허벅지와 신발을 덮는 밑단
  widedenim: (c) => pants("wide", c, jean(c) + mirror(P("M75 176 C74 182 74 188 76 194 C82 195 86 190 86.6 184 C86.8 179 82 174.6 75 176 Z", light(c, 0.26), NOSTROKE) + seam("M67.6 196.6 Q76 200 84 197.2 M80 194 Q88 197 97 193.6 M66.8 193.6 Q71 195.6 75.6 194.4", c, 1.9, 0.45) + thin("M66.4 200.6 Q82 203.4 98 200.6", STITCH, 1.4, 0.9))),
  // 더블니 팬츠. 앞무릎에 천을 덧대고 옆에 망치 고리가 있다.
  doubleknee: (c) =>
    pants("straight", c, mirror(P("M71 174.6 L97.6 174.6 L98 193.4 L71.2 193.4 Z", shade(c, 0.93), 'stroke-width="2.2"') + seam("M73.6 177 H95.4 M73.8 191 H95.8 M73.4 197.8 H96.4", c, 1.4, 0.6) + seam(POCKET, c, 1.9, 0.6) + [[74.2, 178], [94.6, 178], [74.6, 190], [95, 190]].map(([x, y]) => C(x, y, 0.9, GOLD, NOSTROKE)).join(""))) + thin("M70.6 172 C66.4 173.4 66.8 181 71 182", INK, 4.4) + thin("M70.6 172 C66.4 173.4 66.8 181 71 182", c, 1.6),
  // 코듀로이 팬츠. 세로 골이 촘촘하다.
  corduroy: (c) => pants("straight", c, mirror(seam(rows([75.4, 79.4, 83.4, 87.4, 91.4, 95.4], 167, 199.6), c, 1.6, 0.5))),
  // 부츠컷. 허벅지는 붙고 무릎 아래에서 퍼진다.
  bootcut: (c) => pants("bootcut", c, mirror(seam("M85.6 167 C86 180 84.4 192 83.4 203.6", c, 1.9, 0.55) + seam(POCKET, c, 1.8, 0.4))),
  // 체크 팬츠
  checkpants: (c) => pants("straight", c, mirror(thin("M79 167 L78.6 200 M92 167 L92 200 M71 177.4 H99.6 M71.4 191.4 H98.6", dark(c, 0.62), 2.8, 0.8) + thin("M85.4 167 V200 M71 184.4 H99 M72 197 H98", isDeep(c) ? light(c, 0.5) : "#ffffff", 1.5, 0.85))),
  // 카모 바지. 얼룩은 옷 색에서 밝고 어두운 색을 뽑아 쓴다.
  camo: (c) =>
    pants("wide", c, P("M70 172 C74 168 82 170 83 174 C84 178 77 177 75 181 C72 183 68.6 178 70 172 Z M103 183 C107 179 114 181 115 186 C113 190 107 187 104 190 C101.6 189 101 186 103 183 Z M69 196 C73 192 80 194 82 198 C79 202 72 200 68.4 202 Z M121 171 C126 171 130.6 176 130 181 C126 182 124 177 120.6 177 C118 175 118.6 172 121 171 Z M87 190 C91 187 96.6 190 97 194 C93 197 88 195 87 190 Z", shade(c, 0.66), NOSTROKE) +
      P("M88 171 C92 169 97.6 172 97 177 C93 180 90 176 87 176 C85.6 174 86 172 88 171 Z M70 186 C74 184 80 186 80 190 C76 192 72 190 68.6 191 Z M110 192 C115 190 122 193 123 198 C118 201 112 199 109 197 Z M107 171 C111 169 115.6 172 115 176 C111 178 106.6 176 107 171 Z M124 186 C128 185 131.6 188 132.4 192 C128 193 124 191 124 186 Z", light(c, 0.42), NOSTROKE) + mirror(P("M67.6 178 L82 178 L82.4 191.4 L66.2 191.4 Z M67.4 182 H82.2", "none", 'stroke-width="2.2"'))),
  // 미디 스커트. 무릎 아래까지 곧게 떨어지고 옆이 트였다.
  midiskirt: (c) =>
    P(sym([77, 158], [[73, 164, 71.6, 171, 71.6, 179], [71.6, 187, 72.6, 193, 73.4, 198.4]], 0.8), c) + thin("M80 169 C78.6 177 79 186 80.4 194", "#ffffff", 2.6, 0.4) + seam("M116 198 C115.4 191 113.6 186 111.6 181", c, 2.6, 0.9) + seam("M92 168 C90 178 90.6 190 91.6 198", c, 1.8, 0.35),
  // 데님 롱스커트
  denimskirt: (c) =>
    P(sym([77, 158], [[73, 166, 69.4, 180, 66.6, 197.6]], 1.4), c) + jean(c) + thin("M97 167 V182 M103 167 V182", STITCH, 1.4, 0.9) + P("M100 181 L92.6 199 Q100 199.8 107.4 199 Z", light(c, 0.34), 'stroke-width="2.6"') + thin("M68 193.6 Q80 196 91.6 196.2 M132 193.6 Q120 196 108.4 196.2", STITCH, 1.4, 0.9),
  // 가죽 스커트. 상의처럼 색을 고를 수 있고 앞에 지퍼가 있다.
  leatherskirt: (c) =>
    P(sym([77, 158], [[74, 166, 70.4, 176, 68.6, 185]], 1.6), c) + thin("M79 169 C77 174 75.6 179 75 183", "#ffffff", 2.6, 0.5) + thin("M85 169 V172.6", "#ffffff", 2.2, 0.45) + zipper(166, 186, SILVER) + pull(170) + seam("M116 168 C118 174 119.6 180 120.4 186", c, 1.9, 0.5),
};
