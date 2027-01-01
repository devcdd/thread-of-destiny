// 옷을 그리는 공용 도구. 몸판(shirt)과 소매(sleeve)를 품(FIT)에서 만들어서, 팔의 자세마다 소매를 따로 그리지 않는다.
// 상의는 tops.js와 outers.js, 하의와 신발은 bottoms.js에 있다.
import { M, q } from "./body.js";
import { clipped, fine, FINE, flat, flip, P, part } from "./draw.js";
import { armSkin, hand, tube, WIDE } from "./skin.js";

const { nl, nw, ys, sw, torso, yw, yh, hw, ww, ua, ease, L, yk } = M;

/**
 * 옷의 품. 가로는 가운데에서 잰 거리다.
 * neck 목둘레 너비의 반, seam 어깨 솔기의 위쪽 끝, pit 소매 밑이 몸판에 붙는 겨드랑이, side 허리께 옆선, hem 밑단의 [너비의 반, y]
 * loose 소매가 팔보다 남는 품, band 밑단을 조인 단의 높이
 */
export const FIT = {
  slim: { neck: nw * 1.6, seam: [sw - ua * 0.55, ys + ua * 0.25], pit: [sw - ua * 1.62, ys + torso * 0.21], side: ww * 1.14, hem: [hw * 1.05, yh + torso * 0.01], loose: 0.45 },
  tee: { neck: nw * 1.75, seam: [sw - ua * 0.35, ys + ua * 0.2], pit: [sw - ua * 1.45, ys + torso * 0.27], side: sw * 0.97, hem: [hw * 1.12, yh + torso * 0.01], loose: 0.9 },
  loose: { neck: nw * 1.75, seam: [sw - ua * 0.15, ys + ua * 0.3], pit: [sw - ua * 1.05, ys + torso * 0.3], side: sw * 1.02, hem: [hw * 1.25, yh + torso * 0.13], loose: ease * 0.55 },
  long: { neck: nw * 1.75, seam: [sw - ua * 0.15, ys + ua * 0.3], pit: [sw - ua * 1.05, ys + torso * 0.3], side: sw * 1.04, hem: [hw * 1.36, yk - L * 0.05], loose: ease * 0.6 },
};

/** 옷에 지는 그늘. 무늬 위에 얹으니 불투명한 shadeOf 대신 같은 색을 옅게 겹쳐서 무늬가 비치게 한다 */
export const shadow = (d) => flat(d, "#5d587c", 0.2);

const NECK_Y = ys - 0.6;
/** 목둘레가 가장 깊이 파이는 곡선의 제어점 */
const DIP_Y = ys + (nl * 0.32 + torso * 0.035) * 2 + 0.6;
/** 목둘레 선. 몸판 위쪽이 이 선을 따라 파인다 */
export const neckline = ({ neck }, dip = DIP_Y) => `M${q(-neck, NECK_Y)} Q${q(0, dip)} ${q(neck, NECK_Y)}`;

/** 몸판의 둘레. 목둘레에서 왼쪽 어깨, 옆선, 밑단을 돌아 오른쪽 어깨로 온다 */
export const bodice = ({ neck, seam, pit, side, hem: [hemX, hemY], band = 0 }, dip = DIP_Y) => {
  const down = (s) => `C${q(s * side, yw)} ${q(s * hemX, Math.min(yw + torso * 0.1, hemY - band))} ${q(s * hemX, hemY - band)}`;
  const up = `C${q(hemX, Math.min(yw + torso * 0.1, hemY - band))} ${q(side, yw)} ${q(...pit)}`;
  const bottom = band
    ? `C${q(-hemX, hemY - band * 0.3)} ${q(-hemX * 0.96, hemY)} ${q(-hemX * 0.9, hemY)} Q${q(0, hemY + 1.8)} ${q(hemX * 0.9, hemY)} C${q(hemX * 0.96, hemY)} ${q(hemX, hemY - band * 0.3)} ${q(hemX, hemY - band)}`
    : `Q${q(0, hemY + 1.8)} ${q(hemX, hemY)}`;
  return `M${q(-neck, NECK_Y)} L${q(-seam[0], seam[1])} L${q(-pit[0], pit[1])} ${down(-1)} ${bottom} ${up} L${q(...seam)} L${q(neck, NECK_Y)} Q${q(0, dip)} ${q(-neck, NECK_Y)} Z`;
};

/** 빛이 왼쪽 위에서 와서 몸판 오른쪽에 지는 그늘 */
const sideShade = ({ pit: [pitX, pitY], side, hem: [hemX, hemY] }) =>
  shadow(
    `M${q(pitX, pitY)} C${q(side, yw)} ${q(hemX, yw + torso * 0.1)} ${q(hemX, hemY)} L${q(hemX, hemY + 3)} L${q(hemX * 0.42, hemY + 3)} C${q(hemX * 0.62, yw + torso * 0.1)} ${q(sw * 0.66, yw - torso * 0.1)} ${q(pitX * 0.8, pitY - torso * 0.02)} Z`,
  );
/** 겨드랑이에서 가슴으로 잡히는 주름과 허리께의 주름 */
const folds = ({ pit: [pitX, pitY], hem: [hemX, hemY] }) =>
  fine(
    `M${q(-pitX + 0.6, pitY + torso * 0.04)} Q${q(-pitX * 0.8, pitY + torso * 0.1)} ${q(-pitX * 0.72, pitY + torso * 0.2)} M${q(pitX - 0.6, pitY + torso * 0.04)} Q${q(pitX * 0.8, pitY + torso * 0.1)} ${q(pitX * 0.72, pitY + torso * 0.2)} ` +
      `M${q(-hemX * 0.86, Math.min(hemY, yh + torso * 0.1) - torso * 0.16)} Q${q(-hemX * 0.7, Math.min(hemY, yh + torso * 0.1) - torso * 0.1)} ${q(-hemX * 0.66, Math.min(hemY, yh + torso * 0.1) - torso * 0.03)}`,
    0.5,
  );
/** 밑단에서 up만큼 위에 밑단을 따라 긋는 선 */
export const hemLine = ({ hem: [hemX, hemY] }, up = torso * 0.045, op = 0.45) => fine(`M${q(-hemX + 0.6, hemY - up)} Q${q(0, hemY + 1.8 - up)} ${q(hemX - 0.6, hemY - up)}`, op);

/**
 * 몸판 한 장. 옆 그늘과 주름을 넣고 테두리를 두른다.
 * over는 몸판 안에서만 보이게 얹는 무늬고, onTop은 테두리까지 그린 뒤에 얹는 단추나 주머니다. stitch가 false면 밑단 선을 긋지 않는다
 */
export const shirt = (fit, c, { over = "", onTop = "", stitch = true, dip } = {}) => {
  const d = bodice(fit, dip);
  return flat(d, c) + clipped(d, over + sideShade(fit)) + folds(fit) + (stitch ? hemLine(fit) : "") + P(d) + onTop;
};

/** 목둘레를 따라 두른 단. 라운드 티의 목이다 */
export const neckBand = ({ neck }, c, width = torso * 0.035, dip = DIP_Y) =>
  P(`M${q(-neck, NECK_Y)} Q${q(0, dip)} ${q(neck, NECK_Y)} L${q(neck * 1.16, NECK_Y + 0.8)} Q${q(0, dip + width * 2)} ${q(-neck * 1.16, NECK_Y + 0.8)} Z`, c, `stroke-width="${FINE * 1.1}"`);

/** 몸통에 붙는 팔 조각에 다는 표시. rig.ts가 이 조각의 첫 점을 솔기 위쪽, 끝 점을 겨드랑이로 읽는다 */
export const SLEEVE = 'data-mat="sleeve"';
const mid = ([outer, inner], k) => [outer[0] + (inner[0] - outer[0]) * k, outer[1] + (inner[1] - outer[1]) * k];
/** 팔꿈치 둘레에서 그늘이 좁아지는 길이. 접은 아래팔이 위팔을 덮을 때 그늘의 끝이 네모나게 끊겨 보이지 않는다 */
const SHADE_PINCH = 0.42;
const shadeEdge = (u) => 0.62 + 0.38 * Math.max(0, 1 - Math.abs(u - 1) / SHADE_PINCH) ** 0.8;
/** 소매의 몸 쪽에 from부터 to까지 지는 그늘 */
export const sleeveShade = (ring, from, to) => {
  const stops = [from, ...[0.58, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.42].filter((u) => u > from && u < to), to];
  const line = (points) => points.map((point) => q(...point)).join(" L");
  return shadow(`M${line(stops.map((u) => ring(u)[1]))} L${line(stops.map((u) => mid(ring(u), shadeEdge(u))).reverse())} Z`);
};
const across = ([outer, inner]) => `M${q(...outer)} L${q(...inner)}`;

/**
 * 소매를 그리는 함수를 만든다. to는 길이로 0.6이 반팔, 1이 팔꿈치, 2가 손목이고 2.1쯤이면 손등을 덮는다.
 * flare는 소맷부리로 갈수록 벌어지는 폭, cuff는 소맷부리에서 그만큼 위에 긋는 단 선이다.
 * over는 소매 안에서만 보이게 얹는 무늬로, u 자리를 가로지르는 선의 양 끝을 주는 ring을 받아 그린다.
 * 굽힌 팔에서는 위팔과 아래팔을 따로 부르고, 그때의 ring은 팔이 굽지 않고 곧게 이어진 것으로 쳐서 한쪽 무늬가 다른 쪽에 비치지 않는다
 */
export const sleeve = (fit, c, { to = 0.6, flare = 0, cuff = 0.1, over, isShaded = to > 1 } = {}) => (pose) => {
  const { upper, fore, ring } = tube(pose, { to, flare, loose: fit.loose, seam: fit.seam, pit: fit.pit });
  const near = fore ? (u) => ring(u, false) : ring;
  const far = (u) => ring(u, true);
  const cuffLine = cuff ? fine(across(ring(to - cuff)), 0.5) : "";
  // 몸통에 붙는 조각은 rig가 찾아서 높이 든 팔의 어깨를 둥글게 닫는다. 무늬와 그늘이 테두리 안쪽을 덮어서 테두리를 한 번 더 긋는다.
  const onUpper = clipped(upper, (over?.(near) ?? "") + (isShaded ? sleeveShade(near, pose === WIDE ? 0 : 0.5, fore ? 1 : to) : "")) + (pose === WIDE ? "" : fine(`M${q(...fit.seam)} L${q(...fit.pit)}`, 0.35));
  if (!fore) return { upper: P(upper, c, SLEEVE) + onUpper + cuffLine + P(upper), fore: "" };
  return { upper: P(upper, c, SLEEVE) + onUpper + P(upper), fore: flat(fore, c) + clipped(fore, (over?.(far) ?? "") + (isShaded ? sleeveShade(far, 1.05, to) : "")) + cuffLine + P(fore) };
};

/**
 * 두 팔. po는 [왼팔, 오른팔]의 자세다. worn은 sleeve가 만든 함수고, 비우면 맨팔이다.
 * 굽힌 팔은 아래팔이 위팔의 소매 앞에 오게 위팔, 위 소매, 아래팔, 아래 소매 순서로 그린다
 */
export const arms = (po, skin, worn) => {
  const one = (pose) => {
    const bare = armSkin(pose, skin, !worn);
    const own = worn?.(pose) ?? { upper: "", fore: "" };
    return bare.upper + (pose === "down" || pose === WIDE ? hand(skin) : "") + own.upper + bare.fore + own.fore;
  };
  return part("arm-l", flip(one(po[0]))) + part("arm-r", one(po[1]));
};
