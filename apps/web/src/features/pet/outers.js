// 후드와 앞을 여미는 겉옷. 함수의 꼴은 tops.js와 같다. 머리에 쓴 후드(hoodBack, hoodFront)도 여기서 그린다.
import { CX, hy, M, q } from "./body.js";
import { tucked } from "./bottoms.js";
import { arms, bodice, FIT, neckBand, shadow, shirt, SLEEVE, sleeve, sleeveShade } from "./clothes.js";
import { C, clipped, dark, fine, FINE, flat, isDeep, light, LINE, mirror, mix, P, PEN, shadeOf, star } from "./draw.js";
import { pitOf, tube, WIDE } from "./skin.js";

const { h, a, nw, ys, sw, torso, yw, yc, hw, ua, ease, L } = M;

export const HOODIE = { ...FIT.loose, band: torso * 0.09 };
export const bandLine = ({ hem: [hemX, hemY], band }) => fine(`M${q(-hemX + 0.4, hemY - band)} Q${q(0, hemY - band + 1.6)} ${q(hemX - 0.4, hemY - band)}`, 0.9, FINE * 1.1);
export const ribs = ({ hem: [hemX, hemY], band }) =>
  fine([-0.7, -0.35, 0, 0.35, 0.7].map((t) => `M${q(hemX * t, hemY - band + 1.2 + (1 - t * t) * 0.4)} L${q(hemX * t * 0.97, hemY - 0.3 + (1 - t * t) * 0.6)}`).join(" "), 0.35);

// 후드 티. 모자는 늘 머리에 쓰고 있어서 parts.js가 hoodBack과 hoodFront로 따로 그린다. 포인트 색은 모자 끈과 안감이다.
const hoodie = (c, c2, skin, po) => {
  const [, hemY] = HOODIE.hem;
  const top = yw + torso * 0.08;
  const pocket = `M${q(-hw * 0.62, hemY - HOODIE.band + 0.6)} L${q(-hw * 0.44, top)} L${q(hw * 0.44, top)} L${q(hw * 0.62, hemY - HOODIE.band + 0.6)}`;
  const string = (s) => `M${q(s * nw * 0.9, ys + 1.4)} C${q(s * nw * 1.0, ys + torso * 0.1)} ${q(s * nw * 0.8, ys + torso * 0.16)} ${q(s * nw * 0.92, ys + torso * 0.23)}`;
  const cord = c2 ?? "#fffaf2";
  return (
    shirt(HOODIE, c, { stitch: false, dip: ys + 3.4 }) + bandLine(HOODIE) + ribs(HOODIE) + P(pocket, mix(c, "#3b3a66", 0.06), `stroke-width="${FINE * 1.1}"`) +
    arms(po, skin, sleeve(HOODIE, c, { to: 2.12, cuff: 0.15 })) +
    [-1, 1].map((s) => `<path d="${string(s)}" fill="none" stroke-width="${LINE * 1.5}"/><path d="${string(s)}" fill="none" stroke="${cord}" stroke-width="${LINE * 0.7}"/>`).join("")
  );
};

// 머리에 쓴 모자. 뒤쪽은 머리 뒤를 감싸고, 앞쪽은 얼굴만 내놓고 머리를 덮는다. 상의 후드와 곰돌이 후드가 같이 쓴다.
export const HOOD_OUTER =
  `M${q(0, hy(-0.16))} C${q(a * 0.8, hy(-0.16))} ${q(a * 1.27, hy(0.08))} ${q(a * 1.25, hy(0.5))} C${q(a * 1.24, hy(0.86))} ${q(a * 1.02, hy(1.08))} ${q(a * 0.74, hy(1.18))} ` +
  `L${q(-a * 0.74, hy(1.18))} C${q(-a * 1.02, hy(1.08))} ${q(-a * 1.24, hy(0.86))} ${q(-a * 1.25, hy(0.5))} C${q(-a * 1.27, hy(0.08))} ${q(-a * 0.8, hy(-0.16))} ${q(0, hy(-0.16))} Z`;
const HOOD_WINDOW =
  `M${q(0, hy(0.2))} C${q(a * 0.62, hy(0.2))} ${q(a * 0.94, hy(0.36))} ${q(a * 0.93, hy(0.62))} C${q(a * 0.92, hy(0.86))} ${q(a * 0.52, hy(1.04))} ${q(0, hy(1.04))} ` +
  `C${q(-a * 0.52, hy(1.04))} ${q(-a * 0.92, hy(0.86))} ${q(-a * 0.93, hy(0.62))} C${q(-a * 0.94, hy(0.36))} ${q(-a * 0.62, hy(0.2))} ${q(0, hy(0.2))} Z`;
/** 곰돌이 후드(bear)는 뒤에 귀를 단다 */
export const hoodBack = (c, bear) => (bear ? mirror(C(100 - a * 0.82, hy(-0.02), h * 0.14, c) + C(100 - a * 0.82, hy(-0.01), h * 0.07, light(c, 0.55), 'stroke="none"')) : "") + P(HOOD_OUTER, c);
/** 앞머리(hair)는 얼굴 구멍 안에서만 보이게 잘라서, 삐죽한 머리나 곱슬머리가 모자 밖으로 나오지 않는다 */
export const hoodFront = (c, hair, bear, lining) => {
  const rim = bear ? light(c, 0.55) : (lining ?? dark(c, 0.86));
  const face = bear
    ? `<ellipse cx="100" cy="${hy(0.02)}" rx="${a * 0.19}" ry="${h * 0.06}" fill="${light(c, 0.55)}" stroke-width="${FINE}"/>` + C(100, hy(0), 0.9, PEN, 'stroke="none"') + C(100 - a * 0.32, hy(-0.04), 0.75, PEN, 'stroke="none"') + C(100 + a * 0.32, hy(-0.04), 0.75, PEN, 'stroke="none"')
    : fine(`M${q(0, hy(-0.13))} L${q(0, hy(0.13))}`, 0.35);
  return (
    clipped(HOOD_WINDOW, hair) +
    `<path d="${HOOD_OUTER} ${HOOD_WINDOW}" fill="${c}" fill-rule="evenodd"/>` +
    clipped(HOOD_OUTER, flat(`M${q(a * 0.5, hy(-0.3))} C${q(a * 1.1, hy(0.1))} ${q(a * 1.02, hy(0.8))} ${q(a * 0.5, hy(1.1))} L${q(a * 1.6, hy(1.3))} L${q(a * 1.6, hy(-0.3))} Z`, shadeOf(c))) +
    `<path d="${HOOD_WINDOW}" fill="none" stroke-width="${LINE * 2.5}"/><path d="${HOOD_WINDOW}" fill="none" stroke="${rim}" stroke-width="${LINE * 1.25}"/>` +
    P(HOOD_OUTER) + face
  );
};

/** 어깨선에서 몸통 길이의 k배만큼 내려온 y. 0.5가 허리, 0.84가 골반, 1이 가랑이다 */
export const down = (k) => ys + torso * k;
/** 가랑이에서 다리 길이의 k배만큼 내려온 y. 코트의 기장이다 */
export const below = (k) => yc + L * k;
export const INNER = "#fdfbf8", GOLD = "#f6cf5f", WOOL = "#fff3df";
const SILVER = "#e4e5ea", WOOD = "#b98a62";
// 가죽 자켓과 청자켓은 정해진 색으로만 그리고, 고른 색은 안에 받쳐 입은 티에 쓴다.
export const LEATHER = "#42444d", DENIM = "#6f8ec6", STITCH = "#f7e3a6";
/** 겉감의 색이 정해진 겉옷. 고른 색은 안에 입은 티에 칠한다 */
export const FIXED_OUTER = { denim: DENIM, leather: LEATHER };

/** 바탕에서 k만큼 벗어난 같은 계열의 색. 짙은 옷은 밝은 쪽으로 간다 */
export const toneOf = (c, k = 0.1) => (isDeep(c, 110) ? light(c, k * 1.3) : mix(c, "#3b3a66", k));
/** 천 위의 이음매와 박음질. 짙은 천에는 밝은 선을 긋는다 */
export const seam = (d, c, op = 0.6, w = FINE) => fine(d, op, w, isDeep(c, 100) ? light(c, 0.42) : PEN);
/** 잉크 선을 두른 굵은 줄. 지퍼, 끈, 포인트 색 테두리다 */
export const cord = (d, color, w = LINE) => fine(d, 1, w + LINE * 1.5) + fine(d, 1, w, color);
export const stud = (dx, y, color, r = 1.4) => C(CX + dx, y, r, color, `stroke-width="${FINE * 1.1}"`);
const studs = (dx, rows, color, r) => rows.map((y) => stud(dx, y, color, r)).join("");
/** 가는 선을 두른 조각. 주머니와 덮개다 */
export const patch = (d, c) => P(d, c, `stroke-width="${FINE * 1.2}"`);
export const box = (x0, y0, x1, y1) => `M${q(x0, y0)} L${q(x1, y0)} L${q(x1, y1)} L${q(x0, y1)} Z`;
/** 몸판을 가로지르며 가운데가 sag만큼 처지는 선 */
export const level = (y, sag = 1.8, x = hw * 2) => `M${q(-x, y)} Q${q(0, y + sag * 2)} ${q(x, y)}`;
const zipper = (from, to, pullAt) => cord(`M${q(0, from)} L${q(0, to)}`, SILVER) + patch(box(-1, pullAt, 1, pullAt + 4.4), SILVER);

export const bandFill = ({ hem: [hemX, hemY], band }, color) => flat(`M${q(-hemX - 2, hemY - band)} Q${q(0, hemY - band + 1.6)} ${q(hemX + 2, hemY - band)} L${q(hemX + 2, hemY + 4)} L${q(-hemX - 2, hemY + 4)} Z`, color);
const ringLine = ([outer, inner], width, color) => `<path d="M${q(...outer)} L${q(...inner)}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const ringFill = (ring, from, to, color) => flat(`M${q(...ring(from)[0])} L${q(...ring(from)[1])} L${q(...ring(to)[1])} L${q(...ring(to)[0])} Z`, color);
/** 소매 색과 다른 색 띠를 두른 소매. bands는 [시작, 끝, 색]의 목록이고, 폭이 좁은 띠에는 선을 긋지 않는다 */
const banded = (fit, c, opts, bands) =>
  sleeve(fit, c, {
    cuff: 0,
    ...opts,
    over: (ring) => (opts.over?.(ring) ?? "") + bands.map(([from, to, color]) => ringFill(ring, from, to, color) + (to - from > 0.1 ? ringLine(ring(from), FINE, PEN) : "")).join(""),
  });

/** 여민 앞판 위쪽으로 보이는 안에 받쳐 입은 옷. depth가 여민 자리다 */
const vee = (color, depth, neck = FIT.loose.neck) =>
  P(`M${q(-neck, ys - 0.6)} Q${q(0, down(0.12))} ${q(neck, ys - 0.6)} L${q(0, depth)} Z`, color) + fine(`M${q(-neck * 0.8, ys + 2.6)} Q${q(0, down(0.15))} ${q(neck * 0.8, ys + 2.6)}`, 0.5);
/** 접힌 양쪽 깃. depth는 깃이 만나는 자리고 tip은 깃 끝이 가운데에서 떨어진 거리다. isPeak면 깃 끝이 위로 솟는다 */
const lapels = (c, depth, tip = nw * 2.35, isPeak = false) => {
  const notch = down(0.125);
  return mirror(
    P(`M${q(nw * 1.5, down(0.09))} L${q(tip, notch + (isPeak ? -3.4 : 1.6))} C${q(tip * 0.86, notch + (depth - notch) * 0.45)} ${q(tip * 0.42, depth - 5)} ${q(0.5, depth)} L${q(nw * 1.02, ys + 2.4)} Z`, c) +
      P(`M${q(nw * 1.08, ys - 2.4)} C${q(nw * 1.6, ys - 1.6)} ${q(nw * 2, ys - 0.6)} ${q(nw * 2.2, ys + 1.6)} L${q(Math.min(tip, nw * 2.3), notch - (isPeak ? 3.8 : 1.4))} L${q(nw * 1.5, notch)} L${q(nw * 0.94, ys + 4)} Z`, c),
  );
};
/** 셔츠처럼 접힌 깃. isRibbed면 골덴의 골을 긋는다 */
const pointCollar = (c, isRibbed = false) =>
  mirror(
    P(`M${q(nw * 1.08, ys - 2.4)} C${q(nw * 1.6, ys - 1.8)} ${q(nw * 2.1, ys - 0.8)} ${q(nw * 2.3, ys + 1.2)} L${q(nw * 2.35, down(0.13))} L${q(nw * 0.8, down(0.16))} L${q(nw * 0.98, ys + 3)} Z`, c) +
      (isRibbed ? seam([1.25, 1.6, 1.95].map((k) => `M${q(nw * k, ys + 0.4 + (k - 1.25) * 2)} L${q(nw * (k - 0.06), down(0.125))}`).join(" "), c, 0.6) : ""),
  );
/** 목을 감싸며 선 깃. puff만큼 옆으로 부푼다 */
const standCollar = (c, puff = 0) => {
  const [topX, endX] = [nw * 1.42 + puff * 0.4, nw * 1.9 + puff * 0.5];
  return P(
    `M${q(-topX, ys - 5.4)} C${q(-topX - 1.4 - puff, ys - 4)} ${q(-endX - puff, ys)} ${q(-endX, ys + 2.6)} Q${q(0, down(0.17))} ${q(endX, ys + 2.6)} C${q(endX + puff, ys)} ${q(topX + 1.4 + puff, ys - 4)} ${q(topX, ys - 5.4)} Q${q(0, ys - 1.4)} ${q(-topX, ys - 5.4)} Z`,
    c,
  );
};
/** 뒤로 넘겨 목둘레에 얹힌 모자. lining은 목 쪽으로 보이는 안감이다 */
const droppedHood = (c, lining = toneOf(c, 0.24)) => {
  const edge = `C${q(nw * 0.9, down(0.15))} ${q(nw * 1.34, ys + 3)} ${q(nw * 1.16, ys - 4)}`;
  return mirror(
    P(`M${q(0, down(0.17))} ${edge} C${q(nw * 1.9, ys - 7.4)} ${q(nw * 3, ys - 4)} ${q(nw * 2.95, ys + 3)} C${q(nw * 2.9, down(0.13))} ${q(nw * 1.5, down(0.2))} ${q(0, down(0.235))} Z`, c) +
      patch(`M${q(0, down(0.17))} ${edge} C${q(nw * 1.5, ys - 5.4)} ${q(nw * 1.8, ys - 4.6)} ${q(nw * 1.84, ys - 2)} C${q(nw * 1.84, ys + 5)} ${q(nw * 1.2, down(0.165))} ${q(0, down(0.195))} Z`, lining),
  );
};

/** 점 사이를 바깥으로 볼록하게 잇는다. 화면에서 시계 반대 방향으로 도는 윤곽의 바깥이 기준이고, 반대로 돌면 k를 음수로 준다 */
export const puffs = (points, k) => points.slice(1).map(([x, y], i) => `Q${q((points[i][0] + x) / 2 - (y - points[i][1]) * k, (points[i][1] + y) / 2 + (x - points[i][0]) * k)} ${q(x, y)}`).join(" ");
const mirrored = (points) => points.map(([x, y]) => [-x, y]).reverse();
/** 겨드랑이에서 밑단까지의 왼쪽 점(dx는 양수로 적는다)을 볼록하게 이어 만든 몸판. 패딩과 털옷의 윤곽이다 */
const puffBody = ({ neck, seam: top, pit }, sides, k, dip = down(0.12)) => {
  const left = [pit, ...sides].map(([x, y]) => [-x, y]);
  return `M${q(-neck, ys - 0.6)} L${q(-top[0], top[1])} L${q(...left[0])} ${puffs([...left, ...mirrored(left)], k)} L${q(...top)} L${q(neck, ys - 0.6)} Q${q(0, dip)} ${q(-neck, ys - 0.6)} Z`;
};
/** 겨드랑이부터의 옆선을 path 조각으로 받아 만든 몸판. goDown은 왼쪽으로 내려가는 선이고 goUp은 오른쪽으로 올라오는 선이다 */
const cutBody = ({ neck, seam: top, pit }, goDown, goUp, [hemX, hemY], sag = 2, dip = down(0.12)) =>
  `M${q(-neck, ys - 0.6)} L${q(-top[0], top[1])} L${q(-pit[0], pit[1])} ${goDown} Q${q(0, hemY + sag * 2)} ${q(hemX, hemY)} ${goUp} L${q(...top)} L${q(neck, ys - 0.6)} Q${q(0, dip)} ${q(-neck, ys - 0.6)} Z`;
/** 아래로 갈수록 퍼지는 코트의 몸판. 치마를 입어도 밑단이 코트 옆으로 나오지 않을 만큼 넓혀 쓴다 */
export const flaredBody = (fit, [hemX, hemY], dip) => cutBody(fit, `C${q(-sw, yw)} ${q(-hemX * 0.94, yc + 2)} ${q(-hemX, hemY)}`, `C${q(hemX * 0.94, yc + 2)} ${q(sw, yw)} ${q(...fit.pit)}`, [hemX, hemY], 1.4, dip);
/** 오른쪽에 지는 그늘. 윤곽을 따로 만든 몸판에 쓴다 */
export const sideShade = ([hemX, hemY], from = 0.56) =>
  shadow(`M${q(sw, down(0.2))} L${q(hemX + 6, hemY + 6)} L${q(hemX * from, hemY + 6)} C${q(hemX * from, yw + torso * 0.2)} ${q(sw * 0.66, yw)} ${q(sw * 0.66, down(0.24))} Z`);
/** 윤곽을 따로 만든 몸판 한 장. over와 onTop은 shirt와 같다 */
export const sheet = (d, hem, c, { over = "", onTop = "" } = {}) => flat(d, c) + clipped(d, over + sideShade(hem)) + P(d) + onTop;

/**
 * 부푼 소매. stops는 누빔이나 털 뭉치가 나뉘는 자리고, marks는 그 자리의 선을 받아 얹을 무늬를 준다.
 * 몸통에 붙는 조각은 sleeve처럼 솔기에서 시작해 겨드랑이에서 끝나는 열린 선이다
 */
const puffSleeve = (fit, c, stops, k, marks) => (pose) => {
  const to = stops.at(-1);
  const { fore, ring } = tube(pose, { to, loose: fit.loose, seam: fit.seam, pit: fit.pit });
  const near = fore ? stops.filter((u) => u <= 1) : stops;
  const pit = pitOf(pose, fit.pit, fit.loose);
  const outer = [fit.seam, ...near.map((u) => ring(u)[0])];
  const inner = [...near.map((u) => ring(u)[1]).reverse().filter(([, y], i) => i === 0 || y > pit[1] + 4), pit];
  const upper = `M${q(...outer[0])} ${puffs(outer, -k)} ${fore ? puffs([outer.at(-1), inner[0]], -0.45) : `L${q(...inner[0])}`} ${puffs(inner, -k)}`;
  const drawn = P(upper, c, SLEEVE) + clipped(upper, sleeveShade(ring, pose === WIDE ? 0 : 0.5, near.at(-1)) + near.slice(0, -1).map((u) => marks(ring, u)).join("")) + P(upper);
  if (!fore) return { upper: drawn, fore: "" };
  const far = [1.02, ...stops.filter((u) => u > 1)];
  const out = far.map((u) => ring(u)[0]);
  const back = far.map((u) => ring(u)[1]).reverse();
  const d = `M${q(...back.at(-1))} ${puffs([back.at(-1), out[0]], -0.5)} ${puffs(out, -k)} L${q(...back[0])} ${puffs(back, -k)} Z`;
  return { upper: drawn, fore: flat(d, c) + clipped(d, sleeveShade(ring, 1.05, to) + far.slice(1, -1).map((u) => marks(ring, u)).join("")) + P(d) };
};

/** 앞을 연 겉옷. 안에 티를 입고 그 위에 앞판 두 장을 얹는다. edge는 앞섶이 가운데에서 떨어진 거리로 [허리, 밑단]이고, bib은 티와 앞판 사이에 끼우는 멜빵 가슴판이다 */
export const INSIDE = { ...FIT.slim, neck: nw * 1.5 };
const openFront = (fit, c, inner, [midX, endX], { over = "", onTop = "", bib = "" } = {}) => {
  const { neck, seam: top, pit, side, hem: [hemX, hemY] } = fit;
  const panel = (s, wider = 0) =>
    `M${q(s * neck, ys - 0.6)} L${q(s * top[0], top[1])} L${q(s * pit[0], pit[1])} C${q(s * side, yw)} ${q(s * hemX, yw + torso * 0.1)} ${q(s * hemX, hemY)} Q${q((s * (hemX + endX)) / 2, hemY + 1.2)} ${q(s * (endX - wider), hemY + 1)} C${q(s * (midX - wider), yw)} ${q(s * (midX - wider), down(0.24))} ${q(s * neck, ys - 0.6)} Z`;
  const d = `${panel(-1)} ${panel(1)}`;
  const tee = shirt(INSIDE, inner);
  return (bib ? tucked(tee) : tee) + bib + neckBand(INSIDE, inner) + clipped(panel(-1, 2), flat(panel(-1, 2), shadeOf(inner))) + flat(d, c) + clipped(d, over + sideShade(fit.hem)) + P(d) + onTop;
};

export const CROP = { ...FIT.loose, side: sw, hem: [hw * 1.1, down(0.7)], loose: ease * 0.5 };

// 야구 점퍼. 소매와 가슴의 별, 단의 줄이 포인트 색이다.
export const VARSITY = { ...FIT.loose, hem: [hw * 1.14, down(0.79)], band: torso * 0.1 };
const varsity = (c, c2, skin, po) => {
  const pale = c2 ?? "#fff6ec";
  const rib = toneOf(c, 0.26);
  const [, hemY] = VARSITY.hem;
  const closing = seam(`M${q(0, down(0.12))} L${q(0, hemY - VARSITY.band + 0.8)}`, c, 0.9) + studs(0, [0.19, 0.34, 0.49, 0.64].map(down), pale) + P(star(CX - 7.4, down(0.28), 4.4), pale, `stroke-width="${FINE * 1.2}"`);
  const pockets = mirror(cord(`M${q(11.6, down(0.5))} L${q(8.4, down(0.6))}`, pale, LINE * 1.2));
  return (
    sheet(bodice(VARSITY), VARSITY.hem, c, { over: bandFill(VARSITY, rib) + fine(level(hemY - VARSITY.band * 0.5, 0.8), 1, 1.5, pale), onTop: closing + pockets }) + bandLine(VARSITY) +
    arms(po, skin, banded(VARSITY, pale, { to: 2.1 }, [[1.9, 2.3, rib], [1.98, 2.02, pale]])) +
    neckBand(VARSITY, rib, torso * 0.055)
  );
};

// 청자켓. 허리에서 끊기는 기장이라 티가 밑으로 보인다.
const denim = (c, c2, skin, po, bib) => {
  const worn = light(DENIM, 0.26), band = dark(DENIM, 0.86);
  const hemY = CROP.hem[1];
  const chestPocket = patch(`M${q(6.6, down(0.27))} L${q(13.6, down(0.27))} L${q(13.6, down(0.32))} L${q(10.1, down(0.36))} L${q(6.6, down(0.32))} Z`, worn) + stud(10.1, down(0.32), GOLD, 0.8);
  const stitches = fine(`M${q(7.6, down(0.25))} L${q(14.4, down(0.25))} M${q(7.6, down(0.36))} L${q(8.8, hemY - 5.4)} M${q(12.6, down(0.35))} L${q(11.4, hemY - 5.4)}`, 1, FINE * 1.3, STITCH);
  return (
    openFront(CROP, DENIM, c, [5.4, 6], { bib, over: flat(box(-30, hemY - 5, 30, hemY + 3), band) + fine(`M${q(-30, hemY - 5)} L${q(30, hemY - 5)}`, 0.9), onTop: mirror(stitches + chestPocket + stud(8, hemY - 2, GOLD, 0.9)) }) +
    arms(po, skin, banded(CROP, DENIM, { to: 2.02 }, [[1.85, 2.2, worn]])) + pointCollar(worn)
  );
};

// 라이더 자켓. 넓게 젖힌 깃과 은색 지퍼, 허리띠가 특징이다.
const leather = (c, c2, skin, po, bib) => {
  const fold = light(LEATHER, 0.16);
  const hemY = CROP.hem[1];
  const lapel = `M${q(nw * 1.1, ys - 2.4)} L${q(nw * 2.15, ys + 0.2)} L${q(nw * 2.5, down(0.12))} L${q(nw * 2, down(0.155))} L${q(nw * 2.45, down(0.2))} C${q(nw * 2, down(0.3))} ${q(nw * 1.5, down(0.36))} ${q(6.4, down(0.42))} C${q(6.2, down(0.26))} ${q(nw * 1.25, down(0.1))} ${q(nw * 1.1, ys - 2.4)} Z`;
  const zips = cord(`M${q(12.8, down(0.45))} L${q(9.2, down(0.55))}`, SILVER) + fine(`M${q(6.4, down(0.42))} L${q(7.4, hemY - 0.4)}`, 1, LINE * 1.3, SILVER);
  return (
    openFront(CROP, LEATHER, c, [5.6, 7], { bib, over: flat(box(-30, hemY - 6, 30, hemY + 3), fold) + seam(`M${q(-30, hemY - 6)} L${q(30, hemY - 6)}`, LEATHER, 0.8), onTop: mirror(zips) + patch(box(-13, hemY - 6, -8.4, hemY - 0.6), SILVER) + seam(`M${q(-10.7, hemY - 4.6)} L${q(-10.7, hemY - 2)}`, SILVER, 1) }) +
    arms(po, skin, banded(CROP, LEATHER, { to: 2.02 }, [[1.86, 2.2, fold], [1.74, 1.77, SILVER]])) +
    mirror(P(lapel, fold) + stud(nw * 2.24, down(0.105), SILVER, 0.8) + stud(nw * 2.16, down(0.21), SILVER, 0.8))
  );
};

// 워크 자켓. 허리께에서 끊기는 넉넉한 품이고, 골덴 깃이 포인트 색이다.
export const WORKER = { ...FIT.loose, side: sw * 1.05, hem: [hw * 1.2, down(0.78)], loose: ease * 0.7 };
const worker = (c, c2, skin, po) => {
  const collar = c2 ?? "#7a4a32";
  const pocket = toneOf(c, 0.08);
  const big = patch(`M${q(4.4, down(0.5))} L${q(14, down(0.5))} L${q(14, down(0.68))} Q${q(14, down(0.7))} ${q(12.6, down(0.7))} L${q(5.8, down(0.7))} Q${q(4.4, down(0.7))} ${q(4.4, down(0.68))} Z`, pocket) + seam(`M${q(4.4, down(0.535))} L${q(14, down(0.535))}`, c, 0.7);
  const chestPocket = patch(box(-12.8, down(0.26), -5.2, down(0.38)), pocket) + cord(`M${q(-12.8, down(0.26))} L${q(-5.2, down(0.26))}`, SILVER);
  return (
    shirt(WORKER, c, { onTop: mirror(big) + chestPocket + zipper(down(0.14), WORKER.hem[1] + 1, down(0.2)) }) +
    arms(po, skin, sleeve(WORKER, c, { to: 2.04, cuff: 0.17 })) + vee(INNER, down(0.16)) + pointCollar(collar, true)
  );
};

// 트위드 자켓. 깃 없이 목선과 앞섶, 주머니, 밑단에 포인트 색 테두리를 두른다.
export const TWEED = { ...CROP, side: sw * 0.97, hem: [hw * 1.1, down(0.68)], loose: ease * 0.55 };
/** 성기게 섞인 실 */
export const weave = (c) => {
  const flecks = (color, shift) => `<path d="${Array.from({ length: 11 }, (_, i) => `M${q(-20 + ((i + shift) % 2) * 2.4, down(0.08) + i * 4.4 + shift * 2.2)} H${CX + 20}`).join(" ")}" fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="1.8 3"/>`;
  return flecks(toneOf(c, 0.34), 0) + flecks(light(c, 0.6), 1);
};
const tweed = (c, c2, skin, po) => {
  const trim = c2 ?? INNER;
  const hemY = TWEED.hem[1];
  const pocket = (top) => patch(box(5.4, down(top), 12.8, down(top + 0.1)), c) + cord(`M${q(5.4, down(top))} L${q(12.8, down(top))}`, trim, LINE * 1.3) + stud(9.1, down(top + 0.055), GOLD, 0.9);
  const sleeveFlecks = (ring) => [0.25, 0.5, 0.75, 1.15, 1.4, 1.65].map((u) => `<path d="M${q(...ring(u)[0])} L${q(...ring(u)[1])}" fill="none" stroke="${toneOf(c, 0.34)}" stroke-width="1" stroke-dasharray="1.6 2.2"/>`).join("");
  return (
    sheet(bodice(TWEED), TWEED.hem, c, { over: weave(c) + fine(level(hemY - 1.6, 0.9), 1, 3, trim), onTop: cord(`M${q(0, down(0.08))} L${q(0, hemY + 0.6)}`, trim, 3) + mirror(pocket(0.27) + pocket(0.5)) + studs(0, [0.2, 0.36, 0.52].map(down), GOLD, 1.2) }) +
    arms(po, skin, banded(TWEED, c, { to: 2, over: sleeveFlecks }, [[1.87, 2.2, trim]])) + neckBand(TWEED, trim, torso * 0.045)
  );
};

// 페플럼 자켓. 허리를 조이고 그 밑이 치맛자락처럼 퍼진다.
export const PEPLUM = { ...FIT.slim, neck: FIT.loose.neck };
export const PEPLUM_WAIST = down(0.47);
/** 허리를 조인 몸판과 그 밑으로 퍼지는 자락, 허리띠. onTop은 몸판 위, 허리띠 아래에 얹는다 */
export const peplumBody = (c, onTop, dip = down(0.12)) => {
  const waist = PEPLUM_WAIST;
  const [hemX, hemY] = [hw * 1.36, down(0.84)];
  const side = (s) => [`C${q(s * sw * 0.8, down(0.34))} ${q(s * M.ww * 0.98, down(0.4))} ${q(s * M.ww * 0.98, waist)}`, `C${q(s * sw * 0.98, down(0.56))} ${q(s * hemX * 0.94, down(0.7))} ${q(s * hemX, hemY)}`];
  const body = `M${q(-PEPLUM.neck, ys - 0.6)} L${q(-PEPLUM.seam[0], PEPLUM.seam[1])} L${q(-PEPLUM.pit[0], PEPLUM.pit[1])} ${side(-1)[0]} L${q(M.ww * 0.98, waist)} C${q(M.ww * 0.98, down(0.4))} ${q(sw * 0.8, down(0.34))} ${q(...PEPLUM.pit)} L${q(...PEPLUM.seam)} L${q(PEPLUM.neck, ys - 0.6)} Q${q(0, dip)} ${q(-PEPLUM.neck, ys - 0.6)} Z`;
  const wave = [-1, -0.5, 0, 0.5, 1].map((t) => [hemX * t, hemY + (1 - t * t) * 3.4]);
  const skirt = `M${q(-M.ww * 0.98, waist)} ${side(-1)[1]} ${puffs(wave, 0.42)} C${q(hemX * 0.94, down(0.7))} ${q(sw * 0.98, down(0.56))} ${q(M.ww * 0.98, waist)} Q${q(0, waist + 2.4)} ${q(-M.ww * 0.98, waist)} Z`;
  const pleats = [-0.5, 0, 0.5].map((t) => `M${q(M.ww * 1.1 * t, waist + 2)} Q${q(hemX * 0.72 * t, down(0.66))} ${q(hemX * t, hemY + (1 - t * t) * 3.4)}`).join(" ");
  return (
    sheet(skirt, [hemX, hemY], toneOf(c, 0.05), { onTop: seam(pleats, c, 0.85, FINE * 1.3) }) + sheet(body, [sw, waist], c, { onTop }) +
    cord(`M${q(-M.ww * 0.96, waist)} Q${q(0, waist + 2.6)} ${q(M.ww * 0.96, waist)}`, toneOf(c, 0.3), 2.4)
  );
};
const peplum = (c, c2, skin, po) =>
  peplumBody(c, vee(c2 ?? INNER, down(0.36))) + arms(po, skin, sleeve(PEPLUM, c, { to: 2.02, flare: 0.8 })) + lapels(toneOf(c, 0.08), down(0.36), nw * 2.05) + stud(0, PEPLUM_WAIST + 1.2, GOLD, 2);

// 무스탕. 깃과 소매 끝, 앞섶, 밑단에 양털이 드러난다.
export const SHEARLING = { ...FIT.loose, side: sw * 1.04, hem: [hw * 1.2, down(0.8)], loose: ease * 0.75 };
/** 양털이 말린 자국 */
export const curls = (rows, color = WOOL) => seam(rows.map(([x, y]) => `M${q(x - 1.2, y)} q1.2 1.5 2.4 0`).join(" "), color, 0.6);
/** 점을 두르는 털 뭉치 */
export const woolly = (points, k = 0.3, color = WOOL) => P(`M${q(...points[0])} ${puffs([...points, points[0]], k)} Z`, color);
/** 털로 덮인 넓은 깃 */
const fluffCollar = (color, depth = 0.34) => {
  const ring = [[nw * 1.1, ys - 3.4], [nw * 0.9, down(0.12)], [0.4, down(depth - 0.05)], [2.4, down(depth + 0.03)], [nw * 1.35, down(depth - 0.06)], [nw * 2.1, down(0.2)], [nw * 2.5, down(0.1)], [nw * 2.3, ys - 0.6], [nw * 1.7, ys - 4.4]];
  return mirror(woolly(ring, 0.26, color) + curls([[nw * 1.6, ys + 1], [nw * 1.9, down(0.09)], [nw * 1.3, down(0.13)], [nw * 1.1, down(0.22)]], color));
};
/** 소맷부리에 양털을 두른 소매 */
const woolCuff = (worn) => (pose) => {
  const own = worn(pose);
  const { ring } = tube(pose, { to: 2.1, loose: SHEARLING.loose + 0.2, seam: SHEARLING.seam, pit: SHEARLING.pit });
  const [[o0, i0], [o1, i1]] = [ring(1.86), ring(2.02)];
  const half = (p, r) => [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
  const cuff = woolly([i0, i1, half(i1, o1), o1, o0, half(i0, o0)].reverse(), -0.2);
  return own.fore ? { ...own, fore: own.fore + cuff } : { ...own, upper: own.upper + cuff };
};
export const woolHem = () => {
  const [hemX, hemY] = SHEARLING.hem;
  const trail = Array.from({ length: 8 }, (_, i) => -1 + (i * 2) / 7);
  return woolly([...trail.map((t) => [hemX * 1.03 * t, hemY + (1 - t * t) * 1.2]), ...trail.toReversed().map((t) => [hemX * 1.03 * t, hemY - 5.4 + (1 - t * t) * 1.2])], 0.24);
};
const shearling = (c, c2, skin, po) => {
  const [, hemY] = SHEARLING.hem;
  const front = woolly([[-2.2, down(0.3)], [-2.4, down(0.42)], [-2.4, down(0.54)], [-2.4, down(0.66)], [-2.2, hemY - 3], [2.2, hemY - 3], [2.4, down(0.66)], [2.4, down(0.54)], [2.4, down(0.42)], [2.2, down(0.3)]], 0.14);
  return (
    shirt(SHEARLING, c, { stitch: false, onTop: seam(`M${q(-5, down(0.3))} L${q(-6.4, hemY - 6)} M${q(6, down(0.3))} L${q(7.4, hemY - 6)}`, c, 0.6) + mirror(cord(`M${q(13, down(0.5))} L${q(9.8, down(0.6))}`, toneOf(c, 0.3))) + front + woolHem() }) +
    arms(po, skin, woolCuff(sleeve(SHEARLING, c, { to: 2, cuff: 0 }))) + vee(c2 ?? INNER, down(0.3)) + fluffCollar(WOOL)
  );
};

// 퍼 자켓. 온몸이 털 뭉치로 덮인 짧은 겉옷이다. 안에 입은 옷이 포인트 색이다.
const FUR = { ...FIT.loose, side: sw * 1.1, loose: ease * 1.15 };
/** 털 뭉치로 덮인 몸판 */
export const furBody = (c, onTop = "", dip) => {
  const sides = [[17.6, down(0.42)], [19.4, down(0.53)], [20, down(0.64)], [18.4, down(0.74)], [12.6, down(0.77)], [6.4, down(0.755)]];
  const d = puffBody(FUR, sides, 0.3, dip);
  const fuzz = [[-10, 0.36], [-4, 0.42], [6, 0.4], [11.6, 0.47], [-12, 0.52], [-6.4, 0.56], [3.6, 0.54], [8.6, 0.6], [-9.6, 0.66], [-2.8, 0.68], [5, 0.69], [12, 0.69]];
  const locks = seam(fuzz.map(([x, k]) => `M${q(x - 1.5, down(k))} q0.5 2.8 1.5 3.2 q1 -0.4 1.5 -3.2`).join(" "), c, 0.7, FINE * 1.2);
  return sheet(d, [20, down(0.76)], c, { onTop: locks + onTop });
};
const fur = (c, c2, skin, po) => {
  const tuft = (ring, u) => {
    const [o, i] = ring(u);
    return seam([0.32, 0.72].map((k) => `M${q(o[0] + (i[0] - o[0]) * k - 1.2, o[1] + (i[1] - o[1]) * k - 1)} q0.4 2.2 1.2 2.6 q0.8 -0.4 1.2 -2.6`).join(" "), c, 0.7, FINE * 1.2);
  };
  return furBody(c, seam(`M${q(0, down(0.3))} L${q(0, down(0.765))}`, c, 0.7)) + arms(po, skin, puffSleeve(FUR, c, [0.28, 0.56, 0.84, 1.14, 1.44, 1.74, 2.04], 0.3, tuft)) + vee(c2 ?? INNER, down(0.28)) + fluffCollar(light(c, 0.3), 0.36);
};

const quilting = (c) => seam([0.2, 0.37, 0.54, 0.7].map((k) => level(down(k), 1.6)).join(" "), c, 0.85, FINE * 1.5);
export const PUFFY = { ...FIT.loose, loose: ease * 1.2 };
/** 소매를 가로지르는 누빔선 */
const quilted = (ring, u, c) => {
  const [o, i] = ring(u);
  return seam(`M${q(...o)} Q${q((o[0] + i[0]) / 2, (o[1] + i[1]) / 2 + 1.4)} ${q(...i)}`, c, 0.85, FINE * 1.5);
};
/** 누빔선을 넣은 패딩의 몸판 */
export const puffPanel = (fit, c, bottom, dip) => {
  const sides = [[18, down(0.37)], [19.4, down(0.54)], [19.8, down(0.7)], [17.4, down(bottom)]];
  return sheet(puffBody(fit, sides, 0.2, dip), [19.8, down(bottom)], c, { over: quilting(c) });
};
// 패딩. 칸마다 부푼 윤곽과 누빔선, 높은 깃으로 빵빵한 모양을 낸다.
const padding = (c, c2, skin, po) =>
  puffPanel(PUFFY, c, 0.83) + arms(po, skin, puffSleeve(PUFFY, c, [0.36, 0.7, 1, 1.36, 1.7, 2.04], 0.2, (ring, u) => quilted(ring, u, c))) +
  standCollar(c, 2.6) + seam(`M${q(-nw * 2.1, ys - 1)} Q${q(0, down(0.1))} ${q(nw * 2.1, ys - 1)}`, c, 0.7) + zipper(ys - 2, down(0.84), down(0.16));

// 패딩 조끼. 포인트 색 긴팔 위에 입는다.
export const VEST = { ...PUFFY, seam: [sw - ua * 0.86, ys + ua * 0.22], pit: [sw - ua * 1.54, down(0.27)] };
const puffervest = (c, c2, skin, po) => {
  const inner = c2 ?? INNER;
  return puffPanel(VEST, c, 0.8) + arms(po, skin, sleeve({ ...FIT.tee, seam: VEST.seam, pit: VEST.pit }, inner, { to: 2.04, cuff: 0.14 })) + standCollar(c, 2.2) + seam(`M${q(-nw * 2.1, ys - 1)} Q${q(0, down(0.1))} ${q(nw * 2.1, ys - 1)}`, c, 0.7) + zipper(ys - 2, down(0.81), down(0.16));
};

// 바람막이. 어깨에서 소매까지 이어지는 배색이 포인트 색이다.
export const WIND = { ...FIT.loose, side: sw * 1.06, hem: [hw * 1.16, down(0.86)], band: torso * 0.05, loose: ease * 0.75 };
const wind = (c, c2, skin, po) => {
  const yoke = c2 ?? INNER;
  const chevron = `M${q(-24, ys - 4)} L${q(24, ys - 4)} L${q(24, down(0.26))} L${q(0, down(0.43))} L${q(-24, down(0.26))} Z`;
  return (
    sheet(bodice(WIND), WIND.hem, c, { over: P(chevron, yoke, `stroke-width="${LINE}"`), onTop: mirror(seam(`M${q(12.6, down(0.54))} L${q(8.6, down(0.67))}`, c, 1, LINE * 1.3)) }) + bandLine(WIND) +
    arms(po, skin, banded(WIND, c, { to: 2.08, cuff: 0.1, flare: 0.3 }, [[-0.3, 0.5, yoke]])) + standCollar(c) + zipper(ys - 2.4, WIND.hem[1] + 0.8, down(0.14)) + mirror(cord(`M${q(6.4, WIND.hem[1])} L${q(6.8, WIND.hem[1] + 4.6)}`, INNER))
  );
};

// 플리스. 가슴 주머니와 반만 여는 앞단, 테두리가 포인트 색 나일론이다.
const FLEECE = { ...FIT.loose, side: sw * 1.06, loose: ease * 0.95 };
export const fleeceBody = (c, trim, onTop = "", dip) => {
  const hem = [20, down(0.84)];
  const sides = [[17.4, down(0.38)], [19, down(0.47)], [19.6, down(0.56)], [20, down(0.65)], [20, down(0.74)], hem];
  const left = sides.map(([x, y]) => [-x, y]);
  const pit = [-FLEECE.pit[0], FLEECE.pit[1]];
  const d = cutBody(FLEECE, puffs([pit, ...left], 0.2), puffs(mirrored([pit, ...left]), 0.2), hem, 2, dip);
  const pile = curls([[-11, down(0.3)], [-6, down(0.38)], [-11.6, down(0.47)], [-5, down(0.56)], [4.6, down(0.52)], [10.6, down(0.56)], [-10, down(0.65)], [7, down(0.66)], [-3, down(0.73)], [12, down(0.72)]], c);
  return sheet(d, hem, c, { over: fine(level(hem[1] - 1, 2), 1, 5, trim) + fine(level(hem[1] - 3.5, 2), 0.9), onTop: pile + onTop });
};
export const FLEECE_TRIM = "#7f9ccb";
const fleece = (c, c2, skin, po) => {
  const trim = c2 ?? FLEECE_TRIM;
  const pocket = patch(box(4.6, down(0.25), 13.2, down(0.41)), trim) + patch(box(4.6, down(0.25), 13.2, down(0.3)), toneOf(trim, 0.16));
  return (
    fleeceBody(c, trim, pocket + patch(box(-2.2, down(0.08), 2.2, down(0.44)), trim)) +
    arms(po, skin, banded(FLEECE, c, { to: 2.04 }, [[1.89, 2.2, trim]])) + standCollar(c, 0.8) +
    zipper(ys - 2.4, down(0.42), down(0.3))
  );
};

/** 지퍼를 내려 앞이 벌어진 모자 */
const openHood = (c) =>
  mirror(
    P(`M${q(nw * 1.16, ys - 4)} C${q(nw * 1.9, ys - 7.4)} ${q(nw * 3, ys - 4)} ${q(nw * 2.95, ys + 3)} C${q(nw * 2.9, down(0.16))} ${q(nw * 1.4, down(0.24))} ${q(0.4, down(0.35))} C${q(nw * 0.6, down(0.22))} ${q(nw * 1.3, down(0.1))} ${q(nw * 1.16, ys - 4)} Z`, c) +
      seam(`M${q(nw * 1.8, ys - 4)} C${q(nw * 2, ys + 5)} ${q(nw * 1.4, down(0.17))} ${q(nw * 0.5, down(0.29))}`, c, 0.6),
  );

// 후드 집업. 모자를 뒤로 넘기고 지퍼를 조금 내려 안에 입은 포인트 색 티가 보인다.
const ziphood = (c, c2, skin, po) => {
  const [, hemY] = HOODIE.hem;
  const top = down(0.56);
  const pocket = `M${q(1.6, top)} L${q(7.6, top)} L${q(13.6, hemY - HOODIE.band - 3)} L${q(13.6, hemY - HOODIE.band + 1)} L${q(1.6, hemY - HOODIE.band + 1.4)} Z`;
  return (
    shirt(HOODIE, c, { stitch: false, onTop: vee(c2 ?? INNER, down(0.34)) + mirror(patch(pocket, toneOf(c, 0.07))) }) + bandLine(HOODIE) + ribs(HOODIE) +
    arms(po, skin, sleeve(HOODIE, c, { to: 2.12, cuff: 0.15 })) + zipper(down(0.34), hemY + 1, down(0.34)) + openHood(c) + mirror(cord(`M${q(4.6, down(0.2))} C${q(5.4, down(0.26))} ${q(4.4, down(0.32))} ${q(5.2, down(0.4))}`, "#fffaf2"))
  );
};
// 가디건. 앞섶을 따라 두른 단이 포인트 색이다.
export const CARDIGAN = { ...FIT.loose, neck: nw * 1.3, side: sw * 1.04, hem: [hw * 1.25, down(0.95)], band: torso * 0.075, loose: ease * 0.8 };
const cardigan = (c, c2, skin, po) => {
  const trim = c2 ?? toneOf(c, 0.3);
  const depth = down(0.44);
  const hemY = CARDIGAN.hem[1];
  const edge = `M${q(-nw * 1.18, ys - 2.4)} C${q(-nw * 1.5, down(0.14))} ${q(-3.6, down(0.34))} ${q(0, depth)} C${q(3.6, down(0.34))} ${q(nw * 1.5, down(0.14))} ${q(nw * 1.18, ys - 2.4)} M${q(0, depth)} L${q(0, hemY + 0.9)}`;
  const pocket = patch(box(5, down(0.64), 14, down(0.81)), c) + patch(box(5, down(0.64), 14, down(0.675)), trim);
  return (
    sheet(bodice(CARDIGAN), CARDIGAN.hem, c, { over: bandFill(CARDIGAN, toneOf(c, 0.12)), onTop: mirror(pocket) + vee(INNER, depth, CARDIGAN.neck) }) + bandLine(CARDIGAN) + ribs(CARDIGAN) +
    arms(po, skin, banded(CARDIGAN, c, { to: 2.12 }, [[1.95, 2.3, toneOf(c, 0.12)]])) + cord(edge, trim, 3.4) + studs(0, [0.5, 0.63, 0.76, 0.89].map(down), INNER, 1.1)
  );
};

const flapPocket = (c, y, x0 = 6, x1 = 14, tall = 3.6) => mirror(patch(box(x0, y, x1, y + tall), toneOf(c, 0.1)));
const slantPocket = (c, y) => mirror(patch(`M${q(13.4, y)} L${q(15.6, y + 1.2)} L${q(10.8, y + 11)} L${q(8.6, y + 9.8)} Z`, toneOf(c, 0.1)));
/** 짙은 옷에는 밝은 단추, 밝은 옷에는 짙은 단추를 단다 */
export const buttonOf = (c) => (isDeep(c, 110) ? light(c, 0.5) : mix(c, PEN, 0.62));

// 테일러드 자켓. 어깨가 딱 맞고 엉덩이를 덮는 기장이다. 안에 입은 옷과 가슴에 꽂은 손수건이 포인트 색이다.
export const BLAZER = { ...FIT.loose, side: sw * 0.92, hem: [hw * 1.24, down(0.97)], loose: ease * 0.45 };
const blazer = (c, c2, skin, po) => {
  const depth = down(0.47);
  const hanky = patch(`M${q(-12, down(0.4))} L${q(-11, down(0.345))} L${q(-9.4, down(0.375))} L${q(-8, down(0.335))} L${q(-6.6, down(0.4))} Z`, c2 ?? INNER) + patch(box(-12.8, down(0.39), -6, down(0.42)), toneOf(c, 0.1));
  return (
    shirt(BLAZER, c, { stitch: false, onTop: vee(c2 ?? INNER, depth) + seam(`M${q(0.4, depth)} L${q(0.8, down(0.6))} C${q(1, down(0.8))} ${q(2, down(0.93))} ${q(7, BLAZER.hem[1] + 0.6)}`, c, 1, LINE) + hanky + flapPocket(c, down(0.68)) }) +
    arms(po, skin, sleeve(BLAZER, c, { to: 2, cuff: 0 })) + lapels(toneOf(c, 0.06), depth) + studs(0.4, [down(0.5), down(0.6)], buttonOf(c))
  );
};

// 코트. 한 줄 단추로 무릎까지 곧게 떨어진다. 안에 입은 옷이 포인트 색이다.
export const COAT_HEM = [hw * 1.6, below(0.42)];
const coat = (c, c2, skin, po) => {
  const hem = COAT_HEM;
  const depth = down(0.4);
  return (
    sheet(flaredBody(FIT.long, hem), hem, c, { onTop: vee(c2 ?? INNER, depth) + seam(`M${q(2.6, depth)} L${q(3.2, hem[1] + 1.2)}`, c, 1, LINE) + slantPocket(c, down(0.68)) }) +
    arms(po, skin, sleeve(FIT.long, c, { to: 2.06, cuff: 0.18 })) + lapels(toneOf(c, 0.06), depth, nw * 2.45) + studs(0, [0.46, 0.64, 0.82].map(down), buttonOf(c), 1.7)
  );
};

// 더블 코트. 금색 단추가 두 줄이고 깃 끝이 위로 솟는다.
export const DOUBLE_HEM = [hw * 1.48, below(0.2)];
const doublecoat = (c, c2, skin, po) => {
  const hem = DOUBLE_HEM;
  const depth = down(0.42);
  return (
    sheet(flaredBody(FIT.long, hem), hem, c, { onTop: vee(c2 ?? INNER, depth) + seam(`M${q(6.6, down(0.36))} C${q(8, down(0.42))} ${q(8.4, down(0.5))} ${q(8.4, hem[1] + 1)}`, c, 1, LINE) + flapPocket(c, down(0.86), 10.4, 17) }) +
    arms(po, skin, sleeve(FIT.long, c, { to: 2.06, cuff: 0.2 })) + lapels(toneOf(c, 0.06), depth, nw * 2.75, true) + [-5.4, 5.4].map((x) => studs(x, [0.49, 0.64, 0.79].map(down), GOLD, 1.9)).join("")
  );
};

// 트렌치코트. 허리띠로 조이고 아래로 퍼진다. 벌어진 앞자락에 포인트 색 체크 안감이 보인다.
export const TRENCH_HEM = [hw * 1.62, below(0.42)];
export const trenchBody = (dip) => {
  const hem = TRENCH_HEM;
  const side = (s) => [`C${q(s * sw * 0.86, down(0.38))} ${q(s * M.ww * 1.08, down(0.44))} ${q(s * M.ww * 1.08, yw)}`, `C${q(s * sw, down(0.62))} ${q(s * hem[0] * 0.95, below(0))} ${q(s * hem[0], hem[1])}`];
  return cutBody(FIT.long, side(-1).join(" "), `C${q(hem[0] * 0.95, below(0))} ${q(sw, down(0.62))} ${q(M.ww * 1.08, yw)} C${q(M.ww * 1.08, down(0.44))} ${q(sw * 0.86, down(0.38))} ${q(...FIT.long.pit)}`, hem, 2, dip);
};
export const trenchBelt = (belt) => cord(`M${q(-M.ww * 1.06, yw)} Q${q(0, yw + 2)} ${q(M.ww * 1.06, yw)}`, belt, 4.6);
export const epaulettes = (belt) => mirror(patch(`M${q(9, ys + 0.2)} L${q(sw * 0.98, ys + 0.6)} L${q(sw * 0.98, ys + 4.2)} L${q(9, ys + 4.6)} Z`, belt));
const trench = (c, c2, skin, po) => {
  const hem = TRENCH_HEM;
  const gap = `M${q(1.4, down(0.62))} L${q(-5.4, hem[1] + 4)} L${q(8.4, hem[1] + 4)} Z`;
  const check = fine([0.1, 0.19, 0.28, 0.37].map((k) => level(below(k), 0)).join(" ") + ` M${q(1, down(0.7))} L${q(-1.6, hem[1] + 4)} M${q(1.8, down(0.7))} L${q(4.4, hem[1] + 4)}`, 1, 1.1, c2 ?? "#e8695a");
  const belt = toneOf(c, 0.24);
  const depth = down(0.36);
  return (
    sheet(trenchBody(), hem, c, { over: flat(gap, "#f3e3c4") + clipped(gap, check) + P(gap), onTop: vee(c2 ?? INNER, depth) + seam(`M${q(6, down(0.33))} Q${q(11, down(0.38))} ${q(16, down(0.33))}`, c, 0.9) + slantPocket(c, down(0.72)) + mirror(stud(8, down(0.63), buttonOf(c))) }) +
    trenchBelt(belt) + P(`M${q(3, yw + 2)} L${q(7.6, down(0.68))} L${q(10.6, down(0.665))} L${q(6.6, yw + 1.4)} Z`, belt) + cord(box(-3, yw - 2.4, 3, yw + 4), GOLD) +
    arms(po, skin, banded(FIT.long, c, { to: 2.04, cuff: 0.2 }, [[1.7, 1.84, belt]])) +
    epaulettes(belt) + lapels(toneOf(c, 0.08), depth, nw * 2.6)
  );
};

// 더플코트. 뿔 단추를 끈에 걸어 잠그고 모자를 뒤로 넘겼다. 모자 안감이 포인트 색이다.
export const DUFFLE = { ...FIT.long, side: sw * 1.06, hem: [hw * 1.4, below(0.1)], loose: ease * 0.8 };
const duffle = (c, c2, skin, po) => {
  const toggle = (y) => cord(`M${q(-8.4, y)} L${q(8.4, y)}`, WOOL, 1.7) + P(`M${q(-3, y - 1.5)} L${q(3, y - 1.5)} Q${q(5, y)} ${q(3, y + 1.5)} L${q(-3, y + 1.5)} Q${q(-5, y)} ${q(-3, y - 1.5)} Z`, WOOD) + mirror(patch(box(7, y - 2, 10.4, y + 2), toneOf(c, 0.2)));
  const pocket = patch(box(4.6, down(0.84), 15.4, below(0.02)), toneOf(c, 0.06)) + patch(box(4, down(0.84), 16, down(0.895)), toneOf(c, 0.14));
  return (
    shirt(DUFFLE, c, { onTop: seam(`M${q(0, down(0.22))} L${q(0, DUFFLE.hem[1] + 1.6)}`, c, 1, LINE) + mirror(pocket) + [0.34, 0.52, 0.7].map((k) => toggle(down(k))).join("") }) +
    arms(po, skin, sleeve(DUFFLE, c, { to: 2.06, cuff: 0.18 })) + droppedHood(c, c2 ?? INNER)
  );
};

// 언밸런스 코트. 높은 깃과 비스듬히 감아 여민 앞판, 양쪽 길이가 다른 밑단이 특징이다. 깃 안감이 포인트 색이다.
export const ASYM = { ...FIT.long, side: sw, hem: [hw * 1.34, below(0.16)] };
const asym = (c, c2, skin, po) => {
  const fit = ASYM;
  const { neck, seam: top, pit } = fit;
  const long = below(0.46);
  const front =
    `M${q(neck, ys - 0.6)} L${q(...top)} L${q(...pit)} C${q(sw, yw)} ${q(hw * 1.28, down(0.7))} ${q(hw * 1.36, below(0.04))} C${q(8, below(0.12))} ${q(-8, below(0.22))} ${q(-hw * 1.62, long)} ` +
    `C${q(-hw * 1.58, below(0.2))} ${q(-hw * 1.26, down(0.84))} ${q(-hw * 0.96, down(0.56))} C${q(-4, down(0.46))} ${q(5, down(0.3))} ${q(neck * 0.7, ys + 2)} Z`;
  const drape = `M${q(-13, down(0.6))} C${q(-2, down(0.56))} ${q(8, down(0.5))} ${q(15, down(0.4))} M${q(-12.6, down(0.64))} C${q(0, down(0.66))} ${q(8, down(0.64))} ${q(16, down(0.58))} M${q(-12.6, down(0.68))} C${q(-8, down(0.84))} ${q(-9, below(0.1))} ${q(-12, below(0.3))}`;
  return (
    shirt(fit, toneOf(c, 0.2), { stitch: false }) + flat(front, c) + clipped(front, sideShade([hw * 1.4, below(0.3)], 0.5)) + P(front) + seam(drape, c, 0.75, FINE * 1.2) +
    arms(po, skin, sleeve(fit, c, { to: 2.08, cuff: 0 })) + cord(`M${q(-15, down(0.58))} L${q(-11, down(0.63))}`, SILVER, 2.2) +
    P(`M${q(-nw * 1.7, ys - 5.6)} C${q(-nw * 2.3, ys)} ${q(-nw * 2.2, down(0.1))} ${q(-nw * 1.6, down(0.14))} C${q(-nw * 0.4, down(0.2))} ${q(nw * 1.2, down(0.18))} ${q(nw * 2.2, down(0.08))} C${q(nw * 2.3, ys)} ${q(nw * 2.1, ys - 3)} ${q(nw * 1.8, ys - 6)} Z`, c) +
    patch(`M${q(-nw * 1.7, ys - 5.6)} C${q(-nw, ys + 3)} ${q(nw * 0.8, ys + 4)} ${q(nw * 1.8, ys - 6)} Z`, c2 ?? INNER) + seam(`M${q(-nw * 1.9, down(0.06))} C${q(-nw * 0.6, down(0.14))} ${q(nw, down(0.13))} ${q(nw * 2.1, down(0.03))}`, c, 0.7)
  );
};

// 우비. 아래로 퍼지는 품에 어깨 덮개를 두르고 모자를 뒤로 넘겼다. 하의를 덮어서 따로 입지 않는다.
const RAIN_FIT = { ...FIT.long, loose: ease * 1.05 };
/** 어깨 덮개를 두르고 아래로 퍼지는 몸판 */
export const rainBody = (c, onTop, dip) => {
  const fit = RAIN_FIT;
  const hem = [hw * 1.78, below(0.3)];
  const d = cutBody(fit, `C${q(-sw * 1.02, yw)} ${q(-hem[0] * 0.86, below(0))} ${q(-hem[0], hem[1])}`, `C${q(hem[0] * 0.86, below(0))} ${q(sw * 1.02, yw)} ${q(...fit.pit)}`, hem, 3, dip);
  const cape = `M${q(-24, ys - 4)} L${q(24, ys - 4)} L${q(24, down(0.3))} Q${q(0, down(0.46))} ${q(-24, down(0.3))} Z`;
  return sheet(d, hem, c, { over: P(cape, toneOf(c, 0.1), `stroke-width="${LINE}"`), onTop: seam(level(hem[1] - 3.4, 3, hem[0] - 1), c, 0.6) + onTop });
};
const raincoat = (c, c2, skin, po) => {
  const hemY = below(0.3);
  const pocket = patch(box(6.4, down(0.72), 15.6, down(0.88)), c) + patch(`M${q(5.8, down(0.71))} L${q(16.2, down(0.71))} L${q(16.2, down(0.76))} L${q(11, down(0.79))} L${q(5.8, down(0.76))} Z`, toneOf(c, 0.12));
  return (
    rainBody(c, seam(`M${q(-3, down(0.2))} L${q(-3.4, hemY + 2.8)} M${q(3, down(0.2))} L${q(3.4, hemY + 2.8)}`, c, 0.8) + mirror(pocket) + studs(0, [0.3, 0.5, 0.7, 0.9].map(down), INNER, 1.5)) +
    arms(po, skin, banded(RAIN_FIT, c, { to: 2.02, flare: 0.9 }, [[1.88, 2.2, toneOf(c, 0.12)]])) + droppedHood(c)
  );
};

export const OUTER = { hoodie, cardigan, varsity, denim, leather, padding, blazer, worker, wind, fleece, ziphood, tweed, peplum, shearling, fur, puffervest, coat, doublecoat, trench, duffle, asym, raincoat };
