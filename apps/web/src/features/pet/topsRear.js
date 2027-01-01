// 뒤에서 본 상의. tops.js와 같은 몸판에서 단추, 주머니, 깃 앞쪽처럼 앞에만 있는 것을 빼고 뒤에서 보이는 깃과 솔기를 넣는다.
// 함수마다 (색, 포인트 색, 살갗)을 받아 [팔보다 먼저 그리는 몸판, 팔 위에 얹는 깃]을 준다. 팔은 앞모습의 것을 그대로 쓴다.
import { M, q } from "./body.js";
import { FIT, neckBand, shirt } from "./clothes.js";
import { clipped, fine, FINE, flat, P, shadeOf } from "./draw.js";
import { chest } from "./skin.js";
import { bandFill, bandLine, DRESS, dressBelt, dressSkirt, hemStripe, KNIT, paleOn, plaid, ribOf, ribs, rugbyBands, SHIRT, snowflakes, SNUG, stripes, TANK, toneOf, TRACK, VEST, WHITE } from "./tops.js";

const { nw, ys, sw, torso, yw, yc, hw, ww, L, armL } = M;

/** 뒤 목둘레는 거의 파이지 않는다. 몸판 위쪽 곡선의 제어점이다 */
export const REAR_DIP = ys + 2.6;
/** 뒷목을 감싸며 접힌 깃. wide는 어깨 쪽으로 벌어지는 너비고 deep은 가운데가 내려오는 y다 */
export const foldedCollar = (c, wide = nw * 2.05, deep = ys + torso * 0.075, tall = 3.2) =>
  P(`M${q(-nw * 1.12, ys - tall)} Q${q(0, ys - tall - 1.6)} ${q(nw * 1.12, ys - tall)} C${q(nw * 1.5, ys - tall * 0.6)} ${q(wide * 0.94, ys - 0.8)} ${q(wide, ys + 1.6)} Q${q(0, deep * 2 - ys - 1.6)} ${q(-wide, ys + 1.6)} C${q(-wide * 0.94, ys - 0.8)} ${q(-nw * 1.5, ys - tall * 0.6)} ${q(-nw * 1.12, ys - tall)} Z`, c);
/** 뒷목에 세운 깃. puff만큼 옆으로 부푼다 */
export const standingCollar = (c, puff = 0, tall = 4.6) => {
  const end = nw * 1.9 + puff * 0.5;
  return P(`M${q(-nw * 1.34, ys - tall)} Q${q(0, ys - tall - 1.8)} ${q(nw * 1.34, ys - tall)} C${q(nw * 1.5 + puff, ys - tall * 0.7)} ${q(end + puff, ys - 0.4)} ${q(end, ys + 1.8)} Q${q(0, ys + torso * 0.1)} ${q(-end, ys + 1.8)} C${q(-end - puff, ys - 0.4)} ${q(-nw * 1.5 - puff, ys - tall * 0.7)} ${q(-nw * 1.34, ys - tall)} Z`, c);
};
/** 어깨뼈를 가로지르는 이음매 */
const yoke = (fit, y = ys + torso * 0.2) => fine(`M${q(-fit.pit[0] + 0.4, y)} Q${q(0, y + 2)} ${q(fit.pit[0] - 0.4, y)}`, 0.55);

const plain = (fit, { trim, width, ...rest } = {}) => (c) => [shirt(fit, c, { ...rest, dip: REAR_DIP }), neckBand(fit, trim ?? c, width, REAR_DIP)];
/** 단을 조인 니트. over는 몸판의 무늬다 */
const knit = (fit, c, rib, over = "") => shirt(fit, c, { over: over + bandFill(fit, rib), stitch: false, dip: REAR_DIP }) + bandLine(fit) + ribs(fit);

export const TOP_REAR = {
  tee: plain(FIT.tee),
  stripe: (c, c2) => plain(FIT.tee, { over: stripes(c2 ?? toneOf(c)) })(c),
  sweater: (c, c2) => [knit(KNIT, c, c2 ?? toneOf(c)), neckBand(KNIT, c2 ?? toneOf(c), torso * 0.05, REAR_DIP)],
  long: plain(SNUG),
  tank: (c, c2, skin) => {
    const dip = ys + torso * 0.16;
    return [chest(skin) + shirt(TANK, c, { dip, onTop: fine(`M${q(-TANK.neck - 1.5, ys)} Q${q(0, dip + 3.4)} ${q(TANK.neck + 1.5, ys)}`, 0.6) }), ""];
  },
  turtleneck: (c) => {
    const fold = `M${q(-nw * 1.2, ys - 6)} Q${q(0, ys - 7.4)} ${q(nw * 1.2, ys - 6)} C${q(nw * 1.5, ys - 3)} ${q(nw * 1.66, ys)} ${q(nw * 1.72, ys + 2)} Q${q(0, ys + 5)} ${q(-nw * 1.72, ys + 2)} C${q(-nw * 1.66, ys)} ${q(-nw * 1.5, ys - 3)} ${q(-nw * 1.2, ys - 6)} Z`;
    const lines = [-0.9, -0.45, 0, 0.45, 0.9].map((t) => `M${q(nw * 1.24 * t, ys - 5.2 - (1 - t * t) * 0.8)} L${q(nw * 1.56 * t, ys + 1.8 + (1 - t * t) * 1.2)}`).join(" ");
    return [shirt(SNUG, c, { dip: REAR_DIP }), P(fold, c) + fine(lines, 0.5)];
  },
  sweatshirt: (c) => [knit(KNIT, c, ribOf(c)), neckBand(KNIT, ribOf(c), torso * 0.045, REAR_DIP)],
  // 어깨 이음매 가운데에서 맞주름이 내려간다.
  shirt: (c) => [shirt(SHIRT, c, { dip: REAR_DIP, onTop: yoke(SHIRT) + fine(`M${q(-1.5, ys + torso * 0.224)} L${q(-1, yw + 2)} M${q(1.5, ys + torso * 0.224)} L${q(1, yw + 2)}`, 0.5) }), foldedCollar(WHITE)],
  flannel: (c, c2) => [shirt(FIT.loose, c, { over: plaid(c, c2), dip: REAR_DIP, onTop: yoke(FIT.loose) }), foldedCollar(c)],
  vest: (c, c2) => [shirt(VEST, c, { over: bandFill(VEST, c2 ?? paleOn(c)), stitch: false, dip: REAR_DIP }) + bandLine(VEST) + neckBand(VEST, c2 ?? paleOn(c), undefined, REAR_DIP + 1.6), foldedCollar(WHITE)],
  jersey: (c, c2) => {
    const line = c2 ?? paleOn(c);
    const across = `M${q(-sw * 1.1, ys + torso * 0.3)} Q${q(0, ys + torso * 0.34)} ${q(sw * 1.1, ys + torso * 0.3)}`;
    return [shirt(TRACK, c, { over: bandFill(TRACK, toneOf(c, 0.2)) + fine(across, 1, 2.2, line), stitch: false, dip: REAR_DIP }) + bandLine(TRACK) + ribs(TRACK), standingCollar(c, 0, 3.6) + fine(`M${q(-nw * 1.5, ys - 0.8)} Q${q(0, ys + torso * 0.03)} ${q(nw * 1.5, ys - 0.8)}`, 1, 1.1, line)];
  },
  // 세일러 깃은 뒤에서 네모나게 등을 덮는다.
  sailor: (c) => {
    const flap = `M${q(-nw * 1.3, ys - 2.6)} Q${q(0, ys - 4)} ${q(nw * 1.3, ys - 2.6)} L${q(sw * 0.9, ys + 0.6)} L${q(sw * 0.82, ys + torso * 0.36)} Q${q(0, ys + torso * 0.385)} ${q(-sw * 0.82, ys + torso * 0.36)} L${q(-sw * 0.9, ys + 0.6)} Z`;
    const edge = `M${q(-sw * 0.79, ys + 2)} L${q(-sw * 0.74, ys + torso * 0.325)} Q${q(0, ys + torso * 0.35)} ${q(sw * 0.74, ys + torso * 0.325)} L${q(sw * 0.79, ys + 2)}`;
    return [shirt(FIT.tee, WHITE, { over: hemStripe(FIT.tee, torso * 0.06, 2, c), stitch: false, dip: REAR_DIP }), P(flap, c) + fine(edge, 1, 0.9, paleOn(c))];
  },
  // 등 가운데에 지퍼가 있다.
  dress: (c, c2) => [dressSkirt(c, c2 ?? toneOf(c)) + shirt(DRESS, c, { stitch: false, dip: REAR_DIP, onTop: fine(`M${q(0, ys + 4)} L${q(0, yw - 1)}`, 0.7) + dressBelt(c2 ?? toneOf(c)) }), foldedCollar(WHITE, nw * 2.25, ys + torso * 0.1)],
  rugby: (c, c2) => [shirt(FIT.tee, c, { over: rugbyBands(c2 ?? paleOn(c)), dip: REAR_DIP, onTop: yoke(FIT.tee, ys + torso * 0.17) }), foldedCollar(WHITE)],
  nordic: (c, c2) => [knit(KNIT, c, ribOf(c), snowflakes(c2 ?? paleOn(c))), neckBand(KNIT, ribOf(c), torso * 0.045, REAR_DIP)],

  // 물에 들어갈 때만 입는 수건 차림
  bare: (c, c2, skin) => [chest(skin, true) + fine(`M${q(0, ys + torso * 0.2)} Q${q(0.5, yw)} ${q(0, yw + torso * 0.2)} M${q(-sw * 0.52, ys + torso * 0.14)} Q${q(-sw * 0.34, ys + torso * 0.24)} ${q(-sw * 0.44, ys + torso * 0.33)} M${q(sw * 0.52, ys + torso * 0.14)} Q${q(sw * 0.34, ys + torso * 0.24)} ${q(sw * 0.44, ys + torso * 0.33)}`, 0.45), ""],
  towelwrap: (c = "#fff7ea", c2, skin) => {
    const [top, bottom] = [ys + armL * 0.2, yc + L * 0.2];
    const d = `M${q(-sw * 0.82, top)} Q${q(0, top + 2.2)} ${q(sw * 0.82, top)} C${q(ww * 1.1, yw)} ${q(hw * 1.12, M.yh)} ${q(hw * 1.16, bottom)} Q${q(0, bottom + 2)} ${q(-hw * 1.16, bottom)} C${q(-hw * 1.12, M.yh)} ${q(-ww * 1.1, yw)} ${q(-sw * 0.82, top)} Z`;
    const band = (y) => `<path d="M${q(-40, y)} Q${q(0, y + 1.2)} ${q(40, y)}" fill="none" stroke="${c2}" stroke-width="1.7"/>`;
    return [chest(skin, true) + flat(d, c) + clipped(d, (c2 ? band(top + 4.4) + band(top + 7.2) : "") + flat(`M${q(sw * 0.5, top)} L${q(hw * 0.7, bottom + 3)} L${q(hw * 1.4, bottom + 3)} L${q(sw, top)} Z`, shadeOf(c, 0.14))) + P(d, "none", `stroke-width="${FINE * 1.5}"`), ""];
  },
};
