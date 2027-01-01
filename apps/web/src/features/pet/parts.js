// 연인 키우기 캐릭터를 조립한다. 부위마다 그린 조각을 겹치는 순서대로 이어 붙이기만 하고, 그림은 부위별 파일에 있다.
// 치수는 body.js, 맨몸은 skin.js, 얼굴은 face.js, 머리는 hair.js, 모자는 hats.js, 옷은 tops.js, outers.js, bottoms.js, 든 물건은 items.js다.
import { FRONT_CENTER, FRONT_HAND, GROUND, HOLD_HAND, ITEM_SCALE, M, NIBBLE_AT, NIBBLE_HAND } from "./body.js";
import { BATH_BOTTOM, BOTTOM, legs, overallBib, tucked } from "./bottoms.js";
import { C, E, fade, fine, flip, INK, LINE, mirror, mix, n2, P, part, PEN } from "./draw.js";
import { GLASSES, templeTip } from "./eyewear.js";
import { BACK_EFFECT, cheeks, EFFECT, FACE, lidsOf, nose, PALE_EYES } from "./face.js";
import { hairOf } from "./hair.js";
import { hairRearOf } from "./hairRear.js";
import { BATH_HAT, COVERING_HATS, HAT, hatRear, underBeret } from "./hats.js";
import { FOOD, FRONT, HELD } from "./items.js";
import { FIXED_OUTER, hoodBack, hoodFront, OUTER } from "./outers.js";
import { hoodRear, OUTER_REAR } from "./outersRear.js";
import { ear, fist, head, neck, neckRear, WIDE } from "./skin.js";
import { BATH_TOP, TOP as INNER } from "./tops.js";
import { TOP_REAR } from "./topsRear.js";

export { FRONT_HAND, HOLD_HAND, NIBBLE_HAND } from "./body.js";
export { BOTTOM } from "./bottoms.js";
export { fade, INK } from "./draw.js";
export { GLASSES } from "./eyewear.js";
export { EFFECT, FACE, FIRE_BASE } from "./face.js";
export { HAIR_BACK, HAIR_FRONT } from "./hair.js";
export { COVERING_HATS, HAT } from "./hats.js";

/** 머리뼈에 붙는 머리 위에서 머리에 얹는 것이 떠 보이지 않게 내리는 높이(머리 높이의 배수). 헤드폰은 귀에 걸려서 조금만 내린다 */
const LOW_SEAT = { crown: 0.11, ribbon: 0.11, catears: 0.11, bunny: 0.11, party: 0.11, sprout: 0.11, flower: 0.11, beret: 0.08, headphones: 0.07 };
const seated = (svg, drop) => (svg && drop ? `<g transform="translate(0 ${n2(drop * M.h)})">${svg}</g>` : svg);
export { FOOD, FRONT, HELD } from "./items.js";
export const TOP = { ...INNER, ...OUTER };
export const BLUSH = "#ffb3b8";

// 하의 없이 입는 상의
const TOPS_AS_DRESS = new Set(["dress", "raincoat", "towelwrap"]);
// 색 없이 저장된 하의와 안경을 그리는 색
const DENIM_BLUE = "#7f9ccb", BLACK_RIM = "#4a4b55";
/** 눈썹은 앞머리 위에 그려서 머리카락 너머로 비쳐 보인다. 그 진하기다 */
const BROW_THROUGH = 0.85;

/** 옛 그림판 크기로 그려 둔 물건을 (x, y)에 줄여 놓는다. 검은 선은 캐릭터의 갈색 선으로 바꾼다 */
const item = (svg, [x, y], from = "") => `<g transform="translate(${n2(x)} ${n2(y)}) scale(${ITEM_SCALE})${from}" stroke-width="${n2((LINE / ITEM_SCALE) * 1.1)}">${svg.replaceAll(INK, PEN)}</g>`;

// 엎어진 모습. 앞에서 보면 정수리가 이쪽을 보고 바닥에 닿아 있고, 등은 머리 뒤로 조금, 팔은 양옆으로 뻗고, 신발 밑창이 등 너머로 보인다.
// 얼굴 앞에는 흘린 눈물이 고인 웅덩이를 깐다. 모자와 손에 든 물건은 벗겨진 셈 치고 그리지 않는다.
const PUDDLE = "#bfe3f5", PUDDLE_LINE = "#7cc0e8";
const collapsed = (s) => {
  const skin = s.skin ?? "#ffe3cf";
  const bear = s.hat?.[0] === "bearhood";
  const hood = bear || s.top[0] === "hoodie";
  const crown = bear ? s.hat[1] : hood ? s.top[1] : s.hair[1];
  const cloth = FIXED_OUTER[s.top[0]] ?? (TOP[s.top[0]] ? (s.top[1] ?? "#ffffff") : skin);
  const [headY, backY] = [GROUND - 18, GROUND - 36];
  const puddle = (d) => P(d, PUDDLE, `stroke="${PUDDLE_LINE}" stroke-width="0.8"`);
  return [
    mirror(E(92, backY - 13, 4.4, 3.2, s.shoes ?? "#ffffff") + fine(`M89.4 ${backY - 13} h5.2`, 0.5)),
    E(100, backY, 18, 11, cloth) + fine(`M100 ${backY - 10} V${backY + 2}`, 0.4),
    E(100, GROUND - 3, 46, 5, PUDDLE, `stroke="${PUDDLE_LINE}" stroke-width="0.8"`),
    fine(`M66 ${GROUND - 4} q4 -1.4 8 0 M126 ${GROUND - 2.4} q4 -1.4 8 0`, 0.9, 0.8, "#ffffff"),
    mirror(P(`M86 ${headY - 6} C76 ${headY - 8} 66 ${headY - 4} 62 ${headY + 1} L64 ${headY + 6} C70 ${headY + 3} 78 ${headY + 2} 86 ${headY + 4} Z`, cloth) + E(60.5, headY + 4, 3.6, 3, skin)),
    bear ? mirror(C(84, headY - 13, 5, crown) + C(84, headY - 13, 2.2, "#ffffff", 'stroke="none" opacity="0.45"')) : "",
    E(100, headY, 21, 14.5, crown),
    hood ? "" : fine(`M97.6 ${headY - 6} q2.4 -3 4.8 0 q-1 3 -3.4 2`, 0.6, 0.7, PEN),
    puddle(`M58 ${GROUND - 5} c-1.6 -2.6 -0.8 -5 0.8 -5.4 c1.6 1.2 1.6 3.8 -0.8 5.4 Z`),
    puddle(`M142 ${GROUND - 5} c1.6 -2.6 0.8 -5 -0.8 -5.4 c-1.6 1.2 -1.6 3.8 0.8 5.4 Z`),
  ].join("");
};

const ARMS_FROM = '<g data-part="arm-l">';
/** 상의 한 벌. 멜빵의 가슴판은 몸판 위, 팔과 깃 아래에 끼운다. 겉옷을 입으면 가슴판이 겉옷에 가리고, 앞을 연 겉옷만 벌어진 사이로 보인다 */
const dressed = ([name, c, c2], skin, po, bib) => {
  if (OUTER[name] && name !== "hoodie") return OUTER[name](c, c2, skin, po, bib);
  const worn = (TOP[name] ?? BATH_TOP[name])(c, c2, skin, po);
  if (!bib) return worn;
  const from = worn.indexOf(ARMS_FROM);
  return tucked(worn.slice(0, from)) + bib + worn.slice(from);
};

/** 뒤에서 본 상의 한 벌. 팔은 앞모습의 것을 떼어 쓴다 */
const dressedRear = ([name, c, c2], skin, po, straps) => {
  const worn = (TOP[name] ?? BATH_TOP[name])(c, c2, skin, po);
  const from = worn.indexOf(ARMS_FROM);
  let [to, depth] = [from, 0];
  for (const { 0: tag, index } of worn.slice(from).matchAll(/<\/?g\b/g)) {
    depth += tag === "<g" ? 1 : -1;
    to = from + index + "</g>".length;
    if (depth === 0 && worn.indexOf("<g", to) !== to) break;
  }
  const isOuter = !!OUTER[name] && name !== "hoodie";
  const [body, collar] = (isOuter ? OUTER_REAR[name] : (TOP_REAR[name] ?? OUTER_REAR[name]))(c, c2, skin, straps);
  return (straps && !isOuter ? tucked(body) + straps : body) + worn.slice(from, to) + collar;
};

const poseOf = (s) => (s.nibble ? ["nibble", "nibble"] : s.both ? ["front", "front"] : [s.left ? "hold" : "down", s.right ? "hold" : "down"]);
const heldOf = (one, skin, isRight) => {
  const svg = item((HELD[one[0]] ?? FOOD[one[0]])(one[1]), HOLD_HAND) + fist(skin, HOLD_HAND, -1);
  return isRight ? flip(svg) : svg;
};
const bothOf = (s, skin) => (s.both ? part("front", item(FRONT[s.both[0]](s.both[1]), FRONT_CENTER, " translate(-100 -154)") + mirror(fist(skin, FRONT_HAND, -1))) : "");

/**
 * 뒤에서 본 모습. 얼굴 대신 뒷머리가 머리를 덮고, 배 앞에 든 것은 몸에 가린다.
 * left와 right는 앞모습처럼 화면에서 보이는 쪽이다
 */
const turnedAway = (s) => {
  const skin = s.skin ?? "#ffe3cf";
  const bear = s.hat?.[0] === "bearhood";
  const hood = bear || s.top[0] === "hoodie";
  const covered = COVERING_HATS.has(s.hat?.[0]);
  const hair = hairRearOf({ front: s.hair[0], back: s.back?.[0] ?? "none", color: s.hair[1], tieColor: s.back?.[1] ?? "#e8695a", cover: hood ? "hood" : covered ? "hat" : s.hat?.[0] === "beret" ? "beret" : undefined });
  const isDress = TOPS_AS_DRESS.has(s.top[0]);
  const oneEar = ear(skin) + (s.glasses && s.glasses[0] !== "none" ? templeTip(s.glasses[1] ?? BLACK_RIM) : "");
  return [
    s.effect && BACK_EFFECT[s.effect] ? part("back-effect", BACK_EFFECT[s.effect]()) : "",
    bothOf(s, skin),
    legs(skin, s.shoes ?? "#ffffff", s.barefoot, true),
    part("head", head(skin)),
    part("neck", neckRear(skin)),
    isDress ? "" : part("bottom", (BOTTOM[s.bottom[0]] ?? BATH_BOTTOM[s.bottom[0]])(s.bottom[1] ?? DENIM_BLUE, s.bottom[2], skin, true)),
    part("torso", dressedRear(s.top, skin, poseOf(s), s.bottom?.[0] === "overall" && !isDress ? overallBib(s.bottom[1] ?? DENIM_BLUE, true) : "")),
    part("hair-rear", hair.svg),
    hood ? part("hood-rear", hoodRear(bear ? s.hat[1] : s.top[1], bear)) : "",
    hair.hidesEars ? "" : part("ear-l", flip(oneEar)) + part("ear-r", oneEar),
    bear || !s.hat ? "" : part("hat", seated(hatRear(...s.hat), hair.sitsLow && !covered ? (LOW_SEAT[s.hat[0]] ?? 0) : 0)),
    s.left ? part("held-l", heldOf(s.left, skin, false)) : "",
    s.right ? part("held-r", heldOf(s.right, skin, true)) : "",
    s.effect && EFFECT[s.effect] ? part("effect", EFFECT[s.effect]()) : "",
  ].join("");
};

/** 표정에 따라 바뀌는 부위. skin은 얼굴에 바로 그리는 것이고 brow는 앞머리 위로 비치는 눈썹이다 */
const faceOf = (s) => {
  // 눈썹은 머리 색에 잉크를 섞은 색이다.
  const eyes = FACE.eyes[s.eyes ?? "dot"]({ color: mix(s.hair[1], PEN, 0.6), isLashed: !!s.lashes });
  return {
    skin: (PALE_EYES.has(s.eyes) ? "" : part("cheek", cheeks(s.flushed))) + part("eye", eyes.ball) + part("eye-line", eyes.line + nose()) + part("mouth", FACE.mouth[s.mouth ?? "smile"]()),
    brow: part("brow", `<g opacity="${BROW_THROUGH}">${eyes.brow}</g>`),
  };
};

const standing = (s) => {
  const skin = s.skin ?? "#ffe3cf";
  // 곰돌이 후드를 쓰면 상의 후드의 모자는 그 밑에 가린 셈 치고 그리지 않는다. 다른 모자는 상의 후드의 모자 위에 쓴다.
  const bear = s.hat?.[0] === "bearhood";
  const hood = bear || s.top[0] === "hoodie";
  const hoodColor = bear ? s.hat[1] : s.top[1];
  const [style, color] = s.hair;
  const covered = COVERING_HATS.has(s.hat?.[0]);
  const isBeret = s.hat?.[0] === "beret";
  const hair = hairOf({ front: style, back: s.back?.[0] ?? "none", color, tieColor: s.back?.[1] ?? "#e8695a", cover: hood ? "hood" : covered ? "hat" : isBeret ? "beret" : undefined });
  const onHead = isBeret ? underBeret : (svg) => svg;
  const face = faceOf(s);
  const isDress = TOPS_AS_DRESS.has(s.top[0]);
  return [
    s.effect && BACK_EFFECT[s.effect] ? part("back-effect", BACK_EFFECT[s.effect]()) : "",
    part("hair-back", hair.behind),
    hood ? part("hood-back", hoodBack(hoodColor, bear)) : "",
    legs(skin, s.shoes ?? "#ffffff", s.barefoot),
    isDress ? "" : part("bottom", (BOTTOM[s.bottom[0]] ?? BATH_BOTTOM[s.bottom[0]])(s.bottom[1] ?? DENIM_BLUE, s.bottom[2], skin)),
    part("neck", neck(skin)),
    part("torso", dressed(s.top, skin, poseOf(s), s.bottom?.[0] === "overall" && !isDress ? overallBib(s.bottom[1] ?? DENIM_BLUE) : "")),
    hair.hidesEars ? "" : part("ear", flip(ear(skin)) + ear(skin)),
    part("head", head(skin)),
    face.skin,
    s.glasses ? part("glasses", GLASSES[s.glasses[0]](s.glasses[1] ?? BLACK_RIM)) : "",
    part("hair-front", onHead(hair.front)),
    hood ? part("hood-front", hoodFront(hoodColor, hair.window, bear, s.top[0] === "hoodie" ? s.top[2] : undefined)) : "",
    face.brow,
    part("hair-tie", hair.tie),
    bear ? "" : part("hat", seated((HAT[s.hat?.[0] ?? "none"] ?? BATH_HAT[s.hat[0]])(s.hat?.[1], s.hat?.[2]), hair.sitsLow && !covered ? (LOW_SEAT[s.hat?.[0]] ?? 0) : 0)),
    s.left ? part("held-l", heldOf(s.left, skin, false)) : "",
    s.right ? part("held-r", heldOf(s.right, skin, true)) : "",
    bothOf(s, skin),
    s.nibble ? part("food", item((HELD[s.nibble] ?? FOOD[s.nibble])(), NIBBLE_AT)) + part("front", mirror(fist(skin, NIBBLE_HAND, -1))) : "",
    s.effect && EFFECT[s.effect] ? part("effect", EFFECT[s.effect]()) : "",
  ].join("");
};

const inked = (svg) => `<g stroke="${PEN}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${svg}</g>`;
/** 캐릭터 설정을 받아 겹친 순서대로 그린 SVG 조각을 돌려준다. 갈색 잉크 선을 스스로 두르고 색도 여기서 바래게 해서, 밖에서 선 색을 정하지 않아도 된다 */
export const character = (s) => fade(inked(s.collapsed ? collapsed(s) : s.isBack ? turnedAway(s) : standing(s)));
/** character에서 표정에 따라 바뀌는 부위만 그린 조각 */
export const faces = (s) => {
  const { skin, brow } = faceOf(s);
  return fade(inked(skin + brow));
};
/** armShape.ts가 휘어 쓸 팔. arm-l은 소매가 몸통에 붙은 자리를 재는 내린 팔이고, arm-r은 겨드랑이에 가리던 데까지 그린 온전한 팔이다 */
export const limbs = (s) => fade(inked(part("torso", dressed(s.top, s.skin ?? "#ffe3cf", ["down", WIDE], ""))));
/** 깜빡일 때 눈알 대신 긋는 감은 눈. character와 같은 선과 색으로 낸다 */
export const lids = (hasLeft, hasRight, isLashed) => fade(inked(lidsOf(hasLeft, hasRight, isLashed)));
/** 캐릭터 한 명의 SVG. 한 문서에 여러 명을 넣을 때는 filter id가 겹치지 않게 id를 다르게 준다 */
export const svgOf = (s, size = 200, id = "w") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -44 220 264" width="${size}" height="${Math.round((size * 264) / 220)}" role="img" aria-label="${s.name}"><defs><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="${s.seed ?? 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0.9" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#${id})">${character(s)}</g></svg>`;
