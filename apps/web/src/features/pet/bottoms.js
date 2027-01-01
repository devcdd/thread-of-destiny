// 하의와 다리, 신발. 하의 함수는 (색, 포인트 색, 살갗, 뒤에서 본 모습인지)를 받아 하의 부위에 넣을 그림을 준다.
import { M, q } from "./body.js";
import { C, clipped, fine, FINE, flat, flip, isDeep, LINE, mix, P, part, PEN } from "./draw.js";
import { bareFoot, leg, shoe, shoeRear, sock } from "./skin.js";

const { ys, torso, yw, yh, yc, ww, hw, L, hipX, th, kn, an, kx, yk, ax, ya, footH } = M;

/** 두 다리. 맨발이 아니면 발목 양말과 운동화를 신는다 */
export const legs = (skin, shoes, isBare, isBack = false) => {
  const one = leg(skin, isBack) + (isBare ? bareFoot(skin, isBack) : sock() + (isBack ? shoeRear : shoe)(shoes));
  return part("leg-l", flip(one)) + part("leg-r", one);
};

const SHADE = "#3b3a66";
/** 그늘. 반투명하게 얹어서 밑에 깔린 무늬가 그늘 안에서도 이어진다 */
const shadow = (d, k = 0.22) => flat(d, SHADE, k);
/** 바탕색에서 낸 무늬의 색. 짙은 천에서는 밝아진다 */
const toneOf = (c, k = 0.3) => (isDeep(c, 110) ? mix(c, "#ffffff", k) : mix(c, SHADE, k));
/** 천 위에 긋는 이음매의 색. 짙은 천에서는 갈색 선이 묻혀서 밝은 선을 긋는다 */
const seamOf = (c) => (isDeep(c, 92) ? mix(c, "#ffffff", 0.34) : PEN);
/** 허리선. 상의 밑단에 가려서 상의를 짧게 입을 때만 보인다 */
const WAIST_Y = yw + torso * 0.1;
const WAIST_X = ww * 1.08;
const hipFold = (s) => `M${q(s * hw * 1.02, yh + torso * 0.02)} Q${q(s * hw * 0.72, yh + torso * 0.1)} ${q(s * hw * 0.56, yh - torso * 0.02)}`;

const shorts = (c) => {
  const hemY = yc + L * 0.26;
  const outX = hipX + th * 1.32;
  const inX = Math.max(hipX - th * 1.12, 1);
  const d =
    `M${q(-WAIST_X, WAIST_Y)} L${q(WAIST_X, WAIST_Y)} C${q(hw * 1.1, yh)} ${q(outX, yc)} ${q(outX + 0.6, hemY)} Q${q(hipX, hemY + 1.6)} ${q(inX, hemY - 0.4)} L${q(0, yc + L * 0.04)} ` +
    `L${q(-inX, hemY - 0.4)} Q${q(-hipX, hemY + 1.6)} ${q(-outX - 0.6, hemY)} C${q(-outX, yc)} ${q(-hw * 1.1, yh)} ${q(-WAIST_X, WAIST_Y)} Z`;
  const cuff = (s) => `M${q(s * (outX - 0.4), hemY - L * 0.035)} Q${q(s * hipX, hemY + 1.6 - L * 0.035)} ${q(s * (inX + 0.4), hemY - 0.4 - L * 0.035)}`;
  const side = `M${q(hw * 0.5, WAIST_Y)} L${q(WAIST_X, WAIST_Y)} C${q(hw * 1.1, yh)} ${q(outX, yc)} ${q(outX + 0.6, hemY)} L${q(outX, hemY + 3)} L${q(hipX + th * 0.3, hemY + 3)} C${q(hipX + th * 0.5, yc)} ${q(hw * 0.7, yh)} ${q(hw * 0.5, WAIST_Y)} Z`;
  return flat(d, c) + clipped(d, shadow(side)) + fine(`M${q(0, yh - torso * 0.1)} L${q(0, yc + L * 0.04)} ${cuff(-1)} ${cuff(1)} ${hipFold(-1)} ${hipFold(1)}`, 0.7) + P(d);
};

const TRUNKS = "#d9dbe2";
// 하의를 고르지 않았을 때 입는 속바지. 몸에 붙고 밑단이 바깥으로 비스듬히 올라가서, 통이 넓고 밑단이 평평한 반바지와 구별된다.
const trunks = () => {
  const [outX, inX] = [hipX + th * 1.04, 0.7];
  const [outY, inY] = [yc + L * 0.1, yc + L * 0.145];
  const d =
    `M${q(-WAIST_X, WAIST_Y)} L${q(WAIST_X, WAIST_Y)} C${q(hw * 1.06, yh)} ${q(outX + 0.2, yc)} ${q(outX, outY)} Q${q(hipX, inY + 0.9)} ${q(inX, inY)} L${q(0, yc + L * 0.055)} ` +
    `L${q(-inX, inY)} Q${q(-hipX, inY + 0.9)} ${q(-outX, outY)} C${q(-outX - 0.2, yc)} ${q(-hw * 1.06, yh)} ${q(-WAIST_X, WAIST_Y)} Z`;
  const band = (s) => `M${q(s * outX, outY - 2.2)} Q${q(s * hipX, inY - 1.3)} ${q(s * inX, inY - 2.2)}`;
  const side = `M${q(hw * 0.6, WAIST_Y)} L${q(hw * 1.3, WAIST_Y)} L${q(hw * 1.3, inY + 3)} L${q(hipX + th * 0.35, inY + 3)} Q${q(hw * 0.84, yh)} ${q(hw * 0.6, WAIST_Y)} Z`;
  return flat(d, TRUNKS) + clipped(d, shadow(side, 0.16)) + fine(`${band(-1)} ${band(1)}`, 0.75) + P(d);
};

/** 치마 윗단 너비의 반 */
const skirtTop = ww * 1.06;
/** 주름치마. hemY까지 내려오고 밑단 너비의 반이 hemX다. over는 주름의 번호와 y로 자리를 잡는 at을 받아 무늬를 그린다 */
const pleated = (c, { hemY = yc + L * 0.27, hemX = hw * 1.5, count = 8, over, onTop = "" } = {}) => {
  const topX = skirtTop;
  const at = (i, y) => {
    const t = i / count;
    const k = (y - WAIST_Y) / (hemY - WAIST_Y);
    // 밑단은 가운데가 살짝 처진다.
    return [(-topX + 2 * topX * t) * (1 - k) + (-hemX + 2 * hemX * t) * k, y + Math.sin(t * Math.PI) * 2 * k];
  };
  let hem = "";
  for (let i = count; i >= 0; i--) {
    const [x, y] = at(i, hemY);
    const step = i > count / 2 ? -1.4 : 1.4;
    hem += i === count ? `${q(x, y)} ` : `L${q(x + (i === 0 ? 0 : 1.8), y - step * 0.6)} L${q(x, y)} `;
  }
  const drop = hemY - WAIST_Y;
  const d = `M${q(-topX, WAIST_Y)} L${q(topX, WAIST_Y)} C${q(topX * 1.15, WAIST_Y + drop * 0.4)} ${q(hemX * 0.96, hemY - drop * 0.3)} ${hem} C${q(-hemX * 0.96, hemY - drop * 0.3)} ${q(-topX * 1.15, WAIST_Y + drop * 0.4)} ${q(-topX, WAIST_Y)} Z`;
  let pleats = "";
  let faces = "";
  for (let i = 1; i < count; i++) {
    pleats += `M${q(...at(i, WAIST_Y))} L${q(...at(i, hemY))} `;
    if (i % 2 === 0) continue;
    const [x3, y3] = at(i + 0.42, hemY);
    faces += `M${q(...at(i, WAIST_Y))} L${q(...at(i, hemY))} L${q(x3, y3 + 1.6)} L${q(...at(i + 0.12, WAIST_Y + drop * 0.25))} Z `;
  }
  return flat(d, c) + clipped(d, (over?.(at, hemY) ?? "") + shadow(faces)) + fine(pleats, 0.8, FINE, seamOf(c)) + P(d) + onTop;
};

/** 주름 없이 퍼지는 치마. over는 치마 안에서만 보이는 무늬, onTop은 테두리 위에 얹는 장식이다 */
const flared = (c, hemY, hemX, { over = "", onTop = "" } = {}) => {
  const topX = skirtTop;
  const drop = hemY - WAIST_Y;
  const d = `M${q(-topX, WAIST_Y)} L${q(topX, WAIST_Y)} C${q(topX * 1.15, WAIST_Y + drop * 0.4)} ${q(hemX * 0.96, hemY - drop * 0.3)} ${q(hemX, hemY)} Q${q(0, hemY + 2.4)} ${q(-hemX, hemY)} C${q(-hemX * 0.96, hemY - drop * 0.3)} ${q(-topX * 1.15, WAIST_Y + drop * 0.4)} ${q(-topX, WAIST_Y)} Z`;
  const side = `M${q(topX * 0.5, WAIST_Y)} L${q(hemX + 4, WAIST_Y)} L${q(hemX + 4, hemY + 4)} L${q(hemX * 0.6, hemY + 4)} Z`;
  return flat(d, c) + clipped(d, over + shadow(side)) + P(d) + onTop;
};

const LEATHER = "#4a4b55", LEATHER_SHINE = "#9a9caa", SILVER = "#e4e5ea", GOLD = "#f6cf5f", DENIM = "#7f9ccb", WHITE = "#fdfbf8";
/** 청바지 박음질의 색. 밝은 천에서는 노란 실이 안 보여서 짙은 실로 바꾼다 */
const stitchOf = (c) => (isDeep(c, 200) ? "#f7e3a6" : "#c9975a");
/** 흰 줄의 색. 흰 천에서는 바탕보다 짙은 색으로 바꾼다 */
const paleOn = (c) => (isDeep(c, 215) ? WHITE : toneOf(c));
const stitch = (d, c, w = 0.9) => fine(d, 1, w, stitchOf(c));
const rivet = ([x, y], r = 0.85) => C(100 + x, y, r, GOLD, `stroke-width="${FINE * 0.8}"`);

/**
 * 바지통. 허벅지, 무릎, 밑단에서 다리 가운데로부터 벌어지는 폭을 그 자리 굵기의 배수로 적는다. 무릎과 밑단은 [바깥, 안쪽]이다.
 * bow는 무릎 아래가 바깥으로 부푸는 폭이고, drop은 밑단이 발목보다 내려가는 높이다
 */
const CUT = {
  straight: { thigh: 1.25, knee: [1.75, 1.6], hem: [2.5, 2.2] },
  slim: { thigh: 1.08, knee: [1.2, 1.2], hem: [1.65, 1.5] },
  tapered: { thigh: 1.34, knee: [1.75, 1.5], hem: [2, 1.8] },
  roomy: { thigh: 1.42, knee: [2.2, 1.6], hem: [3.2, 2.3] },
  wide: { thigh: 1.42, knee: [2.4, 1.6], hem: [4.3, 2.3], drop: footH * 0.45 },
  bootcut: { thigh: 1.06, knee: [1.05, 1.1], hem: [4.4, 2.3], bow: -1.5, drop: footH * 0.5 },
  balloon: { thigh: 1.5, knee: [2.5, 1.6], hem: [1.9, 1.7], bow: 2.6, drop: -L * 0.06 },
};
const SEAT_Y = yc + L * 0.05;

/** 오른쪽 바짓가랑이의 윤곽과, 그 위에 자리를 잡는 도구. 무늬를 이 도구로 그려야 통이 달라져도 가랑이를 따라간다 */
const trouserLeg = ({ thigh, knee, hem, bow = 0, drop = 0 }) => {
  const endY = ya - 0.4 + drop;
  const outT = hipX + th * thigh;
  const [outK, inK] = [kx + kn * knee[0], Math.max(kx - kn * knee[1], 0.6)];
  const [outH, inH] = [ax + an * hem[0], Math.max(ax - an * hem[1], 0.6)];
  const third = (endY - yk) / 3;
  const d =
    `M${q(0, WAIST_Y)} L${q(WAIST_X, WAIST_Y)} C${q(hw * 1.1, yh)} ${q(outT, yc)} ${q(outK, yk)} C${q(outK + (outH - outK) / 3 + bow, yk + third)} ${q(outH - (outH - outK) / 3 + bow, endY - third)} ${q(outH, endY)} ` +
    `Q${q((outH + inH) / 2, endY + 1.8)} ${q(inH, endY + 0.2)} C${q(inH - (inH - inK) / 3 - bow * 0.4, endY - third)} ${q(inK + (inH - inK) / 3 - bow * 0.4, yk + third)} ${q(inK, yk)} L${q(0, SEAT_Y)} Z`;
  const knots = [[WAIST_Y, 0, WAIST_X], [yh, 0, hw * 1.07], [yc, 0, outT * 0.97], [yk, inK, outK], [endY, inH, outH]];
  /** 가랑이의 y 높이에서 안쪽 선이 0, 바깥선이 1인 자리 */
  const at = (k, y) => {
    const next = Math.max(1, knots.findIndex(([ky]) => ky >= y));
    const [[y0, in0, out0], [y1, in1, out1]] = [knots[next - 1], knots[next] ?? knots.at(-1)];
    const t = y1 === y0 ? 1 : Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
    const inner = in0 + (in1 - in0) * t;
    return [inner + (out0 + (out1 - out0) * t - inner) * k, y];
  };
  /** 가랑이를 가로지르는 선 */
  const row = (y, from = -0.1, to = 1.1) => `M${q(...at(from, y))} Q${q(at((from + to) / 2, y)[0], y + 1.3)} ${q(...at(to, y))}`;
  /** 가랑이를 따라 내려가는 선 */
  const column = (k, from = WAIST_Y, to = endY + 2) => [from, ...knots.map(([y]) => y).filter((y) => y > from && y < to), to].map((y, i) => `${i ? "L" : "M"}${q(at(k, y)[0], y)}`).join(" ");
  /** 가랑이를 from에서 to 높이까지 두른 면. wider만큼 가랑이 밖으로 나온다 */
  const wrap = (from, to, wider = 0) => `M${q(at(0, from)[0] - wider * 0.4, from)} Q${q(at(0.5, from)[0], from + 1.3)} ${q(at(1, from)[0] + wider, from)} L${q(at(1, to)[0] + wider, to)} Q${q(at(0.5, to)[0], to + 1.8)} ${q(at(0, to)[0] - wider * 0.4, to)} Z`;
  return { d, endY, at, row, column, wrap };
};

/**
 * 바지 한 벌. draw는 오른쪽 가랑이의 도구와 어느 다리인지(왼쪽 -1, 오른쪽 1)를 받아 over와 onTop을 준다. 왼쪽은 뒤집어 놓는다.
 * 빛이 왼쪽 위에서 와서 오른다리는 바깥쪽, 왼다리는 안쪽에 그늘이 진다. isCreased면 다리 가운데의 주름선에서 그늘이 갈린다
 */
const trousers = (c, cut, draw, isCreased = false) => {
  const leg = trouserLeg(cut);
  const { at, endY } = leg;
  const pen = seamOf(c);
  const shades = {
    1: `${leg.column(isCreased ? 0.5 : 0.72)} L${q(40, endY + 4)} L${q(40, WAIST_Y)} Z`,
    "-1": isCreased ? `${leg.column(0.5)} L${q(-2, endY + 4)} L${q(-2, WAIST_Y)} Z` : `M${q(0, yc - 2)} L${q(...at(0.24, yk))} L${q(at(0.26, endY)[0], endY + 4)} L${q(-2, endY + 4)} Z`,
  };
  const folds = `M${q(...at(0.06, yk - L * 0.035))} Q${q(...at(0.26, yk + L * 0.005))} ${q(...at(0.46, yk - L * 0.012))} M${q(...at(0.14, endY - L * 0.065))} Q${q(...at(0.5, endY - L * 0.03))} ${q(...at(0.84, endY - L * 0.07))} ${hipFold(1)}`;
  const one = (side) => {
    const { over = "", onTop = "", isPlain = true } = draw(leg, side);
    return flat(leg.d, c) + clipped(leg.d, over + shadow(shades[side], isCreased ? 0.34 : 0.22)) + (isPlain ? fine(folds, 0.55, FINE, pen) : "") + P(leg.d) + onTop;
  };
  return flip(one(-1)) + one(1) + fine(`M${q(0, WAIST_Y)} L${q(0, SEAT_Y)}`, 0.8, FINE, pen);
};

/** 옆선에 비스듬히 낸 앞주머니와, 단추를 단 뒷주머니 */
const slashPocket = ({ at }, c, isBack) =>
  isBack
    ? fine(`M${q(...at(0.34, yh + 1))} Q${q(at(0.56, yh)[0], yh + 2)} ${q(...at(0.8, yh + 0.4))}`, 0.9, FINE * 1.5, seamOf(c)) + fine(`M${q(at(0.56, yh)[0], yh + 2.8)} L${q(at(0.56, yh)[0], yh + 3.6)}`, 0.9, FINE * 2.2, seamOf(c))
    : fine(`M${q(...at(0.66, yh - torso * 0.03))} L${q(...at(0.97, yc + L * 0.08))}`, 0.8, FINE * 1.2, seamOf(c));
const hemStitch = (leg, c) => fine(leg.row(leg.endY - L * 0.035, 0.04, 0.96), 0.5, FINE, seamOf(c));
/** 청바지의 뒤에 덧댄 오각형 주머니와 허리 밑의 이음매 */
const jeanSeat = ({ at }, c) => {
  const [top, bottom] = [yh - torso * 0.01, yc + L * 0.045];
  const d = `M${q(...at(0.3, top))} L${q(...at(0.82, top - 0.6))} L${q(at(0.84, top)[0] - 0.4, bottom - 2)} L${q(at(0.57, top)[0], bottom)} L${q(at(0.32, top)[0], bottom - 1.6)} Z`;
  return P(d, mix(c, "#ffffff", 0.08), `stroke-width="${FINE * 1.2}"`) + stitch(`M${q(at(0.34, top)[0], top + 2)} L${q(at(0.8, top)[0], top + 1.5)}`, c, 0.7) + stitch(`M${q(0, yh - torso * 0.03)} L${q(...at(1, yh - torso * 0.1))}`, c, 0.7);
};
/** 청바지의 둥근 앞주머니와 앞여밈 박음질 */
const jeanStitches = (leg, c, side, isBack) => {
  if (isBack) return jeanSeat(leg, c);
  const { at } = leg;
  const pocket = (dy) => `M${q(...at(0.44, yh - torso * 0.04))} Q${q(at(0.52, yc)[0], yc + L * 0.05 + dy)} ${q(...at(0.98, yc + L * 0.045 + dy))}`;
  return fine(pocket(-1.5), 0.8, FINE, seamOf(c)) + stitch(pocket(0), c) + (side > 0 ? stitch(`M${q(2.6, yh - torso * 0.04)} L${q(2.6, yc - L * 0.03)} Q${q(2.2, yc + L * 0.02)} ${q(0.4, yc + L * 0.03)}`, c) : "");
};
/** 접어 올려서 안감이 보이는 밑단 */
const rolledCuff = (leg, c, height = L * 0.1) => P(leg.wrap(leg.endY - height, leg.endY + 0.6, 0.7), mix(c, "#ffffff", 0.52)) + stitch(leg.row(leg.endY - height * 0.66, 0.06, 0.94), c, 0.8);

const pants = (c, c2, skin, isBack) => trousers(c, CUT.straight, (leg) => ({ onTop: slashPocket(leg, c, isBack) + hemStitch(leg, c) }));
const jeans = (c, c2, skin, isBack) => trousers(c, CUT.straight, (leg, side) => ({ over: stitch(leg.column(0.86, yc + L * 0.05), c, 0.8), onTop: jeanStitches(leg, c, side, isBack) + rolledCuff(leg, c) }));

// 무릎 아래가 부풀고 발목을 조인 바지. 옆줄과 조임끈이 흰색이다.
const joggers = (c, c2, skin, isBack) =>
  trousers(c, CUT.balloon, (leg) => {
    const { at, endY } = leg;
    const rib = toneOf(c, 0.24);
    const [top, bottom] = [endY - 0.8, ya + 0.6];
    const cuff = `M${q(at(0, endY)[0] - 0.3, top)} L${q(at(1, endY)[0] + 0.3, top)} L${q(at(0.94, endY)[0], bottom)} Q${q(ax, bottom + 1.4)} ${q(at(0.06, endY)[0], bottom)} Z`;
    const ribs = [0.26, 0.5, 0.74].map((k) => `M${q(at(k, endY)[0], top + 1.4)} L${q(at(k, endY)[0], bottom)}`).join(" ");
    const gathers = [0.3, 0.64].map((k) => `M${q(...at(k, endY - 1))} Q${q(...at(k + 0.02, endY - L * 0.04))} ${q(...at(k - 0.1, endY - L * 0.075))}`).join(" ");
    const cord = `M${q(1.9, yh - 2)} L${q(2.5, yc + L * 0.02)}`;
    return {
      isPlain: false,
      over: fine(leg.column(0.85), 1, 2.5, paleOn(c)),
      onTop: fine(`${gathers} ${hipFold(1)}`, 0.6, FINE, seamOf(c)) + P(cuff, rib) + fine(ribs, 0.5, FINE, seamOf(rib)) + (isBack ? "" : fine(cord, 1, 2.1) + fine(cord, 1, 1.2, paleOn(c))),
    };
  });

// 색을 고르지 않는 검은 가죽. 허벅지와 정강이의 광택과 무릎의 누빔 줄로 천 바지와 가른다.
const leatherpants = (c, c2, skin, isBack) =>
  trousers(LEATHER, CUT.slim, (leg) => {
    const { at, row, endY } = leg;
    const gloss = (from, to, k) => flat(`M${q(...at(k, from))} L${q(...at(k + 0.17, from + 1.4))} Q${q(...at(k + 0.13, (from + to) / 2))} ${q(...at(k + 0.1, to))} Q${q(...at(k - 0.05, (from + to) / 2))} ${q(...at(k, from))} Z`, LEATHER_SHINE);
    const quilting = [-0.085, -0.045, -0.005, 0.035].map((k) => row(yk + L * k)).join(" ");
    return { isPlain: false, over: gloss(yc + L * 0.05, yc + L * 0.33, 0.22) + gloss(yk + L * 0.1, yk + L * 0.3, 0.24) + (isBack ? "" : fine(quilting, 1, 0.75, LEATHER_SHINE)), onTop: (isBack ? slashPocket(leg, LEATHER, isBack) : "") + fine(`M${q(...at(0.8, endY - L * 0.1))} L${q(...at(0.8, endY - 0.6))}`, 1, 1, SILVER) };
  });

// 다리 가운데에 세운 주름선
const slacks = (c, c2, skin, isBack) =>
  trousers(
    c,
    CUT.tapered,
    ({ at, column, endY }) => ({
      isPlain: false,
      onTop: (isBack ? slashPocket({ at }, c, isBack) : "") + fine(column(0.5, WAIST_Y, endY + 0.6), 1, FINE * 1.7, seamOf(c)) + fine(`${isBack ? "" : `M${q(...at(0.76, WAIST_Y))} L${q(...at(0.7, yc + L * 0.02))} `}M${q(...at(0.56, endY - L * 0.05))} Q${q(...at(0.74, endY - L * 0.03))} ${q(...at(0.94, endY - L * 0.055))}`, 0.6, FINE, seamOf(c)),
    }),
    true,
  );

// 허벅지 옆으로 튀어나온 덮개 주머니
const cargo = (c, c2, skin, isBack) =>
  trousers(c, CUT.roomy, (leg) => {
    const { at } = leg;
    const [top, flapY, bottom] = [yc + L * 0.2, yc + L * 0.275, yk + L * 0.03];
    const box = (from, to, k0, k1) => `M${q(...at(k0, from))} L${q(at(k1, from)[0], from - 0.4)} L${q(at(k1, to)[0], to - 0.6)} L${q(at(k0, to)[0], to)} Z`;
    const button = at(0.79, flapY - 1.7);
    return {
      onTop: slashPocket(leg, c, isBack) + P(box(top, bottom, 0.44, 1.1), mix(c, SHADE, 0.12)) + fine(`M${q(...at(0.77, flapY))} L${q(...at(0.77, bottom - 0.4))}`, 0.5, FINE, seamOf(c)) + P(box(top - 1, flapY, 0.4, 1.14), toneOf(c, 0.3)) +
        C(100 + button[0], button[1], 0.9, WHITE, `stroke-width="${FINE * 0.8}"`) + hemStitch(leg, c),
    };
  });

// 신발을 덮는 넓은 통과 물 빠진 허벅지
const widedenim = (c, c2, skin, isBack) =>
  trousers(c, CUT.wide, (leg, side) => {
    const { at, endY } = leg;
    const [from, to] = [yc + L * 0.07, yk + L * 0.14];
    const faded = `M${q(...at(0.48, from))} C${q(...at(1, from - 1))} ${q(...at(0.96, to - 3))} ${q(...at(0.56, to))} C${q(...at(0.06, to + 2))} ${q(...at(0.02, from + 3))} ${q(...at(0.48, from))} Z`;
    const piles = `M${q(...at(0.04, endY - L * 0.1))} Q${q(...at(0.34, endY - L * 0.06))} ${q(...at(0.66, endY - L * 0.1))} M${q(...at(0.96, endY - L * 0.17))} Q${q(...at(0.7, endY - L * 0.12))} ${q(...at(0.4, endY - L * 0.16))}`;
    return { isPlain: false, over: flat(faded, mix(c, "#ffffff", 0.17)) + (isBack ? "" : fine([0, 3, 6].map((dy) => `M${q(...at(0.1, yc + L * 0.06 + dy))} L${q(...at(0.36, yc + L * 0.045 + dy))}`).join(" "), 1, 0.9, mix(c, "#ffffff", 0.34))), onTop: fine(piles, 0.6, FINE, seamOf(c)) + jeanStitches(leg, c, side, isBack) + stitch(leg.row(endY - L * 0.035, 0.03, 0.97), c) };
  });

// 앞무릎에 덧댄 천과 옆의 망치 고리. 고리는 뒤에서 보면 왼쪽에 있다
const doubleknee = (c, c2, skin, isBack) =>
  trousers(c, CUT.roomy, (leg, side) => {
    const { at, row } = leg;
    const [top, bottom] = [yc + L * 0.23, yk + L * 0.2];
    const pen = seamOf(c);
    const loop = `M${q(...at(0.98, yc + L * 0.02))} C${q(at(1, yc)[0] + 3.6, yc + L * 0.06)} ${q(at(1, yc)[0] + 3.2, yc + L * 0.15)} ${q(...at(0.98, yc + L * 0.18))}`;
    return {
      isPlain: false,
      over: isBack ? "" : flat(`M${q(-2, top)} Q${q(...at(0.5, top + 1.3))} ${q(30, top)} L${q(30, bottom)} Q${q(...at(0.5, bottom + 1.3))} ${q(-2, bottom)} Z`, toneOf(c, 0.34)) + fine(`${row(top)} ${row(bottom)}`, 1, FINE * 1.5, pen) + fine(`${row(top + 2.2)} ${row(bottom - 2.2)}`, 0.6, FINE, pen),
      onTop: (side > 0 !== !!isBack ? fine(loop, 1, 2.3) + fine(loop, 1, 1.2, c) : "") + P(leg.d) + slashPocket(leg, c, isBack) + hemStitch(leg, c) + (isBack ? "" : [[0.14, top + 4.2], [0.86, top + 4.2], [0.14, bottom - 3.4], [0.86, bottom - 3.4]].map(([k, y]) => rivet(at(k, y))).join("")),
    };
  });

/** 세로로 굵게 골이 진 바지 */
const corduroy = (c, c2, skin, isBack) => trousers(c, CUT.straight, (leg) => ({ isPlain: false, over: [0.12, 0.38, 0.64, 0.9].map((k) => fine(leg.column(k), 1, 1.9, toneOf(c, 0.38))).join(""), onTop: slashPocket(leg, c, isBack) }));

/** 무릎까지 붙고 그 아래로 퍼져서 신발을 덮는 바지 */
const bootcut = (c, c2, skin, isBack) =>
  trousers(c, CUT.bootcut, (leg) => {
    const { at, endY } = leg;
    const flares = `M${q(...at(0.5, yk + L * 0.06))} Q${q(...at(0.46, yk + L * 0.24))} ${q(...at(0.34, endY + 0.8))} M${q(...at(0.74, yk + L * 0.2))} Q${q(...at(0.72, yk + L * 0.3))} ${q(...at(0.68, endY + 0.6))}`;
    return { isPlain: false, onTop: slashPocket(leg, c, isBack) + fine(`${flares} M${q(...at(0.1, yk - L * 0.03))} Q${q(...at(0.3, yk + L * 0.005))} ${q(...at(0.52, yk - L * 0.015))}`, 0.65, FINE, seamOf(c)) + hemStitch(leg, c) };
  });

const checkpants = (c) => {
  const [bold, pale] = [toneOf(c, 0.52), paleOn(c)];
  return trousers(c, CUT.straight, ({ row, column }) => {
    const rows = Array.from({ length: 8 }, (_, i) => yh + 2 + i * 11);
    return { isPlain: false, over: fine([0.24, 0.76].map((k) => column(k)).join(" ") + rows.map((y) => ` ${row(y)}`).join(""), 0.75, 1.9, bold) + fine(`${column(0.5)} ${rows.map((y) => row(y + 5.5)).join(" ")}`, 0.9, 0.8, pale) };
  });
};

/** 얼룩 하나. 가운데에서 [dx, y]만큼 떨어진 자리에 가로 rx, 세로 ry로 퍼진다 */
const blotch = ([x, y], rx, ry) =>
  `M${q(x - rx, y)} C${q(x - rx, y - ry * 1.2)} ${q(x - rx * 0.2, y - ry * 0.6)} ${q(x + rx * 0.1, y - ry)} C${q(x + rx * 1.1, y - ry * 1.1)} ${q(x + rx * 1.1, y)} ${q(x + rx * 0.5, y + ry * 0.3)} C${q(x + rx * 0.4, y + ry * 1.3)} ${q(x - rx * 0.3, y + ry * 0.6)} ${q(x - rx * 0.6, y + ry)} C${q(x - rx * 1.2, y + ry)} ${q(x - rx, y + ry * 0.4)} ${q(x - rx, y)} Z`;
/** 얼룩의 자리. [가랑이 안의 k, 가랑이에서 밑단까지의 비율, 가로, 세로]고 두 다리가 서로 다르다 */
const CAMO = {
  1: { deep: [[0.3, 0.02, 5, 4.6], [0.86, 0.26, 5.4, 5], [0.28, 0.5, 5, 4.4], [0.8, 0.8, 5.6, 4.8]], light: [[0.8, 0.06, 3.8, 3.4], [0.2, 0.28, 3.6, 4], [0.76, 0.54, 4, 3.4], [0.2, 0.82, 3.8, 3.8]] },
  "-1": { deep: [[0.8, 0.08, 5.4, 5], [0.24, 0.3, 4.8, 4.4], [0.84, 0.58, 5.4, 4.6], [0.28, 0.86, 5, 4.4]], light: [[0.26, 0.06, 3.6, 3.8], [0.8, 0.34, 4, 3.6], [0.22, 0.6, 3.6, 3.8], [0.86, 0.84, 3.8, 3.4]] },
};
const camo = (c) =>
  trousers(c, CUT.roomy, (leg, side) => {
    const spots = (list, color) => flat(list.map(([k, t, rx, ry]) => blotch(leg.at(k, yc + (leg.endY - yc) * t), rx, ry)).join(" "), color);
    return { over: spots(CAMO[side].deep, isDeep(c) ? mix(c, "#ffffff", 0.2) : mix(c, "#33402f", 0.42)) + spots(CAMO[side].light, mix(c, "#ffffff", 0.42)), onTop: hemStitch(leg, c) };
  });

/** 멜빵의 바지. 가슴판은 overallBib이 상의 위에 그린다 */
const overall = (c, c2, skin, isBack) => trousers(c, CUT.roomy, (leg) => ({ over: stitch(leg.column(0.86, yc + L * 0.05), c, 0.8), onTop: rolledCuff(leg, c, L * 0.08) })) + overallHips(c, isBack);

const checkskirt = (c) => {
  const [bold, pale] = [toneOf(c, 0.64), paleOn(c)];
  return pleated(c, {
    over: (at, hemY) => {
      const drop = hemY - yh;
      const row = (k) => Array.from({ length: 9 }, (_, i) => `${i ? "L" : "M"}${q(...at(i, yh + drop * k))}`).join(" ");
      const column = (i) => `M${q(...at(i, WAIST_Y))} L${q(...at(i, hemY + 2))}`;
      return fine(`${[0.5, 2.5, 5.5, 7.5].map(column).join(" ")} ${row(0.16)} ${row(0.66)}`, 0.75, 2.2, bold) + fine(`${[1.5, 3.5, 4.5, 6.5].map(column).join(" ")} ${row(0.4)} ${row(0.88)}`, 0.9, 0.8, pale);
    },
  });
};

const zipper = (y1, y2) => fine(`M${q(0, y1)} L${q(0, y2)}`, 1, 2.8) + fine(`M${q(0, y1)} L${q(0, y2)}`, 1, 1.5, SILVER);
// 앞을 끝까지 여닫는 지퍼와 왼쪽의 광택
const leatherskirt = (c, c2, skin, isBack) => {
  const [hemY, hemX] = [yc + L * 0.24, hw * 1.3];
  const gloss = `M${q(-hw * 0.78, yh - 4)} L${q(-hw * 0.56, yh - 4)} Q${q(-hw * 0.62, yc)} ${q(-hw * 0.72, hemY - 4.6)} L${q(-hw * 0.9, hemY - 6)} Q${q(-hw * 0.9, yc)} ${q(-hw * 0.78, yh - 4)} Z M${q(-hw * 0.42, yh)} L${q(-hw * 0.34, yh)} L${q(-hw * 0.4, yc + 3)} L${q(-hw * 0.47, yc + 2)} Z`;
  return flared(c, hemY, hemX, {
    over: flat(gloss, mix(c, "#ffffff", 0.5)) + fine(`M${q(-hemX - 1, hemY - 2.6)} Q${q(0, hemY)} ${q(hemX + 1, hemY - 2.6)} M${q(hw * 0.5, WAIST_Y)} L${q(hw * 0.62, hemY + 1)}`, 0.7, FINE, seamOf(c)),
    onTop: isBack ? fine(`M${q(0, WAIST_Y)} L${q(0, hemY + 1)}`, 0.8, FINE, seamOf(c)) : zipper(WAIST_Y, hemY + 0.6) + P(`M${q(-1.5, yc - 3)} L${q(1.5, yc - 3)} L${q(1.2, yc + 2)} L${q(-1.2, yc + 2)} Z`, SILVER, `stroke-width="${FINE}"`),
  });
};

// 무릎 아래까지 곧게 떨어지고 앞 한쪽이 트여서 다리가 보인다. 다리가 먼저 그려져 있어서 트인 자리는 윤곽을 비워 둔다.
const midiskirt = (c, c2, skin, isBack) => {
  const [hemY, hemX, slitY] = [yk + L * 0.2, hw * 1.14, yk - L * 0.1];
  const d =
    `M${q(-skirtTop, WAIST_Y)} L${q(skirtTop, WAIST_Y)} C${q(hw * 1.08, yh - torso * 0.08)} ${q(hw * 1.2, yc)} ${q(hemX, hemY)} ` +
    `${isBack ? "" : `Q${q(hw * 0.95, hemY + 0.8)} ${q(hw * 0.78, hemY + 1)} Q${q(hw * 0.68, yk + L * 0.04)} ${q(hw * 0.46, slitY)} Q${q(hw * 0.42, yk + L * 0.06)} ${q(hw * 0.26, hemY + 1.6)} `}Q${q(-hw * 0.4, hemY + 2)} ${q(-hemX, hemY)} C${q(-hw * 1.2, yc)} ${q(-hw * 1.08, yh - torso * 0.08)} ${q(-skirtTop, WAIST_Y)} Z`;
  const sheen = `M${q(-hw * 0.74, yh)} Q${q(-hw * 0.5, yc + L * 0.14)} ${q(-hw * 0.66, hemY - 5)} Q${q(-hw * 0.9, yc + L * 0.2)} ${q(-hw * 0.74, yh)} Z`;
  const side = `M${q(hw * 0.7, WAIST_Y)} L${q(hw * 2, WAIST_Y)} L${q(hw * 2, hemY + 4)} L${q(hw * 0.9, hemY + 4)} Q${q(hw * 0.86, yc + L * 0.2)} ${q(hw * 0.7, WAIST_Y)} Z`;
  const folds = `M${q(hw * 0.46, isBack ? hemY : slitY)} Q${q(hw * 0.3, yc + L * 0.2)} ${q(hw * 0.4, yc - 2)} M${q(-hw * 0.16, yc + 4)} Q${q(-hw * 0.28, yk)} ${q(-hw * 0.2, hemY)}`;
  return flat(d, c) + clipped(d, flat(sheen, mix(c, "#ffffff", 0.24)) + shadow(side)) + fine(folds, 0.6, FINE, seamOf(c)) + P(d);
};

// 앞 가운데에 밝은 천을 세모로 이어 붙인 긴 청치마
const denimskirt = (c, c2, skin, isBack) => {
  const [hemY, hemX, gussetY] = [yk + L * 0.26, hw * 1.36, yk - L * 0.1];
  const pocket = (s, dy) => `M${q(s * hw * 0.42, yh - 4)} Q${q(s * hw * 0.5, yc + 3 + dy)} ${q(s * hw * 1.1, yc + 1 + dy)}`;
  const gusset = `M${q(0, gussetY)} L${q(hw * 0.56, hemY + 2)} Q${q(0, hemY + 2.8)} ${q(-hw * 0.56, hemY + 2)} Z`;
  /** 올이 풀린 밑단 */
  const frayed = flat(`M${q(-hemX - 2, hemY - 3)} Q${q(0, hemY - 0.6)} ${q(hemX + 2, hemY - 3)} L${q(hemX + 2, hemY + 4)} L${q(-hemX - 2, hemY + 4)} Z`, mix(c, "#ffffff", 0.34));
  const over =
    frayed + P(gusset, mix(c, "#ffffff", 0.42)) +
    fine(`${pocket(-1, -1.5)} ${pocket(1, -1.5)} M${q(0, WAIST_Y)} L${q(0, gussetY)}`, 0.8, FINE, seamOf(c)) +
    stitch(`${pocket(-1, 0)} ${pocket(1, 0)} M${q(-1.9, WAIST_Y)} L${q(-1.9, gussetY + 1)} L${q(-hw * 0.56 - 2, hemY + 2)} M${q(1.9, WAIST_Y)} L${q(1.9, gussetY + 1)} L${q(hw * 0.56 + 2, hemY + 2)}`, c);
  if (!isBack) return flared(c, hemY, hemX, { over });
  const seat = (s) => `M${q(s * hw * 0.28, yh)} L${q(s * hw * 0.84, yh - 0.6)} L${q(s * hw * 0.82, yc + 2)} L${q(s * hw * 0.55, yc + 4)} L${q(s * hw * 0.3, yc + 2)} Z`;
  return flared(c, hemY, hemX, {
    over: frayed + fine(`M${q(0, WAIST_Y)} L${q(0, yk)} M${q(0, yk)} L${q(1.8, hemY + 2)}`, 0.9, FINE * 1.3, seamOf(c)) + stitch(`M${q(-hw * 1.2, yh - torso * 0.11)} L${q(0, yh - torso * 0.05)} L${q(hw * 1.2, yh - torso * 0.11)} M${q(1.8, yh - 2)} L${q(1.8, yk)}`, c) + [-1, 1].map((s) => P(seat(s), mix(c, "#ffffff", 0.1), `stroke-width="${FINE * 1.2}"`)).join(""),
  });
};

export const BOTTOM = { none: trunks, shorts, skirt: (c) => pleated(c), pants, jeans, joggers, leatherpants, slacks, cargo, widedenim, doubleknee, corduroy, bootcut, checkpants, camo, overall, checkskirt, leatherskirt, midiskirt, denimskirt };

const BIB_WAIST = yw + torso * 0.11;
/**
 * 멜빵바지에 넣어 입은 상의의 몸판. 품이 넉넉한 상의는 밑단이 골반보다 넓어서, 자르지 않으면 바지 옆으로 옷자락이 나온다.
 * body는 몸판의 둘레를 첫 path로 그린 SVG고, 잘린 자리에는 그 둘레 안에서만 선을 긋는다
 */
export const tucked = (body) => {
  const outline = /^<path d="([^"]+)"/.exec(body)?.[1];
  const y = BIB_WAIST + 1.6;
  return clipped(`M${q(-60, ys - 40)} L${q(60, ys - 40)} L${q(60, y)} L${q(-60, y)} Z`, body) + (outline ? clipped(outline, fine(`M${q(-60, y)} L${q(60, y)}`, 1, LINE)) : "");
};

const BIB_TOP = ys + torso * 0.27;
/** 가슴판에서 골반까지 한 번에 이어지는 그늘. 두 조각이 저마다 잘라 써서 허리에서 끊기지 않는다 */
const BIB_SHADE = `M${q(hw * 0.36, BIB_TOP)} L${q(hw * 1.4, BIB_TOP)} L${q(hw * 1.4, SEAT_Y)} L${q(hw * 0.84, SEAT_Y)} Q${q(hw * 0.6, yw)} ${q(hw * 0.36, BIB_TOP)} Z`;
const beltAt = (y) => `M${q(-hw * 1.02, y)} Q${q(0, y + 2)} ${q(hw * 1.02, y)}`;
const BELT = 4.6;

/**
 * 멜빵의 골반 앞. 상의가 아니라 하의에 그려야 걸을 때 다리와 같이 휘고, 상의가 하의에 드리우는 그늘이 허벅지를 가로지르는 선으로 보이지 않는다.
 * 아래쪽은 선을 긋지 않고 가운데를 내려서 바지와 이어 보이게 한다
 */
const overallHips = (c, isBack) => {
  const endY = yc + 1;
  const side = (s) => `C${q(s * hw * 1.15, yh)} ${q(s * hw * 1.1, yh - torso * 0.1)} ${q(s * hw * 0.98, BIB_WAIST)}`;
  const d = `M${q(-hw * 1.13, endY)} ${side(-1)} L${q(hw * 0.98, BIB_WAIST)} C${q(hw * 1.1, yh - torso * 0.1)} ${q(hw * 1.15, yh)} ${q(hw * 1.13, endY)} Q${q(hw * 0.5, endY + 1)} ${q(0, SEAT_Y)} Q${q(-hw * 0.5, endY + 1)} ${q(-hw * 1.13, endY)} Z`;
  const seatPocket = (s) => `M${q(s * hw * 0.24, yh - 1)} L${q(s * hw * 0.82, yh - 1)} L${q(s * hw * 0.8, yc + 1.4)} L${q(s * hw * 0.53, yc + 3.4)} L${q(s * hw * 0.26, yc + 1.4)} Z`;
  const pocket = (s) => `M${q(s * hw * 0.5, BIB_WAIST + 5)} Q${q(s * hw * 0.56, yh - 1)} ${q(s * hw * 1.1, yh - 1)}`;
  return (
    flat(d, c) + clipped(d, shadow(BIB_SHADE)) + fine(`M${q(0, BIB_WAIST + 5.6)} L${q(0, SEAT_Y)}`, 0.85, FINE, seamOf(c)) + (isBack ? P([-1, 1].map(seatPocket).join(" "), mix(c, "#ffffff", 0.16), `stroke-width="${FINE * 1.2}"`) : stitch(`${pocket(-1)} ${pocket(1)}`, c)) + P([-1, 1].map((s) => `M${q(s * hw * 1.13, endY)} ${side(s)}`).join(" ")) +
    [-1, 1].map((s) => rivet([s * hw * 0.98, BIB_WAIST + 8]) + rivet([s * hw * 1.03, BIB_WAIST + 12])).join("")
  );
};

/** 등에서 엇갈려 허리띠에 달리는 멜빵 끈 */
const overallStraps = (c) => {
  const strap = (s) => P(`M${q(s * hw * 0.68, ys - 0.2)} L${q(s * hw * 0.9, ys + 0.2)} L${q(-s * hw * 0.34, BIB_WAIST + 1)} L${q(-s * hw * 0.58, BIB_WAIST + 1)} Z`, c);
  const belt = `M${q(-hw * 0.98, BIB_WAIST)} Q${q(0, BIB_WAIST + 2)} ${q(hw * 0.98, BIB_WAIST)} L${q(hw * 1.02, BIB_WAIST + BELT)} Q${q(0, BIB_WAIST + BELT + 2)} ${q(-hw * 1.02, BIB_WAIST + BELT)} Z`;
  return strap(-1) + strap(1) + P(belt, c) + [-1, 1].map((s) => rivet([s * hw * 0.46, BIB_WAIST + 2.6], 1)).join("");
};

/** 멜빵의 가슴판과 허리띠. 상의 위에 그리고, 그 아래는 overallHips가 잇는다 */
export const overallBib = (c = DENIM, isBack = false) => {
  if (isBack) return overallStraps(c);
  const [top, waistY] = [BIB_TOP, BIB_WAIST];
  const edge = (s) => `M${q(s * hw * 1.02, waistY + BELT)} L${q(s * hw * 0.98, waistY)} C${q(s * hw * 0.72, waistY - torso * 0.05)} ${q(s * hw * 0.62, yw - torso * 0.06)} ${q(s * hw * 0.58, top)}`;
  const d = `${edge(-1)} L${q(hw * 0.58, top)} C${q(hw * 0.62, yw - torso * 0.06)} ${q(hw * 0.72, waistY - torso * 0.05)} ${q(hw * 0.98, waistY)} L${q(hw * 1.02, waistY + BELT)} Q${q(0, waistY + BELT + 2)} ${q(-hw * 1.02, waistY + BELT)} Z`;
  const strap = (s) => P(`M${q(s * hw * 0.34, top + 2.4)} L${q(s * hw * 0.68, ys - 0.2)} L${q(s * hw * 0.9, ys + 0.2)} L${q(s * hw * 0.56, top + 2.4)} Z`, c);
  const pouch = `M${q(-hw * 0.32, top + 5.4)} L${q(hw * 0.32, top + 5.4)} L${q(hw * 0.32, top + 13)} L${q(0, top + 15.4)} L${q(-hw * 0.32, top + 13)} Z`;
  return (
    strap(-1) + strap(1) + flat(d, c) + clipped(d, shadow(BIB_SHADE)) +
    fine(`${beltAt(waistY)} ${beltAt(waistY + BELT)}`, 0.85, FINE, seamOf(c)) + stitch(`M${q(-hw * 0.5, top + 1.9)} L${q(hw * 0.5, top + 1.9)}`, c) +
    P(`${edge(-1)} L${q(hw * 0.58, top)} ${edge(1)}`) + P(pouch, mix(c, "#ffffff", 0.16), `stroke-width="${FINE * 1.2}"`) + stitch(`M${q(-hw * 0.28, top + 7.2)} L${q(hw * 0.28, top + 7.2)}`, c, 0.8) +
    [-1, 1].map((s) => rivet([s * hw * 0.45, top + 1.9], 1.5)).join("")
  );
};

/* 만나기에서 물에 들어갈 때 남자 캐릭터가 골반에 두르는 수건 */
export const BATH_BOTTOM = {
  towel: (c = "#fff7ea", c2, skin, isBack) => {
    const [top, hemY] = [yw + torso * 0.16, yc + L * 0.2];
    const d = `M${q(-ww * 1.08, top)} Q${q(0, top + 1.6)} ${q(ww * 1.08, top)} C${q(hw * 1.1, yh)} ${q(hw * 1.14, yc)} ${q(hw * 1.14, hemY)} Q${q(0, hemY + 2)} ${q(-hw * 1.14, hemY)} C${q(-hw * 1.14, yc)} ${q(-hw * 1.1, yh)} ${q(-ww * 1.08, top)} Z`;
    const fold = `M${q(ww * 0.5, top + 1.2)} C${q(hw * 0.5, yh)} ${q(hw * 0.56, yc)} ${q(hw * 0.6, hemY + 1)}`;
    const band = (y) => `<path d="M${q(-40, y)} Q${q(0, y + 1.6)} ${q(40, y)}" fill="none" stroke="${c2}" stroke-width="1.7"/>`;
    return flat(d, c) + clipped(d, (c2 ? band(hemY - 6.4) + band(hemY - 3.6) : "") + flat(`${fold} L${q(hw * 1.4, hemY + 3)} L${q(hw * 1.4, top)} Z`, mix(c, "#5d587c", 0.14))) + (isBack ? "" : fine(fold, 0.6)) + P(d);
  },
};
