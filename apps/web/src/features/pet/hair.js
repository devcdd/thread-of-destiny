// 머리 한 벌을 조립한다. 머리 모양은 hairstyles/에 key마다 함수 하나로 적고, 그리는 도구는 hairTools.js에 있다.
// 앞머리 함수는 { front, nape?, napeLines?, strands?, rims?, fly?, shine?, ornaments?, hidesEars?, bareBack? }를,
// 뒷머리 함수는 { back, backLines?, drape?, knot?, knotLines?, knotRims?, strands?, rims?, fly?, shine?, ornaments?, hidesEars?, hidesFly? }를 돌려준다.
//   front 얼굴 위의 조각, nape 몸 뒤로 내려가는 목덜미 머리, back 몸 뒤의 조각, drape 어깨 앞으로 내려오는 조각
//   knot 앞머리 위에 얹는 번. 앞머리와 한 덩어리로 합치면 정수리의 결과 가르마가 번을 가로질러서 따로 그린다. knotLines와 knotRims는 그 안의 결과 윤곽
//   strands 앞 덩어리 안에 긋는 결 선, backLines와 napeLines 뒤 덩어리 안에 긋는 결 선, rims 앞 덩어리 안에서 겹친 가닥의 윤곽, fly 덩어리 밖으로 삐친 머리카락, shine 윤기 붓자국 [x0, y0, x1, y1, 굵기], ornaments 장식 [path, 색]
//   hidesEars 귀를 가리는지, hidesFly 앞머리의 fly를 그리지 않을지, bareBack 머리뼈에 붙는 머리라서 뒷머리가 none일 때 none의 뒤통수를 그리지 않을지
import { CROWN, CX, M } from "./body.js";
import { clipped, fade, fine, flat, hairDarkOf, hairLightOf, isDeep, LINE, mix, n2, P, PEN, seenAs } from "./draw.js";
import backLength from "./hairstyles/backLength.js";
import backTied from "./hairstyles/backTied.js";
import frontBangs from "./hairstyles/frontBangs.js";
import frontMenA from "./hairstyles/frontMenA.js";
import frontMenB from "./hairstyles/frontMenB.js";
import perm from "./hairstyles/perm.js";
import { contourOf, HAIR_TOOLS, isLock, pressed, unionOf } from "./hairTools.js";

const { a, h } = M;

/** 고를 수 있는 앞머리와 뒷머리 */
export const HAIR_FRONT = { ...frontBangs, ...frontMenA, ...frontMenB, ...perm.fronts };
export const HAIR_BACK = { ...backLength, ...backTied, ...perm.backs };

/** 긴 머리는 후드 안에 모였다가 밑으로 나온다. 그 자리의 후드 폭에 맞춰 좁힌다 */
const HOOD_NARROW = 0.76;
/** 모자가 앞머리를 가리는 높이와 후드의 아래 끝. 이 아래로 내려온 머리만 그려서 정수리가 밖으로 나오지 않는다 */
const HAT_EDGE = 0.29;
const HOOD_EDGE = 1.06;
/** 모자나 후드보다 넓은 머리는 그 밑에서 나오는 자리를 좁혀야 잘린 단면이 옆으로 보이지 않는다 */
export const PRESS = { hat: { at: HAT_EDGE, until: 0.62, half: 1.14 }, beret: { at: 0.1, until: 0.42, half: 1.05 }, hood: { at: HOOD_EDGE, until: 1.5, half: 0.95 / HOOD_NARROW } };
/** 뒤통수는 자르지 않고 낮춘다. 자르면 모자 뒤로 나온 포니테일이 끊긴다 */
export const SINK = 0.1;
const pressedStyle = (style, cover) => {
  const press = (pieces, sink) => pieces?.map((d) => pressed(d, PRESS[cover], sink));
  const sink = cover === "hat" ? SINK : 1;
  return {
    ...style,
    ...Object.fromEntries(["front", "drape", "knot", "knotLines", "knotRims", "strands", "rims", "fly"].map((key) => [key, press(style[key])])),
    ...Object.fromEntries(["back", "backLines", "nape", "napeLines"].map((key) => [key, press(style[key], sink)])),
    ornaments: style.ornaments?.map(([d, fill]) => [pressed(d, PRESS[cover]), fill]),
  };
};

const styles = new Map();
/** 머리 모양의 조각은 색과 상관없어서 쓴 것마다 한 번만 만든다 */
export const styleOf = (make, cover) => {
  const made = styles.get(make) ?? { bare: make(HAIR_TOOLS) };
  styles.set(make, made);
  return cover ? (made[cover] ??= pressedStyle(made.bare, cover)) : made.bare;
};

/** 머리카락의 선은 몸의 선보다 가늘어야 가는 끝이 선에 묻히지 않는다 */
const HAIR_LINE = LINE * 0.6;
const DEEPEST = seenAs("#1d1412");
/** 이보다 어두운 머리색에는 갈색 선이 묻혀서 머리색보다 더 어두운 선을 긋는다. 바랜 뒤의 밝기로 잰다 */
const DARK_HAIR = 128;
/** edge는 덩어리의 바깥선, grain은 안쪽 결의 색이다 */
export const tonesOf = (c) => (isDeep(fade(c), DARK_HAIR) ? { edge: mix(c, DEEPEST, 0.5), grain: mix(c, DEEPEST, 0.6) } : { edge: PEN, grain: mix(c, PEN, 0.85) });

const linesOf = (lines, op, width, color) => (lines.length ? fine(lines.join(" "), op, n2(width), color) : "");

/**
 * 조각들을 겹쳐 한 덩어리로 그린다. 선을 두 배 굵기로 먼저 긋고 면으로 덮어서, 겹친 안쪽 선은 지워지고 바깥 윤곽만 남는다.
 * 가닥마다 한쪽 가장자리를 끝에서 위로 길이를 달리해 그어 결로 쓴다. 한쪽만 그려서 선끼리 엇갈리지 않는다.
 * plain은 윤곽에만 보태고 결은 긋지 않는 조각이다
 */
export const mass = (own, fill, { edge, grain }, { lines = [], rims = [], shine = "", plain = [] } = {}) => {
  const pieces = [...plain, ...own];
  if (pieces.length === 0) return "";
  const contours = own.flatMap((d, i) => (isLock(d) ? [contourOf(d, 0.22 + ((i * 7) % 6) * 0.1)] : []));
  const union = unionOf(pieces);
  return (
    P(union, fill, `stroke="${edge}" stroke-width="${n2(HAIR_LINE * 2)}"`) +
    pieces.map((d) => flat(d, fill)).join("") +
    clipped(union, shine + linesOf(contours, 0.7, HAIR_LINE * 0.8, grain) + linesOf(lines, 0.62, HAIR_LINE * 0.75, grain) + linesOf(rims, 1, HAIR_LINE, edge))
  );
};
const shineOf = (strokes, c) =>
  strokes.map(([x0, y0, x1, y1, w]) => `<path d="M${n2(x0 * a)} ${n2(y0 * h)} L${n2(x1 * a)} ${n2(y1 * h)}" fill="none" stroke="${hairLightOf(c)}" stroke-width="${n2(w * h)}"/>`).join("");
export const flyOf = (lines = [], { edge }) => linesOf(lines, 1, HAIR_LINE, edge);
/** color를 주면 적힌 색 대신 그 색으로 칠한다 */
export const ornamentsOf = (ornaments = [], color) => ornaments.map(([d, fill]) => P(d, color ?? fill, `stroke-width="${n2(HAIR_LINE * 1.3)}"`)).join("");

/** 보통 부피의 정수리. 머리뼈에 붙는 앞머리를 긴 뒷머리와 합치면 얇은 윤곽이 뒷머리 안쪽에 남아서 이것을 덧댄다 */
export const CROWN_CAP = HAIR_TOOLS.shape("M-1.1 0.4 C-1.25 0.08 -0.64 -0.175 0 -0.175 C0.64 -0.175 1.25 0.08 1.1 0.4 C1.09 0.47 1.04 0.5 0.98 0.44 C0.9 0.33 0.5 0.25 0 0.25 C-0.5 0.25 -0.9 0.33 -0.98 0.44 C-1.04 0.5 -1.09 0.47 -1.1 0.4 Z");

/** 도구가 준 조각은 정수리를 (0, 0)에 둔 것이라 그림판의 머리 자리로 옮긴다 */
export const place = (svg) => svg && `<g transform="translate(${CX} ${n2(CROWN)})">${svg}</g>`;
const below = (k) => `M-100 ${n2(k * h)} L100 ${n2(k * h)} L100 220 L-100 220 Z`;

/** 덮는 모자나 후드를 쓰면 정수리에 묶은 머리는 그 안에 들어간 셈 치고 다른 뒷머리로 그린다 */
const BACK_UNDER_HAT = { buns: "none", topbun: "none", halfup: "long" };
/** 후드는 머리 옆까지 덮어서, 옆으로 묶은 머리도 풀어서 안에 넣은 것으로 그린다 */
export const BACK_UNDER = { hat: BACK_UNDER_HAT, beret: { buns: "none", topbun: "none" }, hood: { ...BACK_UNDER_HAT, twintail: "long", pony: "long", lowbun: "none" } };
const BELOW_HAT = below(HAT_EDGE);
const BELOW_HOOD = below(HOOD_EDGE);
/** 이마를 드러낸 머리가 후드에 눌려 내려오는 길이. 그대로 두면 앞머리가 얼굴 구멍 위에 가려서 머리가 없어 보인다 */
const HOOD_DROP = { swept: 0.157, buzz: 0.139, center: 0.093, longhair: 0.093, leaf: 0.093, crop: 0.065, choppy: 0.065, part: 0.037 };
const inHood = (svg) => svg && `<g transform="scale(${HOOD_NARROW} 1)">${svg}</g>`;

/**
 * 머리 한 벌을 부위로 나눠 준다. behind는 몸 뒤, front는 얼굴과 어깨 앞, tie는 뒷머리를 따라 움직이는 머리끈이다.
 * cover는 머리에 쓴 것이다. 정수리를 덮는 모자면 "hat", 베레모면 "beret", 후드면 "hood"고, 후드를 쓰면 얼굴 구멍으로 보일 앞머리를 window로 따로 준다.
 * back과 nape, drape와 front는 저마다 한 덩어리로 합쳐서 사이에 선이 생기지 않는다
 */
export const hairOf = ({ front, back: picked, color, tieColor, cover }) => {
  const back = BACK_UNDER[cover]?.[picked] ?? picked;
  const f = styleOf(HAIR_FRONT[front], cover);
  // 베레모는 이마 위에만 얹혀서 뒷머리를 누르지 않는다
  const b = f.bareBack && back === "none" ? {} : styleOf(HAIR_BACK[back], cover === "beret" ? undefined : cover);
  const crown = f.bareBack && back !== "none" ? [CROWN_CAP, ...f.front] : f.front;
  const tones = tonesOf(color);
  // 어깨 앞으로 내려온 머리가 있으면 장식과 삐친 머리카락은 그 위에 놓여서 같이 움직여야 한다.
  const drape = b.drape ?? [];
  const isDraped = drape.length > 0;
  const ownFly = flyOf(b.fly, tones);
  const ownOrnaments = ornamentsOf(b.ornaments, tieColor);
  const hidesEars = !!(f.hidesEars || b.hidesEars);

  const behindMass = (nape = [], napeLines = []) => mass([...(b.back ?? []), ...nape], hairDarkOf(color), tones, { lines: [...(b.backLines ?? []), ...napeLines] }) + (isDraped ? "" : ownFly);
  if (cover === "hood")
    return {
      // 앞머리에 딸린 목덜미 머리는 후드 안에 들어간 셈 친다. 그리면 끝만 점처럼 삐져나온다
      behind: place(inHood(behindMass())),
      front: isDraped ? place(clipped(BELOW_HOOD, inHood(mass(drape, color, tones, { lines: b.strands, rims: b.rims, shine: shineOf(b.shine ?? [], color) }) + ownOrnaments))) : "",
      window: `<g transform="translate(0 ${n2((HOOD_DROP[front] ?? 0) * h)})">${place(mass(crown, color, tones, { lines: f.strands, rims: f.rims, shine: shineOf(f.shine ?? [], color) }))}</g>`,
      tie: "",
      hidesEars,
    };

  const frontMass =
    mass([...drape, ...crown], color, tones, { lines: [...(f.strands ?? []), ...(b.strands ?? [])], rims: [...(b.rims ?? []), ...(f.rims ?? [])], shine: shineOf([...(f.shine ?? []), ...(b.shine ?? [])], color) }) +
    mass(b.knot ?? [], color, tones, { lines: b.knotLines, rims: b.knotRims }) +
    (b.hidesFly ? "" : flyOf(f.fly, tones)) +
    (isDraped ? ownFly + ownOrnaments : "") +
    ornamentsOf(f.ornaments);
  return {
    behind: place(behindMass(f.nape, f.napeLines)),
    front: place(cover === "hat" ? clipped(BELOW_HAT, frontMass) : frontMass),
    tie: isDraped ? "" : place(ownOrnaments),
    hidesEars,
    sitsLow: !!f.bareBack && back === "none",
  };
};
