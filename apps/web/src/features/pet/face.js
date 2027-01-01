// 얼굴. 눈, 눈썹, 코, 입, 볼터치와 기분 표정에 붙는 효과를 그린다.
// 눈은 깜빡일 때 접히는 눈알(ball)과 접히지 않는 선(line), 앞머리 위에 그려서 비쳐 보이는 눈썹(brow)으로 나눠 준다.
import { CHEEK, CX, HEAD_CENTER, hy, M, MOUTH_Y, q } from "./body.js";
import { C, clipped, E, fine, FINE, flat, heart, INK, LINE, mirror, mix, n2, NOSTROKE, P, PEN, seenAs, thin } from "./draw.js";

const { a, h, ew, eh, ecx, ecy } = M;

/**
 * 눈의 크기와 색, 선 굵기. 눈이 얼굴에서 얼마나 도드라질지는 여기 값만 바꿔서 맞춘다. 색은 바랜 뒤에 보일 색으로 적는다.
 * size는 body.js의 눈 크기에 곱하는 배율, iris는 눈동자의 [너비, 높이]로 눈 너비와 눈 높이를 1로 잡은 반지름이다
 */
export const EYE_LOOK = {
  size: 1,
  iris: [0.29, 0.56],
  white: "#f7f3ef",
  /** 눈꺼풀이 흰자 위쪽에 드리우는 그늘 띠 */
  lidShade: ["#d5dae4", 0.7],
  /** 눈동자 색. 속눈썹이 있는 여자 눈이 조금 더 밝다 */
  irisColor: { plain: "#7a695f", lashed: "#948074" },
  /** 속눈썹 선. 검은 면이 아니라 선 색에 가까운 갈색 선 하나다 */
  lashColor: "#584540",
  lash: LINE * 1.3,
  /** 눈꼬리와 여자 속눈썹 한 가닥의 굵기 */
  corner: LINE * 0.8,
  /** 아래 눈꺼풀 선과 쌍꺼풀 선의 진하기 */
  faint: [0.28, 0.22],
  glint: "#fffdf8",
};
const seen = Object.fromEntries(["white", "lashColor", "glint"].map((key) => [key, seenAs(EYE_LOOK[key])]));
const LASH = seen.lashColor;
const irisOf = (color) => ({ fill: mix(color, seenAs("#c9b6a8"), 0.2), line: mix(color, PEN, 0.6), pupil: mix(color, seenAs("#2a1f20"), 0.55) });
const IRIS = { plain: irisOf(seenAs(EYE_LOOK.irisColor.plain)), lashed: irisOf(seenAs(EYE_LOOK.irisColor.lashed)) };
const TEAR = "#bfe3f5";
const TEAR_LINE = "#7cc0e8";

/** 눈 하나를 재는 자. side가 -1이면 화면 왼쪽 눈이다. u는 눈 너비, v는 눈 높이를 1로 잡은 좌표고 바깥쪽과 아래가 양수다 */
const ruler = (side, size = 1) => {
  const k = size * EYE_LOOK.size;
  const x = (u) => CX + side * (ecx + u * ew * k);
  const y = (v) => ecy + v * eh * k;
  return { x, y, p: (u, v) => `${n2(x(u))} ${n2(y(v))}`, w: ew * k, t: eh * k };
};
const stroke = (d, width = LINE, color = LASH, op = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n2(width)}"${op < 1 ? ` opacity="${op}"` : ""}/>`;

/**
 * 뜬 눈 하나. lid는 눈꺼풀이 올라간 정도로 [안쪽, 가운데, 바깥쪽]이고 1이 다 뜬 것이다.
 * size는 눈 크기, iris는 눈동자 크기, gaze는 눈동자가 내려간 정도, sparkle은 반짝이는 점을 더 찍을지다
 */
const openEye = (side, { lid = [1, 1, 1], size = 1, iris = 1, gaze = 0, sparkle = false, isLashed = false } = {}) => {
  const { x, y, p, w, t } = ruler(side, size);
  const [li, lm, lo] = lid;
  const top = -0.52 * lm;
  const upper = `M${p(-0.5, -0.06)} C${p(-0.36, -0.06 - 0.38 * li)} ${p(-0.16, top)} ${p(0.04, top)} C${p(0.28, top)} ${p(0.45, -0.06 - 0.3 * lo)} ${p(0.52, -0.06)}`;
  const white = `${upper} C${p(0.5, 0.24)} ${p(0.32, 0.5)} ${p(0.02, 0.5)} C${p(-0.26, 0.5)} ${p(-0.46, 0.28)} ${p(-0.5, -0.06)} Z`;
  const [cx, cy, rx, ry] = [x(0), y(-0.02 + gaze), w * EYE_LOOK.iris[0] * iris, t * EYE_LOOK.iris[1] * iris];
  const look = isLashed ? IRIS.lashed : IRIS.plain;
  const ball = E(n2(cx), n2(cy), n2(rx), n2(ry), look.fill, `stroke="${look.line}" stroke-width="${n2(FINE * 0.85)}"`);
  const dot = (dx, dy, r, op = 1) => C(n2(cx + rx * dx), n2(cy + ry * dy), n2(rx * r), seen.glint, `stroke="none"${op < 1 ? ` opacity="${op}"` : ""}`);
  // 반사광은 작은 것 하나와 아주 작은 것 하나다. 반짝이는 눈만 하나를 더 찍는다.
  const glints = dot(-0.4, -0.34, 0.27) + dot(0.42, 0.44, 0.12, 0.85) + (sparkle ? dot(0.46, -0.4, 0.16) : "");
  const isHooded = lm < 0.85;
  const [shadeColor, shadeOp] = EYE_LOOK.lidShade;
  return (
    flat(white, seen.white) +
    clipped(
      white,
      flat(`M${p(-0.6, top - 0.1)} L${p(0.6, top - 0.1)} L${p(0.6, top + 0.28)} L${p(-0.6, top + 0.28)} Z`, seenAs(shadeColor), shadeOp) +
        ball +
        // 눈동자는 윗부분만 살짝 어둡다.
        clipped(ball, flat(`M${n2(cx - rx)} ${n2(cy - ry)} h${n2(rx * 2)} v${n2(ry * 0.62)} h${n2(-rx * 2)} Z`, PEN, 0.22)) +
        E(n2(cx), n2(cy - ry * 0.1), n2(rx * 0.46), n2(ry * 0.44), look.pupil, NOSTROKE) +
        (isHooded ? glints : ""),
    ) +
    (isHooded ? "" : glints) +
    stroke(upper, EYE_LOOK.lash) +
    stroke(`M${p(0.52, -0.06)} Q${p(0.55, 0.04)} ${p(0.51, 0.13)}`, EYE_LOOK.corner) +
    (isLashed ? stroke(`M${p(0.44, -0.06 - 0.28 * lo)} Q${p(0.56, -0.08 - 0.28 * lo)} ${p(0.66, -0.16 - 0.3 * lo)}`, EYE_LOOK.corner * 0.94) : "") +
    fine(`M${p(0.26, 0.5)} Q${p(0.06, 0.56)} ${p(-0.14, 0.52)}`, EYE_LOOK.faint[0], FINE * 0.8) +
    (isHooded ? "" : fine(`M${p(-0.3, -0.76)} Q${p(0.06, -0.92)} ${p(0.44, -0.66)}`, EYE_LOOK.faint[1], FINE * 0.7))
  );
};

const flick = (side, isLashed, v = 0.14) => {
  const { p } = ruler(side);
  return isLashed ? stroke(`M${p(0.46, v)} L${p(0.68, v + 0.12)}`, EYE_LOOK.corner * 0.9) : "";
};
/** 깜빡여서 감은 눈. 아래로 볼록한 선 하나다 */
const shut = (side, isLashed) => {
  const { p } = ruler(side);
  return stroke(`M${p(-0.5, 0.1)} Q${p(0.02, 0.5)} ${p(0.52, 0.06)}`, LINE * 1.2) + flick(side, isLashed);
};
/** 웃어서 감은 눈. 위로 볼록한 선이다 */
const arc = (side, isLashed) => {
  const { p } = ruler(side);
  return stroke(`M${p(-0.5, 0.16)} Q${p(0.02, -0.66)} ${p(0.52, 0.16)}`, LINE * 1.3) + flick(side, isLashed, 0.04);
};
/** 질끈 감은 눈. 뾰족한 쪽이 코를 본다 */
const squeezed = (side) => {
  const { p } = ruler(side);
  return stroke(`M${p(0.44, -0.38)} L${p(-0.36, 0.04)} L${p(0.44, 0.46)}`, LINE * 1.25);
};
const spiral = (side) => {
  const { x, y, w } = ruler(side);
  let d = "";
  for (let i = 0; i <= 44; i++) {
    const turn = (i / 44) * Math.PI * 4.6;
    const r = (w * 0.5 * i) / 44;
    d += `${i ? "L" : "M"}${n2(x(0) + Math.cos(turn) * r)} ${n2(y(0) + Math.sin(turn) * r * 0.9)} `;
  }
  return stroke(d, LINE * 0.8);
};

/** 눈썹. shape는 [안쪽 끝, 가운데, 바깥쪽 끝]이 기본 자리에서 내려간 정도다 */
const browOf = (side, { color, isLashed }, [inner, middle, outer] = [0, 0, 0]) => {
  const { p } = ruler(side);
  // 여자 눈썹이 더 가늘고 둥글다.
  const [arch, tail, width] = isLashed ? [-1.44, -1.16, FINE * 1.05] : [-1.38, -1.24, LINE * 0.95];
  return stroke(`M${p(-0.42, -1.2 + inner)} Q${p(0.06, arch + middle)} ${p(0.54, tail + outer)}`, width, color);
};
const BROWS = { calm: [0, 0, 0], up: [-0.06, -0.1, -0.04], sad: [-0.24, -0.02, 0.2], worried: [-0.32, -0.04, 0.16], angry: [0.42, 0.3, -0.08], sulky: [0.22, 0.12, 0.02], shy: [-0.2, -0.06, 0.1], droop: [-0.1, 0.06, 0.24] };

/** 눈물 한 방울. 그림판의 (x, y)에서 아래로 맺힌다 */
const drop = (x, y, scale = 1, rotate = 0) =>
  `<g transform="translate(${n2(x)} ${n2(y)}) rotate(${rotate}) scale(${scale})">${P("M0 0 C-1.8 3.1 -2.2 5.4 -0.7 6.5 C0.9 7.5 2.4 5.7 1.8 3.6 C1.4 2.4 0.7 1.2 0 0 Z", TEAR, `stroke="${TEAR_LINE}" stroke-width="0.7"`)}</g>`;
/** 눈 밑에 고인 눈물 */
const pooled = (side, size = 1) => {
  const { p } = ruler(side, size);
  return stroke(`M${p(-0.36, 0.58)} Q${p(0.04, 0.74)} ${p(0.42, 0.56)}`, LINE * 0.9, TEAR_LINE);
};
/** 볼에 오른 열. 볼터치보다 진하다 */
const fever = (color, op) => E(n2(CHEEK[0]), n2(CHEEK[1]), n2(a * 0.23), n2(h * 0.06), color, `stroke="none" opacity="${op}"`) + E(n2(200 - CHEEK[0]), n2(CHEEK[1]), n2(a * 0.23), n2(h * 0.06), color, `stroke="none" opacity="${op}"`);
const TEMPLE = [CX + a * 0.78, hy(0.36)];

const both = (one) => one(-1) + one(1);
/**
 * 눈 모양 하나를 만든다. eye는 눈 하나를 그리는 함수로 눈알(ball)이나 선(line)을 준다.
 * brow는 눈썹 모양, extra는 눈물과 땀처럼 덧그리는 것이다
 */
const eyes = ({ eye, brow = "calm", extra = () => "" }) => (face) => {
  const [left, right] = [eye(-1, face), eye(1, face)];
  const brows = both((side) => browOf(side, face, BROWS[brow]));
  return { ball: (left.ball ?? "") + (right.ball ?? ""), line: (left.line ?? "") + (right.line ?? "") + extra(face), brow: brows };
};
const open = (options) => (side, { isLashed }) => ({ ball: openEye(side, { ...options, isLashed }) });

export const FACE = {
  eyes: {
    dot: eyes({ eye: open() }),
    smile: eyes({ eye: (side, { isLashed }) => ({ line: arc(side, isLashed) }), brow: "up" }),
    wink: eyes({ eye: (side, face) => (side < 0 ? open()(side, face) : { line: arc(side, face.isLashed) }), brow: "up" }),
    big: eyes({ eye: open({ size: 1.12, iris: 1.06, sparkle: true }), brow: "up" }),
    sleepy: eyes({ eye: open({ lid: [0.5, 0.48, 0.5] }), brow: "droop" }),
    sad: eyes({ eye: open({ lid: [1, 0.94, 0.8], gaze: 0.04 }), brow: "sad" }),
    // 아래 눈은 외형에서 고르지 않고 캐릭터의 게이지, 반응, 기분에만 쓴다(EYES_LABELS에 없다).
    // asleep은 잘 때 편안히 내려 감은 눈이다.
    asleep: eyes({ eye: (side, { isLashed }) => ({ line: shut(side, isLashed) }) }),
    // squeeze는 콕 찔렸을 때 질끈 감은 > < 눈이다.
    squeeze: eyes({ eye: (side) => ({ line: squeezed(side) }), brow: "worried" }),
    // teary는 배고픔: 글썽한 큰 눈 아래로 눈물이 고였다가 볼을 따라 한 줄 흐른다.
    teary: eyes({
      eye: (side, face) => ({ ...open({ size: 1.08, sparkle: true })(side, face), line: pooled(side, 1.08) }),
      brow: "sad",
      extra: () => both((side) => { const { x, y } = ruler(side, 1.08); return drop(x(-0.2), y(0.66), 1.05); }),
    }),
    // tired는 수면부족: 반쯤 감긴 눈 밑에 보랏빛 다크서클이 지고 잔주름이 한 줄 간다.
    tired: eyes({
      eye: (side, face) => {
        const { p } = ruler(side);
        const under = `M${p(-0.42, 0.62)} Q${p(0.06, 1.0)} ${p(0.52, 0.58)}`;
        return { ...open({ lid: [0.42, 0.4, 0.42] })(side, face), line: stroke(under, LINE * 2.4, "#7d5d86", 0.22) + stroke(under, LINE * 1.1, "#6b4a74", 0.3) + stroke(`M${p(-0.3, 0.9)} Q${p(0.1, 1.08)} ${p(0.46, 0.84)}`, FINE * 0.8, "#5a3f63", 0.45) };
      },
      brow: "droop",
    }),
    // sick은 기분 "아픔": 열이 올라 볼이 빨갛고, 눈썹이 처진 채 > < 눈을 질끈 감고, 관자놀이로 식은땀이 흐른다.
    sick: eyes({
      eye: (side) => ({ line: squeezed(side) }),
      brow: "sad",
      extra: () => fever("#ef6f66", 0.5) + both((side) => fine([-0.28, 0, 0.28].map((t) => `M${n2(CX + side * (a * 0.6 + t * a * 0.3) - 0.8)} ${n2(CHEEK[1] + 0.9)} l1.6 -1.8`).join(" "), 0.7, FINE * 0.9, "#d9534f")) + drop(...TEMPLE),
    }),
    // flutter는 기분 "설렘": 반짝이는 큰 눈에 볼이 진하게 달아오른다.
    flutter: eyes({ eye: open({ size: 1.14, iris: 1.08, sparkle: true }), brow: "up", extra: () => fever("#ff8fa3", 0.55) }),
    // anxious는 기분 "걱정": 눈썹 안쪽이 치켜 올라가고 눈동자가 작아진 채 볼로 식은땀이 흐른다.
    anxious: eyes({ eye: open({ iris: 0.7 }), brow: "worried", extra: () => drop(...TEMPLE) }),
    // gloomy는 기분 "우울": 처진 눈썹 아래로 눈을 내리깔아서 눈동자가 아래 반쪽만 보인다. 핏기가 없어 보이게 볼터치도 뺀다(PALE_EYES).
    gloomy: eyes({ eye: open({ lid: [0.5, 0.46, 0.44], gaze: 0.12 }), brow: "sad" }),
    // miss는 기분 "보고 싶음": 눈썹이 처진 채 눈물이 그렁그렁한 큰 눈이고, 한쪽 눈꼬리에만 눈물이 한 방울 맺힌다.
    miss: eyes({
      eye: (side, face) => ({ ...open({ size: 1.06, sparkle: true })(side, face), line: pooled(side, 1.06) }),
      brow: "sad",
      extra: () => { const { x, y } = ruler(1, 1.06); return drop(x(0.4), y(0.5), 0.8); },
    }),
    // sob은 기분 "뿌엥": > < 눈을 질끈 감은 채 양쪽 눈꼬리에서 눈물방울이 떨어진다.
    sob: eyes({ eye: (side) => ({ line: squeezed(side) + pooled(side) }), brow: "sad", extra: () => both((side) => { const { x, y } = ruler(side); return drop(x(0.36), y(0.6), 1.05); }) }),
    // wistful은 기분 "아련": 무난한 눈인데 오른쪽 눈꼬리에만 눈물이 살짝 맺힌다.
    wistful: eyes({ eye: (side, face) => ({ ...open()(side, face), line: side > 0 ? pooled(side) : "" }), extra: () => { const { x, y } = ruler(1); return drop(x(0.42), y(0.5), 0.62); } }),
    // swirl은 기분 "바쁨": 정신없어서 빙글빙글 도는 눈이다.
    swirl: eyes({ eye: (side) => ({ line: spiral(side) }), brow: "worried" }),
    // angry는 삐짐: 미간 쪽으로 내려온 눈썹과 위가 비스듬히 깎인 눈으로 흘겨본다.
    angry: eyes({ eye: open({ lid: [0.16, 0.7, 1], gaze: 0.02 }), brow: "angry" }),
    // 아래는 잠깐 짓는 얼굴(expression.ts)에만 쓴다.
    // shy는 수줍음: 눈을 조금 내리깔고 볼이 발그레하다.
    shy: eyes({ eye: open({ lid: [0.96, 0.84, 0.66], gaze: 0.05 }), brow: "shy", extra: () => fever("#ff8fa3", 0.4) }),
    // sulky는 뾰로통함: 반쯤 내린 눈으로 미간을 살짝 좁힌다. 화난 눈보다 순하다.
    sulky: eyes({ eye: open({ lid: [0.42, 0.66, 0.84], gaze: 0.02 }), brow: "sulky" }),
  },
  mouth: {},
};

/** 깜빡일 때 눈알 대신 긋는 감은 눈. 눈알이 있는 쪽만 그린다 */
export const lidsOf = (hasLeft, hasRight, isLashed) => (hasLeft ? shut(-1, isLashed) : "") + (hasRight ? shut(1, isLashed) : "");

const MW = a * 0.085;
const MH = h * 0.02;
const m = (u, v) => q(u * MW, MOUTH_Y + v * MH);
const lip = (d, width = LINE * 0.8) => `<path d="${d}" fill="none" stroke-width="${n2(width)}"/>`;
const INSIDE = "#c9524f";
const TONGUE = "#f59a92";
/** 벌린 입. 안쪽 아래에 혀가 보인다 */
const agape = (d, tongueAt, tongueWide = 0.7) => flat(d, INSIDE) + clipped(d, E(n2(CX), n2(MOUTH_Y + tongueAt * MH), n2(MW * tongueWide), n2(MH * 0.9), TONGUE, NOSTROKE)) + P(d, "none", `stroke-width="${n2(LINE * 0.8)}"`);

Object.assign(FACE.mouth, {
  smile: () => lip(`M${m(-1, -0.2)} Q${m(0, 1.2)} ${m(1, -0.2)}`),
  open: () => agape(`M${m(-1, -0.3)} Q${m(0, 0.1)} ${m(1, -0.3)} Q${m(0.9, 2.5)} ${m(0, 2.5)} Q${m(-0.9, 2.5)} ${m(-1, -0.3)} Z`, 2.5),
  cat: () => lip(`M${m(-1.2, -0.1)} Q${m(-0.6, 1)} ${m(0, -0.1)} Q${m(0.6, 1)} ${m(1.2, -0.1)}`),
  flat: () => lip(`M${m(-0.8, 0.3)} L${m(0.8, 0.3)}`),
  yawn: () => agape(`M${m(0, -0.5)} C${m(0.75, -0.5)} ${m(0.75, 2.6)} ${m(0, 2.6)} C${m(-0.75, 2.6)} ${m(-0.75, -0.5)} ${m(0, -0.5)} Z`, 2.7, 0.5),
  drool: () => lip(`M${m(-1.1, 0.2)} Q${m(-0.55, -0.7)} ${m(0, 0.2)} Q${m(0.55, 1.1)} ${m(1.1, 0.2)}`) + P(`M${m(0.95, 0.5)} q-0.9 1.7 0 2.5 q0.9 -0.8 0 -2.5 Z`, TEAR, `stroke="${TEAR_LINE}" stroke-width="0.5"`),
  frown: () => lip(`M${m(-1, 0.8)} Q${m(0, -0.5)} ${m(1, 0.8)}`),
  // 아래 입은 외형에서 고르지 않고 기분에만 쓴다(MOUTH_LABELS에 없다).
  // wavy는 끙끙 앓거나 떨리는 구불구불한 입으로, 기분 "아픔"과 "걱정"에 쓴다.
  wavy: () => lip(`M${m(-1.3, 0.3)} Q${m(-0.87, -0.7)} ${m(-0.43, 0.3)} Q${m(0, 1.3)} ${m(0.43, 0.3)} Q${m(0.87, -0.7)} ${m(1.3, 0.3)}`, LINE * 0.8),
  // grit은 기분 "짜증": 이를 악문 지그재그 입이다.
  grit: () => lip(`M${m(-1.3, 0.9)} L${m(-0.65, -0.2)} L${m(0, 0.9)} L${m(0.65, -0.2)} L${m(1.3, 0.9)}`, LINE * 0.8),
  // shout은 기분 "바쁨": 으아아 하고 크게 벌린 입이다.
  shout: () => agape(`M${m(-1.15, -0.5)} Q${m(0, -1.1)} ${m(1.15, -0.5)} Q${m(1.4, 3)} ${m(0, 3)} Q${m(-1.4, 3)} ${m(-1.15, -0.5)} Z`, 3),
  // pout은 기분 "보고 싶음": 작게 오므려 삐죽 내민 입이다.
  pout: () => lip(`M${m(-0.62, 0.8)} Q${m(0, -0.5)} ${m(0.62, 0.8)}`),
  // 아래 입은 잠깐 짓는 얼굴(expression.ts)에만 쓴다.
  // beam은 뿌듯함: 입을 다물고 양 끝까지 길게 올린 미소다.
  beam: () => lip(`M${m(-1.7, -0.7)} Q${m(0, 2.1)} ${m(1.7, -0.7)} M${m(-1.95, -0.5)} L${m(-1.5, -0.95)} M${m(1.95, -0.5)} L${m(1.5, -0.95)}`),
  // bashful은 수줍음: 입술을 살짝 문 작은 미소다.
  bashful: () => lip(`M${m(-0.85, -0.25)} Q${m(-0.45, 0.75)} ${m(0, 0.35)} Q${m(0.45, 0.75)} ${m(0.85, -0.25)}`),
  // peck은 뽀뽀하려고 오므려 내민 입이다.
  peck: () => P(`M${m(0, -0.35)} C${m(0.55, -0.35)} ${m(0.55, 0.35)} ${m(0.15, 0.42)} C${m(0.6, 0.5)} ${m(0.5, 1.25)} ${m(0, 1.25)} C${m(-0.45, 1.25)} ${m(-0.45, -0.35)} ${m(0, -0.35)} Z`, "#e58a80", `stroke-width="${n2(LINE * 0.7)}"`),
  // say는 말하는 입이다. rig.ts가 소리에 맞춰 벌리고 오므려서 가운데 높이에 그린다.
  say: () => agape(`M${m(-0.95, 0.1)} Q${m(-0.8, -0.65)} ${m(0, -0.65)} Q${m(0.8, -0.65)} ${m(0.95, 0.1)} Q${m(0.8, 1.9)} ${m(0, 1.9)} Q${m(-0.8, 1.9)} ${m(-0.95, 0.1)} Z`, 1.9, 0.6),
});

export const nose = () => fine(`M${q(a * 0.012, hy(0.75))} L${q(a * 0.03, hy(0.762))}`, 0.5);
const BLUSH = seenAs("#f3a59a");
// 뜨거운 물에 달아오른 볼
const FLUSH = "#ff7d88";
export const cheeks = (isFlushed) => (isFlushed ? fever(FLUSH, 0.62) : mirror(E(n2(CHEEK[0]), n2(CHEEK[1]), n2(a * 0.17), n2(h * 0.036), BLUSH, 'stroke="none" opacity="0.3"')));
/** 핏기가 없어 보이게 볼터치를 빼는 눈 */
export const PALE_EYES = new Set(["gloomy"]);

/* 기분 표정에 붙는 효과. 옛 그림판의 머리(가운데 (100, 86), 너비 120) 둘레에 그려 둔 것을 새 머리에 맞게 줄여 놓는다. */
const EFFECT_SCALE = 0.42;
const aroundHead = (svg) => `<g transform="translate(${CX} ${n2(HEAD_CENTER[1])}) scale(${EFFECT_SCALE}) translate(-100 -86)" stroke-width="${n2((LINE / EFFECT_SCALE) * 1.1)}">${svg.replaceAll(INK, PEN)}</g>`;
const oldDrop = (x, y, rotate = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${P("M0 0 C-4 7 -5 12 -1.5 14.4 C2 16.6 5.4 12.6 4 8 C3.2 5.4 1.6 2.6 0 0 Z", TEAR, `stroke="${TEAR_LINE}" stroke-width="2"`)}</g>`;

/** 불길의 밑동. rig.ts가 불길을 일렁이게 할 때 같이 쓴다 */
export const FIRE_BASE = 112;
// 몸이 좁아져서 옆으로는 더 줄인다. 위로는 머리 위까지 올라와야 화난 것이 읽힌다.
const FIRE_SCALE = [0.5, 0.68];
/** 기분 표정 뒤에 까는 효과. 캐릭터에 가려서 가장자리만 보이게 맨 밑에 그린다 */
export const BACK_EFFECT = {
  // 분노: 등 뒤로 불길이 활활 치솟는다. 바깥 빨강, 가운데 주황, 안쪽 노랑을 겹친다.
  fire: () => {
    const FLAME = "M36 150 C16 126 12 92 24 64 C28 78 34 84 40 82 C32 56 42 30 60 16 C58 32 64 42 72 40 C68 18 82 -2 100 -12 C98 8 108 18 118 10 C124 0 122 -8 120 -14 C140 0 148 24 142 42 C150 38 154 28 154 18 C174 38 180 68 172 90 C168 78 164 74 158 74 C172 98 170 128 162 150 Z";
    const layer = (scale, fill, isLined) => `<g transform="translate(100 150) scale(${scale}) translate(-100 -150)">${P(FLAME, fill, isLined ? "" : NOSTROKE)}</g>`;
    return `<g transform="translate(${CX} ${FIRE_BASE}) scale(${FIRE_SCALE.join(" ")}) translate(-100 -150)" stroke-width="${n2(LINE / Math.sqrt(FIRE_SCALE[0] * FIRE_SCALE[1]))}">${layer(1, "#ef5a3c", true) + layer(0.8, "#f6923a") + layer(0.58, "#f6cf5f")}</g>`;
  },
};

/** 기분 표정에 덧붙이는 효과. 앞머리와 모자에 가리지 않게 맨 위에 그린다. 외형에서는 고르지 않는다 */
export const EFFECT = {
  // 설렘: 머리 옆으로 하트가 둥실 떠오른다.
  hearts: () => aroundHead(heart(160, 38, 1.15) + heart(172, 18, 0.75)),
  // 걱정: 양옆으로 덜덜 떠는 선이다.
  shake: () => aroundHead(mirror(thin("M27 76 q-5 9 0 18 M20.5 80 q-3 5 0 10", INK, 2.6, 0.7))),
  // 우울: 머리 위에 비 내리는 먹구름이 떠 있다.
  cloud: () =>
    aroundHead(
      P("M138 33 C130 33 129 22 137 21 C138 11 152 9 157 16 C164 12 173 18 170 25 C176 27 174 34 167 33 Z", "#aeb4c4") +
        thin("M143 40 l-2.4 7 M153 40 l-2.4 7 M163 40 l-2.4 7", TEAR_LINE, 2.6),
    ),
  // 짜증: 관자놀이에 돋은 핏대 표시다. 빨간 모자 위에서도 보이게 흰 선을 밑에 깐다.
  vein: () => {
    const d = "M-7 -2.5 Q-2.5 -2.5 -2.5 -7 M2.5 -7 Q2.5 -2.5 7 -2.5 M7 2.5 Q2.5 2.5 2.5 7 M-2.5 7 Q-2.5 2.5 -7 2.5";
    return aroundHead(`<g transform="translate(153 44) scale(1.35)">${thin(d, "#ffffff", 6)}${thin(d, "#e0483e", 3)}</g>`);
  },
  // 보고 싶음: 생각 풍선 안에 하트가 들어 있다.
  thought: () => aroundHead(C(138, 50, 2.6, "#ffffff") + C(145, 43, 3.8, "#ffffff") + E(160, 25, 16, 14, "#ffffff") + heart(160, 26, 0.95)),
  // 바쁨: 땀방울이 양옆으로 튄다.
  sweat: () => aroundHead(mirror(oldDrop(34, 60, 135) + oldDrop(37, 86, 110, 0.8))),
  // 응원: 오른쪽 위에 힘내라고 건네는 갈색 병 드링크가 기울어져 떠 있다. 주황 뚜껑, 노란 라벨에 빨간 하트를 그린다.
  drink: () => {
    const BOTTLE = "M-5 -13 L5 -13 L5 -9 C5 -6 10 -5 10 1 L10 21 C10 24 8 26 5 26 L-5 26 C-8 26 -10 24 -10 21 L-10 1 C-10 -5 -5 -6 -5 -9 Z";
    return aroundHead(
      `<g transform="translate(159 34) rotate(14)">` +
        P(BOTTLE, "#a8551f") +
        P("M-10 5 h20 v14 h-20 Z", "#f6c03f") +
        heart(0, 12.5, 0.62) +
        thin("M-6 -2 C-7 4 -7 18 -6.5 22", "#ffffff", 2, 0.5) +
        P("M-6.5 -21 h13 a1.5 1.5 0 0 1 1.5 1.5 v6 h-16 v-6 a1.5 1.5 0 0 1 1.5 -1.5 Z", "#f29a2e") +
        thin("M-3.5 -19 v4 M0 -19 v4 M3.5 -19 v4", "#c96f17", 1.4, 0.8) +
        thin("M-21 -16 l-5 -3 M18 -24 l4 -5 M22 -6 l6 -1", INK, 2.4, 0.6) +
        `</g>`,
    );
  },
};
