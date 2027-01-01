// 뒤에서 본 겉옷. outers.js와 같은 몸판에서 앞섶과 단추와 주머니를 빼고, 등솔기와 뒤트임과 뒤로 넘긴 모자처럼 뒤에서만 보이는 것을 넣는다.
// 함수의 꼴은 topsRear.js와 같다. 머리에 쓴 후드의 뒤(hoodRear)도 여기서 그린다.
import { CX, hy, M, q } from "./body.js";
import { tucked } from "./bottoms.js";
import { bodice, FIT, neckBand, shirt } from "./clothes.js";
import { C, clipped, dark, fine, FINE, flat, light, LINE, mirror, P, shadeOf, star } from "./draw.js";
import { ASYM, bandFill, bandLine, below, BLAZER, box, buttonOf, CARDIGAN, COAT_HEM, cord, CROP, curls, DENIM, DOUBLE_HEM, down, DUFFLE, epaulettes, flaredBody, FLEECE_TRIM, fleeceBody, furBody, GOLD, HOOD_OUTER, HOODIE, INNER, INSIDE, LEATHER, level, patch, PEPLUM, PEPLUM_WAIST, peplumBody, puffPanel, PUFFY, rainBody, ribs, seam, sheet, SHEARLING, sideShade, STITCH, stud, toneOf, TRENCH_HEM, trenchBelt, trenchBody, TWEED, VARSITY, VEST, weave, WIND, WOOL, woolHem, woolly, WORKER } from "./outers.js";
import { foldedCollar, REAR_DIP, standingCollar } from "./topsRear.js";

const { h, a, nw, ys, sw, torso, yw, hw } = M;

/** 등 가운데의 솔기. to까지 내려오고 vent부터는 트임이라 조금 벌어진다 */
const spine = (c, to, vent) => seam(`M${q(0, down(0.1))} L${q(0, vent ?? to)}`, c, 0.8) + (vent ? seam(`M${q(0, vent)} L${q(1.6, to)} M${q(-1.2, vent)} L${q(0, vent)}`, c, 1, LINE) : "");
const yoke = (c, k = 0.24, sag = 1.6) => seam(level(down(k), sag, sw * 0.86), c, 0.8);
/** 재킷의 깃. 앞으로 이어지는 라펠은 어깨에 가린다 */
const tailored = (c) => foldedCollar(c, nw * 2.2, down(0.085), 3.4);
/** 등에 늘어진 모자 */
const hangingHood = (c) =>
  P(`M${q(-nw * 1.16, ys - 4.4)} Q${q(0, ys - 6.4)} ${q(nw * 1.16, ys - 4.4)} C${q(nw * 2.2, ys - 6)} ${q(nw * 3.1, ys - 1)} ${q(nw * 2.9, down(0.1))} C${q(nw * 2.6, down(0.24))} ${q(nw * 1.1, down(0.37))} ${q(0, down(0.38))} C${q(-nw * 1.1, down(0.37))} ${q(-nw * 2.6, down(0.24))} ${q(-nw * 2.9, down(0.1))} C${q(-nw * 3.1, ys - 1)} ${q(-nw * 2.2, ys - 6)} ${q(-nw * 1.16, ys - 4.4)} Z`, c) +
  seam(`M${q(0, ys - 3)} L${q(0, down(0.36))} M${q(-nw * 2.3, ys + 1)} Q${q(0, down(0.2))} ${q(nw * 2.3, ys + 1)}`, c, 0.6);
/** 등까지 덮은 털 깃 */
const fluffCollar = (color) => {
  const half = [[nw * 1.2, ys - 4.6], [nw * 2, ys - 3.4], [nw * 2.6, ys + 0.4], [nw * 2.5, down(0.14)], [nw * 1.5, down(0.2)], [nw * 0.5, down(0.215)]];
  return woolly([...half.map(([x, y]) => [-x, y]), ...half.toReversed()], 0.24, color) + curls([[-nw * 1.6, ys + 1], [nw * 1.6, ys + 1], [-nw * 0.6, down(0.1)], [nw * 0.7, down(0.11)]], color);
};
const puffed = (fit, bottom, puff) => (c) => [puffPanel(fit, c, bottom, REAR_DIP), standingCollar(c, puff, 5)];

export const OUTER_REAR = {
  hoodie: (c) => [shirt(HOODIE, c, { stitch: false, dip: REAR_DIP }) + bandLine(HOODIE) + ribs(HOODIE), ""],
  cardigan: (c, c2) => {
    const trim = c2 ?? toneOf(c, 0.3);
    return [sheet(bodice(CARDIGAN, REAR_DIP), CARDIGAN.hem, c, { over: bandFill(CARDIGAN, toneOf(c, 0.12)) }) + bandLine(CARDIGAN) + ribs(CARDIGAN), neckBand(CARDIGAN, trim, torso * 0.045, REAR_DIP - 1)];
  },
  // 등에 큰 별을 붙인다.
  varsity: (c, c2) => {
    const pale = c2 ?? "#fff6ec";
    const [, hemY] = VARSITY.hem;
    return [
      sheet(bodice(VARSITY, REAR_DIP), VARSITY.hem, c, { over: bandFill(VARSITY, toneOf(c, 0.26)) + fine(level(hemY - VARSITY.band * 0.5, 0.8), 1, 1.5, pale), onTop: P(star(CX, down(0.37), 8.4), pale, `stroke-width="${FINE * 1.2}"`) }) + bandLine(VARSITY),
      neckBand(VARSITY, toneOf(c, 0.26), torso * 0.055, REAR_DIP),
    ];
  },
  denim: (c, c2, skin, bib) => {
    const hemY = CROP.hem[1];
    const tee = shirt(INSIDE, c, { dip: REAR_DIP });
    const panels = `M${q(-7.4, down(0.25))} L${q(-4.6, hemY - 5)} M${q(7.4, down(0.25))} L${q(4.6, hemY - 5)}`;
    return [
      (bib ? tucked(tee) + bib : tee) + sheet(bodice(CROP, REAR_DIP), CROP.hem, DENIM, { over: flat(box(-30, hemY - 5, 30, hemY + 3), dark(DENIM, 0.86)) + fine(`M${q(-30, hemY - 5)} L${q(30, hemY - 5)}`, 0.9), onTop: fine(level(down(0.235), 1.4, sw * 0.86), 1, FINE * 1.3, STITCH) + yoke(DENIM, 0.25, 1.4) + fine(panels, 1, FINE * 1.3, STITCH) }),
      foldedCollar(light(DENIM, 0.26), nw * 2.2, down(0.1)),
    ];
  },
  leather: (c, c2, skin, bib) => {
    const fold = light(LEATHER, 0.16);
    const hemY = CROP.hem[1];
    const tee = shirt(INSIDE, c, { dip: REAR_DIP });
    return [
      (bib ? tucked(tee) + bib : tee) + sheet(bodice(CROP, REAR_DIP), CROP.hem, LEATHER, { over: flat(box(-30, hemY - 6, 30, hemY + 3), fold) + seam(`M${q(-30, hemY - 6)} L${q(30, hemY - 6)}`, LEATHER, 0.8), onTop: yoke(LEATHER) + seam(`M${q(0, down(0.25))} L${q(0, hemY - 6)}`, LEATHER, 0.8) }),
      foldedCollar(fold, nw * 2.5, down(0.1)),
    ];
  },
  padding: puffed(PUFFY, 0.83, 2.6),
  puffervest: puffed(VEST, 0.8, 2.2),
  blazer: (c) => [shirt(BLAZER, c, { stitch: false, dip: REAR_DIP, onTop: spine(c, BLAZER.hem[1] + 1, down(0.76)) }), tailored(toneOf(c, 0.06))],
  worker: (c, c2) => {
    const collar = c2 ?? "#7a4a32";
    return [shirt(WORKER, c, { dip: REAR_DIP, onTop: yoke(c) + seam(`M${q(-9, down(0.26))} L${q(-8, WORKER.hem[1] - 2)} M${q(9, down(0.26))} L${q(8, WORKER.hem[1] - 2)}`, c, 0.5) }), foldedCollar(collar, nw * 2.3, down(0.1)) + seam([-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((k) => `M${q(nw * k * 0.8, ys - 2.6)} L${q(nw * k, ys + 3 - k * k * 0.6)}`).join(" "), collar, 0.6)];
  },
  wind: (c, c2) => [
    sheet(bodice(WIND, REAR_DIP), WIND.hem, c, { over: P(`M${q(-24, ys - 4)} L${q(24, ys - 4)} L${q(24, down(0.26))} L${q(0, down(0.38))} L${q(-24, down(0.26))} Z`, c2 ?? INNER, `stroke-width="${LINE}"`) }) + bandLine(WIND),
    standingCollar(c, 0, 5),
  ],
  fleece: (c, c2) => [fleeceBody(c, c2 ?? FLEECE_TRIM, curls([[6, down(0.3)], [1, down(0.42)], [10, down(0.4)], [-4, down(0.24)]], c), REAR_DIP), standingCollar(c, 0.8, 5)],
  ziphood: (c) => [shirt(HOODIE, c, { stitch: false, dip: REAR_DIP }) + bandLine(HOODIE) + ribs(HOODIE), hangingHood(c)],
  tweed: (c, c2) => {
    const trim = c2 ?? INNER;
    return [sheet(bodice(TWEED, REAR_DIP), TWEED.hem, c, { over: weave(c) + fine(level(TWEED.hem[1] - 1.6, 0.9), 1, 3, trim), onTop: spine(c, TWEED.hem[1] - 3) }), neckBand(TWEED, trim, torso * 0.045, REAR_DIP)];
  },
  peplum: (c) => [peplumBody(c, seam(`M${q(0, down(0.1))} L${q(0, PEPLUM_WAIST)} M${q(-PEPLUM.pit[0] + 2, down(0.22))} Q${q(-6, down(0.34))} ${q(-5.4, PEPLUM_WAIST)} M${q(PEPLUM.pit[0] - 2, down(0.22))} Q${q(6, down(0.34))} ${q(5.4, PEPLUM_WAIST)}`, c, 0.7), REAR_DIP), tailored(toneOf(c, 0.08))],
  shearling: (c) => [shirt(SHEARLING, c, { stitch: false, dip: REAR_DIP, onTop: yoke(c, 0.3) + seam(`M${q(0, down(0.31))} L${q(0, SHEARLING.hem[1] - 5)}`, c, 0.7) + woolHem() }), fluffCollar(WOOL)],
  fur: (c) => [furBody(c, "", REAR_DIP), fluffCollar(light(c, 0.3))],
  // 허리 뒤에 단추로 단 반벨트와 뒤트임
  coat: (c) => [
    sheet(flaredBody(FIT.long, COAT_HEM, REAR_DIP), COAT_HEM, c, { onTop: spine(c, COAT_HEM[1] + 2.6, below(0.06)) + patch(box(-8, yw - 1, 8, yw + 3.4), toneOf(c, 0.1)) + [-5.8, 5.8].map((x) => stud(x, yw + 1.2, buttonOf(c), 1.1)).join("") }),
    tailored(toneOf(c, 0.06)),
  ],
  doublecoat: (c) => [
    sheet(flaredBody(FIT.long, DOUBLE_HEM, REAR_DIP), DOUBLE_HEM, c, { onTop: spine(c, DOUBLE_HEM[1] + 2.6, below(-0.06)) + patch(box(-9, yw - 1, 9, yw + 3.6), toneOf(c, 0.1)) + [-6.4, 6.4].map((x) => stud(x, yw + 1.3, GOLD, 1.4)).join("") }),
    foldedCollar(toneOf(c, 0.06), nw * 2.4, down(0.1), 3.6),
  ],
  // 어깨 뒤를 덮은 덮개와 뒤트임
  trench: (c) => {
    const belt = toneOf(c, 0.24);
    const flap = `M${q(-24, ys - 4)} L${q(24, ys - 4)} L${q(24, down(0.25))} C${q(10, down(0.37))} ${q(-10, down(0.37))} ${q(-24, down(0.25))} Z`;
    return [
      sheet(trenchBody(REAR_DIP), TRENCH_HEM, c, { over: P(flap, toneOf(c, 0.06), `stroke-width="${FINE * 1.3}"`), onTop: seam(`M${q(0, down(0.34))} L${q(0, below(0.04))}`, c, 0.8) + seam(`M${q(0, below(0.04))} L${q(1.8, TRENCH_HEM[1] + 3.6)}`, c, 1, LINE) }) + trenchBelt(belt) + mirror(patch(box(8.6, yw - 3, 10.2, yw + 4.4), belt)),
      epaulettes(belt) + foldedCollar(toneOf(c, 0.08), nw * 2.5, down(0.1), 3.6),
    ];
  },
  duffle: (c) => [shirt(DUFFLE, c, { dip: REAR_DIP, onTop: yoke(c, 0.26) + spine(c, DUFFLE.hem[1] + 1.6, below(-0.1)) }), hangingHood(c)],
  // 왼쪽과 오른쪽의 길이가 다른 밑단. 앞에서 긴 쪽이 뒤에서는 오른쪽에 온다.
  asym: (c) => {
    const { neck, seam: top, pit } = ASYM;
    const back = `M${q(-neck, ys - 0.6)} L${q(-top[0], top[1])} L${q(-pit[0], pit[1])} C${q(-sw, yw)} ${q(-hw * 1.28, down(0.7))} ${q(-hw * 1.36, below(0.04))} C${q(-8, below(0.12))} ${q(8, below(0.22))} ${q(hw * 1.62, below(0.46))} C${q(hw * 1.58, below(0.2))} ${q(hw * 1.26, down(0.84))} ${q(sw, yw)} L${q(...pit)} L${q(...top)} L${q(neck, ys - 0.6)} Q${q(0, REAR_DIP)} ${q(-neck, ys - 0.6)} Z`;
    return [
      shirt(ASYM, toneOf(c, 0.2), { stitch: false, dip: REAR_DIP }) + flat(back, c) + clipped(back, sideShade([hw * 1.4, below(0.3)], 0.5)) + P(back) + seam(`M${q(13, down(0.6))} C${q(4, down(0.62))} ${q(-6, down(0.58))} ${q(-14, down(0.5))} M${q(12.6, down(0.68))} C${q(8, down(0.84))} ${q(9, below(0.1))} ${q(12, below(0.3))} M${q(0, down(0.12))} L${q(0, down(0.56))}`, c, 0.75, FINE * 1.2),
      standingCollar(c, 1.6, 6.2),
    ];
  },
  raincoat: (c) => [rainBody(c, seam(`M${q(0, down(0.4))} L${q(0, below(0.28))}`, c, 0.7), REAR_DIP), hangingHood(c)],
};

/** 머리에 쓴 후드의 뒤. 곰돌이 후드(bear)에는 귀를 단다 */
export const hoodRear = (c, bear) =>
  (bear ? mirror(C(100 - a * 0.82, hy(-0.02), h * 0.14, c)) : "") +
  flat(HOOD_OUTER, c) +
  clipped(HOOD_OUTER, flat(`M${q(a * 0.5, hy(-0.3))} C${q(a * 1.1, hy(0.1))} ${q(a * 1.02, hy(0.8))} ${q(a * 0.5, hy(1.3))} L${q(a * 1.6, hy(1.3))} L${q(a * 1.6, hy(-0.3))} Z`, shadeOf(c))) +
  P(HOOD_OUTER) +
  fine(`M${q(0, hy(-0.15))} L${q(0, hy(1.16))} M${q(-a * 0.66, hy(1.1))} Q${q(-a * 0.5, hy(0.96))} ${q(-a * 0.56, hy(0.82))} M${q(a * 0.66, hy(1.1))} Q${q(a * 0.5, hy(0.96))} ${q(a * 0.56, hy(0.82))}`, 0.45);
