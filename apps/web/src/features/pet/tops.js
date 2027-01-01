// 머리 위로 입는 상의. 함수마다 (색, 포인트 색, 살갗, [왼팔, 오른팔]의 자세)를 받아 몸통 부위에 넣을 그림을 준다.
// 앞을 여미는 겉옷은 outers.js에 있다.
import { M, q } from "./body.js";
import { arms, FIT, neckBand, shirt, sleeve } from "./clothes.js";
import { C, clipped, dark, E, fine, FINE, flat, heart, isDeep, LINE, mix, P, shadeOf } from "./draw.js";
import { chest } from "./skin.js";

const { nw, ys, sw, torso, yw, yh, yc, hw, ww, ua, L, armL } = M;

/** 포인트 색을 고르지 않았을 때 바탕색에서 한 톤 짙게 낸 색 */
export const toneOf = (c, k = 0.28) => (isDeep(c, 110) ? mix(c, "#ffffff", k) : mix(c, "#3b3a66", k));
/** 몸판을 가로지르는 띠. 가운데가 조금 처진다 */
const stripeAt = (y, width, color) => `<path d="M${q(-40, y)} Q${q(0, y + 1.2)} ${q(40, y)}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const ringStripe = ([outer, inner], width, color) => `<path d="M${q(...outer)} L${q(...inner)}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

const tee = (c, c2, skin, po) => shirt(FIT.tee, c) + arms(po, skin, sleeve(FIT.tee, c)) + neckBand(FIT.tee, c);

export const stripes = (line) => Array.from({ length: 11 }, (_, i) => stripeAt(ys + 4.2 + i * 5.6, 2.3, line)).join("");
const stripe = (c, c2, skin, po) => {
  const line = c2 ?? toneOf(c);
  return shirt(FIT.tee, c, { over: stripes(line) }) + arms(po, skin, sleeve(FIT.tee, c, { over: (ring) => ringStripe(ring(0.2), 2.3, line) + ringStripe(ring(0.44), 2.3, line) })) + neckBand(FIT.tee, c);
};

export const KNIT = { ...FIT.loose, band: torso * 0.09 };
/** 단에 촘촘히 잡힌 골. 밑단에서 위로 짧게 긋는다 */
export const ribs = ({ hem: [hemX, hemY], band }) =>
  fine([-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78].map((t) => `M${q(hemX * t, hemY - band + 1.1 + (1 - t * t) * 0.4)} L${q(hemX * t * 0.97, hemY - 0.4 + (1 - t * t) * 0.7)}`).join(" "), 0.38);
export const bandLine = ({ hem: [hemX, hemY], band }) => fine(`M${q(-hemX + 0.4, hemY - band)} Q${q(0, hemY - band + 1.6)} ${q(hemX - 0.4, hemY - band)}`, 0.9, FINE * 1.1);
export const bandFill = ({ hem: [hemX, hemY], band }, color) => flat(`M${q(-hemX - 2, hemY - band)} Q${q(0, hemY - band + 1.6)} ${q(hemX + 2, hemY - band)} L${q(hemX + 2, hemY + 4)} L${q(-hemX - 2, hemY + 4)} Z`, color);
const cuffFill = (to, width, color) => (ring) => {
  const [a0, a1] = ring(to - width);
  const [b0, b1] = ring(to + 0.2);
  return flat(`M${q(...a0)} L${q(...a1)} L${q(...b1)} L${q(...b0)} Z`, color);
};

// 포인트 색으로 목과 소맷부리, 밑단의 골을 짠 니트
const sweater = (c, c2, skin, po) => {
  const rib = c2 ?? toneOf(c);
  return (
    shirt(KNIT, c, { over: bandFill(KNIT, rib), stitch: false, onTop: "" }) + bandLine(KNIT) + ribs(KNIT) +
    arms(po, skin, sleeve(KNIT, c, { to: 2.12, cuff: 0.17, over: cuffFill(2.12, 0.17, rib) })) +
    neckBand(KNIT, rib, torso * 0.05)
  );
};

export const WHITE = "#fdfbf8";
const SILVER = "#e4e5ea", ACCENT = "#e8695a";
/** 흰 줄의 색. 흰 천에서는 바탕보다 짙은 색으로 바꾼다 */
export const paleOn = (c) => (isDeep(c, 215) ? WHITE : toneOf(c));
const DIP_Y = ys + torso * 0.058;
const between = ([outer, inner], k) => [outer[0] + (inner[0] - outer[0]) * k, outer[1] + (inner[1] - outer[1]) * k];
/** 소매를 따라 내려가는 줄. k는 바깥선이 0, 안쪽 선이 1인 자리다 */
const sleeveLine = (ring, k, width, color, to = 2.1) => {
  const points = Array.from({ length: 8 }, (_, i) => between(ring((to * i) / 7), k));
  return `<path d="${points.map((point, i) => `${i ? "L" : "M"}${q(...point)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
};
/** 밑단에서 up만큼 위에 밑단을 따라 두르는 띠 */
export const hemStripe = ({ hem: [hemX, hemY] }, up, width, color) => `<path d="M${q(-hemX - 2, hemY - up)} Q${q(0, hemY + 1.8 - up)} ${q(hemX + 2, hemY - up)}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const buttons = (color, from, to, count = 4) => Array.from({ length: count }, (_, i) => C(100, from + ((to - from) * i) / (count - 1), 0.95, color, `stroke-width="${FINE * 0.8}"`)).join("");
const placket = (fit) => fine(`M${q(0, DIP_Y + 1)} L${q(0, fit.hem[1] + 0.8)}`, 0.7);
/** 목둘레를 따라 접힌 뾰족한 깃 */
const shirtCollar = ({ neck }, c) => {
  const one = (s) => P(`M${q(s * neck, ys - 0.8)} L${q(s * neck * 1.18, ys + torso * 0.022)} L${q(s * neck * 0.78, ys + torso * 0.14)} L${q(s * 0.4, DIP_Y)} Q${q(s * neck * 0.55, ys + torso * 0.045)} ${q(s * neck, ys - 0.8)} Z`, c, `stroke-width="${FINE * 1.3}"`);
  return one(-1) + one(1);
};
/** 목을 따라 세운 깃. 지퍼 달린 옷에 쓴다 */
const standCollar = (c) => P(`M${q(-nw * 1.3, ys - 3.4)} Q${q(0, ys + 1.6)} ${q(nw * 1.3, ys - 3.4)} L${q(nw * 1.9, ys + 1)} Q${q(0, ys + torso * 0.14)} ${q(-nw * 1.9, ys + 1)} Z`, c);
const zipper = (y1, y2) => fine(`M${q(0, y1)} L${q(0, y2)}`, 1, 2.4) + fine(`M${q(0, y1)} L${q(0, y2)}`, 1, 1.2, SILVER);

const LONG = 2.04;
const CUFF = 0.15;
/** 몸에 붙는 긴팔. 옆선을 소매 밑에 넣어야 옆선과 소매 안쪽 선이 나란히 붙어 굵어 보이지 않는다 */
export const SNUG = { ...FIT.slim, pit: FIT.tee.pit, side: FIT.tee.side };
const long = (c, c2, skin, po) => shirt(SNUG, c) + arms(po, skin, sleeve(SNUG, c, { to: LONG })) + neckBand(SNUG, c);

// 목과 겨드랑이를 깊게 파고 가장자리에 단을 두른 민소매
export const TANK = { ...FIT.slim, neck: nw * 1.42, seam: [sw * 0.7, ys + 0.2], pit: [sw - ua * 1.54, ys + torso * 0.2], side: sw * 0.95 };
const TANK_DIP = ys + torso * 0.3;
const tank = (c, c2, skin, po) => {
  const trim = fine(`M${q(-TANK.neck - 1.5, ys)} Q${q(0, TANK_DIP + 3.4)} ${q(TANK.neck + 1.5, ys)}`, 0.6);
  return chest(skin) + shirt(TANK, c, { dip: TANK_DIP, onTop: trim }) + arms(po, skin);
};

// 접은 목이 턱 밑까지 올라온다
const turtleneck = (c, c2, skin, po) => {
  const fold = `M${q(-nw * 1.2, ys - 5)} Q${q(0, ys - 3.4)} ${q(nw * 1.2, ys - 5)} C${q(nw * 1.5, ys - 2.6)} ${q(nw * 1.66, ys + 0.6)} ${q(nw * 1.72, ys + 3)} Q${q(0, ys + 7)} ${q(-nw * 1.72, ys + 3)} C${q(-nw * 1.66, ys + 0.6)} ${q(-nw * 1.5, ys - 2.6)} ${q(-nw * 1.2, ys - 5)} Z`;
  const lines = [-0.9, -0.45, 0, 0.45, 0.9].map((t) => `M${q(nw * 1.24 * t, ys - 2.4 + (1 - t * t) * 1.2)} L${q(nw * 1.56 * t, ys + 2.6 + (1 - t * t) * 1.6)}`).join(" ");
  return shirt(SNUG, c) + arms(po, skin, sleeve(SNUG, c, { to: LONG, cuff: 0.22 })) + P(fold, c) + fine(lines, 0.5);
};

/** 바탕보다 조금 짙은 단의 색 */
export const ribOf = (c) => mix(c, "#3b3a66", 0.13);
// 가슴의 하트가 포인트 색이다
const sweatshirt = (c, c2, skin, po) => {
  const rib = ribOf(c);
  return (
    shirt(KNIT, c, { over: bandFill(KNIT, rib), stitch: false }) + bandLine(KNIT) + ribs(KNIT) + fine(`M${q(-2.6, DIP_Y + 1.6)} L${q(0, DIP_Y + 5)} L${q(2.6, DIP_Y + 1.6)}`, 0.6) +
    heart(100, ys + torso * 0.34, 0.72, c2 ?? ACCENT, LINE / 0.72) + arms(po, skin, sleeve(KNIT, c, { to: 2.1, cuff: 0.16, over: cuffFill(2.1, 0.16, rib) })) + neckBand(KNIT, rib, torso * 0.045)
  );
};

// 흰 깃 셔츠. 포인트 색이 있으면 그 색 넥타이를 매고, 없으면 단추가 보인다
export const SHIRT = { ...FIT.tee, hem: [hw * 1.15, yh + torso * 0.06] };
const collared = (c, c2, skin, po) => {
  const cuff = mix(c, "#ffffff", 0.6);
  const tie = c2 && P(`M${q(-1.5, ys + torso * 0.11)} L${q(1.5, ys + torso * 0.11)} L${q(3.3, yw - 2)} L${q(0, yw + 3)} L${q(-3.3, yw - 2)} Z`, c2) + P(`M${q(-2.3, ys + torso * 0.05)} L${q(2.3, ys + torso * 0.05)} L${q(1.5, ys + torso * 0.12)} L${q(-1.5, ys + torso * 0.12)} Z`, c2);
  const pocket = P(`M${q(6, ys + torso * 0.3)} L${q(13, ys + torso * 0.3)} L${q(13, ys + torso * 0.4)} L${q(9.5, ys + torso * 0.43)} L${q(6, ys + torso * 0.4)} Z`, c, `stroke-width="${FINE}"`);
  return shirt(SHIRT, c, { onTop: placket(SHIRT) + pocket + buttons(WHITE, ys + torso * 0.2, yh - 1) + (tie ?? "") }) + arms(po, skin, sleeve(SHIRT, c, { to: 2.02, cuff: CUFF, over: cuffFill(2.02, CUFF, cuff) })) + shirtCollar(SHIRT, WHITE);
};

/** 굵은 줄은 포인트 색, 가는 줄은 바탕보다 짙은 색인 체크 */
export const plaid = (c, c2) => {
  const [bold, thinLine] = [c2 ?? paleOn(c), toneOf(c)];
  const step = torso * 0.165;
  const column = (x) => `M${q(x, ys - 2)} L${q(x * 1.12, yc + 4)}`;
  return (
    Array.from({ length: 7 }, (_, i) => stripeAt(ys + 5 + (i + 0.5) * step, 0.9, thinLine)).join("") + fine([-12, 0, 12].map(column).join(" "), 1, 0.9, thinLine) +
    Array.from({ length: 7 }, (_, i) => stripeAt(ys + 5 + i * step, 2.3, bold)).join("") + fine([-18, -6, 6, 18].map(column).join(" "), 0.85, 2.3, bold)
  );
};
// 체크 셔츠. 품이 넉넉해서 단 없이 길게 내려온다
const flannel = (c, c2, skin, po) => {
  const bold = c2 ?? paleOn(c);
  const onSleeve = (ring) => sleeveLine(ring, 0.5, 2, bold) + [0.14, 0.47, 0.8, 1.13, 1.46, 1.79].map((u) => ringStripe(ring(u), 2, bold)).join("");
  return shirt(FIT.loose, c, { over: plaid(c, c2), onTop: placket(FIT.loose) + buttons(WHITE, ys + torso * 0.2, yh + 2) }) + arms(po, skin, sleeve(FIT.loose, c, { to: LONG, cuff: CUFF, over: onSleeve })) + shirtCollar(FIT.loose, c);
};

// 흰 셔츠 위에 입은 조끼. 브이넥과 밑단이 포인트 색이고 배에 마름모를 짰다
export const VEST = { ...FIT.tee, hem: [hw * 1.13, yh + torso * 0.02], band: torso * 0.07 };
const vest = (c, c2, skin, po) => {
  const trim = c2 ?? paleOn(c);
  const neckX = nw * 1.62;
  const tip = ys + torso * 0.33;
  const diamondY = yw + torso * 0.08;
  const [half, tall] = [hw * 0.33, torso * 0.12];
  const diamonds = [-1, 0, 1].map((i) => `M${q(i * half * 2.1, diamondY - tall)} L${q(i * half * 2.1 + half, diamondY)} L${q(i * half * 2.1, diamondY + tall)} L${q(i * half * 2.1 - half, diamondY)} Z`).join(" ");
  const veeLine = `M${q(-neckX * 0.94, ys + 1.8)} L${q(0, tip)} L${q(neckX * 0.94, ys + 1.8)}`;
  return (
    shirt(VEST, c, { over: flat(diamonds, toneOf(c)) + bandFill(VEST, trim), stitch: false }) + bandLine(VEST) + flat(`M${q(-neckX, ys - 0.4)} L${q(0, tip)} L${q(neckX, ys - 0.4)} Z`, WHITE) + fine(`M${q(0, DIP_Y)} L${q(0, tip - 2)}`, 0.6) +
    fine(veeLine, 1, 3.7) + fine(veeLine, 1, 2.5, trim) + arms(po, skin, sleeve(FIT.tee, WHITE, { to: LONG, cuff: CUFF })) + shirtCollar(FIT.tee, WHITE)
  );
};

// 지퍼를 올린 트랙 재킷. 소매를 따라 포인트 색 줄 두 개가 내려간다
export const TRACK = { ...FIT.loose, hem: [hw * 1.2, yh + torso * 0.08], band: torso * 0.07 };
const jersey = (c, c2, skin, po) => {
  const [line, rib] = [c2 ?? paleOn(c), toneOf(c, 0.2)];
  const yoke = (s) => `M${q(s * sw * 1.1, ys + torso * 0.36)} L${q(s * 1.5, ys + torso * 0.27)}`;
  return (
    shirt(TRACK, c, { over: bandFill(TRACK, rib) + fine(`${yoke(-1)} ${yoke(1)}`, 1, 2.2, line), stitch: false }) + bandLine(TRACK) + ribs(TRACK) + zipper(ys + 4, TRACK.hem[1] + 0.6) +
    arms(po, skin, sleeve(TRACK, c, { to: 2.08, cuff: CUFF, over: (ring) => sleeveLine(ring, 0.24, 1.3, line) + sleeveLine(ring, 0.56, 1.3, line) + cuffFill(2.08, CUFF, rib)(ring) })) +
    standCollar(c) + fine(`M${q(-nw * 1.52, ys - 0.8)} Q${q(0, ys + torso * 0.088)} ${q(nw * 1.52, ys - 0.8)}`, 1, 1.1, line) + P(`M${q(-1.2, ys + torso * 0.13)} L${q(1.2, ys + torso * 0.13)} L${q(1, ys + torso * 0.19)} L${q(-1, ys + torso * 0.19)} Z`, SILVER, `stroke-width="${FINE}"`)
  );
};

// 흰 상의에 옷 색 깃을 어깨까지 두르고 포인트 색 스카프를 맨다
const sailor = (c, c2, skin, po) => {
  const scarf = c2 ?? ACCENT;
  const line = paleOn(c);
  const knotY = ys + torso * 0.3;
  const flap = (s) => P(`M${q(s * nw * 1.6, ys - 1)} L${q(s * sw * 0.92, ys + 0.6)} L${q(s * sw * 0.86, ys + torso * 0.17)} L${q(0, knotY)} L${q(0, knotY - torso * 0.12)} Z`, c);
  const edge = (s) => `M${q(s * sw * 0.83, ys + 1.6)} L${q(s * sw * 0.78, ys + torso * 0.152)} L${q(s * 1.6, knotY - 3)}`;
  const tail = (s) => P(`M${q(0, knotY)} L${q(s * 6.4, knotY + torso * 0.15)} L${q(s * 1.4, knotY + torso * 0.13)} Z`, scarf);
  return (
    shirt(FIT.tee, WHITE, { over: hemStripe(FIT.tee, torso * 0.06, 2, c), stitch: false }) + arms(po, skin, sleeve(FIT.tee, WHITE, { over: cuffFill(0.52, 0.13, c), cuff: 0 })) +
    flap(-1) + flap(1) + fine(`${edge(-1)} ${edge(1)}`, 1, 0.9, line) + tail(-1) + tail(1) + E(100, knotY, 2.6, 2.1, scarf)
  );
};

// 둥근 흰 깃과 허리띠를 두른 원피스. 허리띠와 밑단, 소매 끝의 줄이 포인트 색이다
const DRESS_WAIST = yw + torso * 0.03;
export const DRESS = { ...FIT.tee, side: ww * 1.18, hem: [ww * 1.14, DRESS_WAIST], loose: 1.7 };
/** 허리 밑으로 퍼지는 치마 */
export const dressSkirt = (c, trim) => {
  const [waist, hemY, hemX] = [DRESS_WAIST, yc + L * 0.3, hw * 1.62];
  const skirt = `M${q(-ww * 1.14, waist)} L${q(ww * 1.14, waist)} C${q(hw * 1.18, yh - torso * 0.08)} ${q(hw * 1.42, yc)} ${q(hemX, hemY)} Q${q(0, hemY + 4)} ${q(-hemX, hemY)} C${q(-hw * 1.42, yc)} ${q(-hw * 1.18, yh - torso * 0.08)} ${q(-ww * 1.14, waist)} Z`;
  const side = `M${q(ww * 0.6, waist)} L${q(hemX + 4, waist)} L${q(hemX + 4, hemY + 4)} L${q(hemX * 0.58, hemY + 4)} Z`;
  const gathers = [-0.72, -0.26, 0.26, 0.72].map((t) => `M${q(ww * t, waist + 3)} Q${q(ww * t * 1.3, yh)} ${q(hw * 1.5 * t, hemY - 8)}`).join(" ");
  return flat(skirt, c) + clipped(skirt, `<path d="M${q(-hemX - 2, hemY - 5.4)} Q${q(0, hemY - 1.4)} ${q(hemX + 2, hemY - 5.4)}" fill="none" stroke="${trim}" stroke-width="2.2"/>` + flat(side, "#5d587c", 0.2)) + fine(gathers, 0.55) + P(skirt);
};
export const dressBelt = (trim) => P(`M${q(-ww * 1.15, DRESS_WAIST - 2)} Q${q(0, DRESS_WAIST)} ${q(ww * 1.15, DRESS_WAIST - 2)} L${q(ww * 1.18, DRESS_WAIST + 2)} Q${q(0, DRESS_WAIST + 4)} ${q(-ww * 1.18, DRESS_WAIST + 2)} Z`, trim, `stroke-width="${FINE * 1.3}"`);
const dress = (c, c2, skin, po) => {
  const trim = c2 ?? toneOf(c);
  const lobe = (s) => P(`M${q(s * 0.3, DIP_Y)} C${q(s * 0.8, ys + torso * 0.15)} ${q(s * nw * 1.9, ys + torso * 0.16)} ${q(s * nw * 2.25, ys + 1.6)} L${q(s * nw * 1.75, ys - 0.8)} Q${q(s * nw, ys + torso * 0.045)} ${q(s * 0.3, DIP_Y)} Z`, WHITE);
  return (
    dressSkirt(c, trim) + shirt(DRESS, c, { stitch: false, onTop: dressBelt(trim) }) + arms(po, skin, sleeve(DRESS, c, { to: 0.62, flare: 0.8, cuff: 0.13, over: cuffFill(0.62, 0.13, trim) })) + lobe(-1) + lobe(1)
  );
};

// 굵은 가로줄 두 개에 흰 깃과 흰 앞단을 단 티
const RUGBY_BAND = torso * 0.13;
export const rugbyBands = (band) => stripeAt(ys + torso * 0.33, RUGBY_BAND, band) + stripeAt(ys + torso * 0.64, RUGBY_BAND, band);
const rugby = (c, c2, skin, po) => {
  const band = c2 ?? paleOn(c);
  const wide = RUGBY_BAND;
  const tip = ys + torso * 0.23;
  // 팔을 내렸을 때 소매의 줄이 몸판의 줄과 같은 높이에 온다.
  return (
    shirt(FIT.tee, c, { over: rugbyBands(band) }) + P(`M${q(-2.1, DIP_Y - 0.6)} L${q(2.1, DIP_Y - 0.6)} L${q(2.1, tip)} L${q(-2.1, tip)} Z`, WHITE, `stroke-width="${FINE * 1.2}"`) + C(100, tip - 3, 0.8, WHITE, `stroke-width="${FINE * 0.8}"`) +
    arms(po, skin, sleeve(FIT.tee, c, { to: 2.02, cuff: CUFF, over: (ring) => ringStripe(ring(0.62), wide, band) + ringStripe(ring(1.28), wide, band) + cuffFill(2.02, CUFF, WHITE)(ring) })) + shirtCollar(FIT.tee, WHITE)
  );
};

/** 가슴을 가로지르는 지그재그와 눈꽃 */
export const snowflakes = (yarn) => {
  const [zigY, flakeY] = [ys + torso * 0.21, ys + torso * 0.37];
  const zig = Array.from({ length: 13 }, (_, i) => `${i ? "L" : "M"}${q((i - 6) * 3.7, zigY + (i % 2 ? -2.2 : 2.2))}`).join(" ");
  const flake = (x) => `M${q(x, flakeY - 3.6)} L${q(x, flakeY + 3.6)} M${q(x - 3.2, flakeY - 1.9)} L${q(x + 3.2, flakeY + 1.9)} M${q(x + 3.2, flakeY - 1.9)} L${q(x - 3.2, flakeY + 1.9)}`;
  return fine(zig, 1, 2, yarn) + stripeAt(ys + torso * 0.285, 1.5, yarn) + fine([-11.5, 0, 11.5].map(flake).join(" "), 1, 1.3, yarn) + stripeAt(ys + torso * 0.45, 1.5, yarn);
};
// 눈꽃 무늬 니트. 무늬가 포인트 색이다
const nordic = (c, c2, skin, po) => {
  const yarn = c2 ?? paleOn(c);
  const rib = ribOf(c);
  const onSleeve = (ring) => {
    const points = Array.from({ length: 5 }, (_, i) => between(ring(0.44 + (i % 2) * 0.13), i / 4));
    return fine(points.map((point, i) => `${i ? "L" : "M"}${q(...point)}`).join(" "), 1, 1.8, yarn) + ringStripe(ring(0.68), 1.5, yarn) + ringStripe(ring(0.92), 1.5, yarn) + cuffFill(2.1, 0.16, rib)(ring);
  };
  return shirt(KNIT, c, { over: snowflakes(yarn) + bandFill(KNIT, rib), stitch: false }) + bandLine(KNIT) + ribs(KNIT) + arms(po, skin, sleeve(KNIT, c, { to: 2.1, cuff: 0.16, over: onSleeve })) + neckBand(KNIT, rib, torso * 0.045);
};

export const TOP = { tee, stripe, sweater, long, tank, turtleneck, sweatshirt, shirt: collared, flannel, vest, jersey, sailor, dress, rugby, nordic };

/* 만나기에서 물에 들어갈 때만 입는 수건 차림. 상점과 꾸미기에는 나오지 않는다. */
const towelStripe = (y, color) => stripeAt(y, 1.7, color);
export const BATH_TOP = {
  // 윗몸을 벗은 모습. 허리에 두른 수건은 BATH_BOTTOM이 그린다.
  bare: (c, c2, skin, po) => chest(skin) + E(100, yw + torso * 0.16, 0.5, 0.8, dark(skin, 0.72), 'stroke="none"') + arms(po, skin),
  // 가슴에 둘러 허벅지까지 내려오는 수건
  towelwrap: (c = "#fff7ea", c2, skin, po) => {
    const [top, bottom] = [ys + armL * 0.2, yc + L * 0.2];
    const d = `M${q(-sw * 0.82, top)} Q${q(0, top + 2.2)} ${q(sw * 0.82, top)} C${q(ww * 1.1, yw)} ${q(hw * 1.12, yh)} ${q(hw * 1.16, bottom)} Q${q(0, bottom + 2)} ${q(-hw * 1.16, bottom)} C${q(-hw * 1.12, yh)} ${q(-ww * 1.1, yw)} ${q(-sw * 0.82, top)} Z`;
    const fold = `M${q(sw * 0.3, top + 1.6)} C${q(sw * 0.5, yw)} ${q(hw * 0.5, yh)} ${q(hw * 0.62, bottom + 1)}`;
    return chest(skin) + flat(d, c) + clipped(d, (c2 ? towelStripe(top + 4.4, c2) + towelStripe(top + 7.2, c2) : "") + flat(`${fold} L${q(hw * 1.4, bottom + 3)} L${q(sw, top)} Z`, shadeOf(c, 0.14))) + fine(fold, 0.6) + P(d) + arms(po, skin);
  },
};
