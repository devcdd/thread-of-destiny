// 맨몸. 머리, 귀, 목, 팔과 손, 다리와 발을 그린다. 오른쪽(x > 100)을 그리고 뒤집어 왼쪽을 만든다.
import { ARM_POSES, CX, GROUND, hy, M, q } from "./body.js";
import { clipped, fine, flat, LINE, n2, P, skinShadeOf, through } from "./draw.js";

const { h, a, chin, round, nl, nw, ys, sw, torso, yw, yh, yc, ww, hw, L, ua, ea, wr, ex, ye, wx, ywr, armL, hl, hd, hipX, th, kn, cf, an, kx, yk, ax, ya, footH } = M;

const jx = a * (0.54 + 0.1 * round);
const jy = hy(0.9);
const [tx, ty] = [-a * 0.42, h * 0.14];
const jaw = (side) =>
  `C${q(side * a, hy(0.63))} ${q(side * (jx - tx * 0.72), jy - ty * 0.72)} ${q(side * jx, jy)} C${q(side * (jx + tx * 0.62), jy + ty * 0.62)} ${q(side * a * 0.17, hy(1))} ${q(0, hy(1))}`;
const jawBack = (side) =>
  `C${q(side * a * 0.17, hy(1))} ${q(side * (jx + tx * 0.62), jy + ty * 0.62)} ${q(side * jx, jy)} C${q(side * (jx - tx * 0.72), jy - ty * 0.72)} ${q(side * a, hy(0.63))} ${q(side * a, hy(0.44))}`;
/** 머리 윤곽. 앞머리 그늘과 안경다리를 얼굴 안에서만 보이게 자를 때도 쓴다 */
export const HEAD = `M${q(0, hy(0))} C${q(a * 0.62, hy(0))} ${q(a, hy(0.17))} ${q(a, hy(0.44))} ${jaw(1)} ${jawBack(-1)} C${q(-a, hy(0.17))} ${q(-a * 0.62, hy(0))} ${q(0, hy(0))} Z`;
export const head = (skin) => P(HEAD, skin);

const EAR = `M${q(a * 0.97, hy(0.5))} C${q(a * 1.14, hy(0.46))} ${q(a * 1.17, hy(0.62))} ${q(a * 1.06, hy(0.7))} C${q(a * 1.01, hy(0.73))} ${q(a * 0.96, hy(0.7))} ${q(a * 0.95, hy(0.66))} Z`;
/** 오른쪽 귀 */
export const ear = (skin) => P(EAR, skin) + fine(`M${q(a * 1.03, hy(0.55))} Q${q(a * 1.09, hy(0.58))} ${q(a * 1.04, hy(0.65))}`, 0.6);

/** 목. 아래쪽은 옷깃이 파인 데보다 깊게 내려서 옷깃 안으로 배경이 비치지 않는다 */
const NECK = `M${q(-nw, hy(0.84))} L${q(-nw, ys - nl * 0.25)} C${q(-nw, ys)} ${q(-nw * 1.7, ys + 0.6)} ${q(-nw * 2.5, ys + 1.2)} Q${q(0, ys + torso * 0.15)} ${q(nw * 2.5, ys + 1.2)} C${q(nw * 1.7, ys + 0.6)} ${q(nw, ys)} ${q(nw, ys - nl * 0.25)} L${q(nw, hy(0.84))} Z`;
/** 턱이 목에 드리우는 그늘. 머리 그늘을 따로 얹지 않는 그림에서도 목이 밋밋하지 않게 그려 넣는다 */
const CHIN_SHADE = `M${q(-nw * 3, chin - 6)} L${q(nw * 3, chin - 6)} L${q(nw * 3, chin + nl * 0.5)} Q${q(nw * 0.3, chin + nl * 0.95)} ${q(-nw * 3, chin + nl * 0.42)} Z`;
export const neck = (skin) => flat(NECK, skin) + clipped(NECK, flat(CHIN_SHADE, skinShadeOf(skin))) + P(NECK);

/** 뒷목. 머리 뒤에 이어 그려서 턱을 덮고, 위쪽은 머리카락 밑에서 살갗으로 이어지게 선을 긋지 않는다 */
const NAPE = hy(0.74);
export const neckRear = (skin) => {
  const side = (s) => `M${q(s * nw, NAPE)} L${q(s * nw, ys - nl * 0.25)} C${q(s * nw, ys)} ${q(s * nw * 1.7, ys + 0.6)} ${q(s * nw * 2.5, ys + 1.2)}`;
  return flat(NECK.replaceAll(` ${n2(hy(0.84))}`, ` ${n2(NAPE)}`), skin) + fine(`${side(-1)} ${side(1)}`, 1, LINE);
};

/** 맨팔이 몸통에 붙는 겨드랑이 */
export const ARMPIT = [sw - ua * 1.8, ys + armL * 0.14];
/** 목에서 어깨로 내려오는 선. 가운데 점에서 둘로 나눠 그리고, 맨팔은 그 점에서 시작해 어깨가 한 선으로 이어진다 */
const SLOPE = (() => {
  const mid = (p, r) => [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
  const [a0, a1, a2, a3] = [[nw * 1.12, ys - 0.5], [sw * 0.7, ys - 0.2], [sw * 0.98, ys + 0.6], [sw - ua * 0.1, ys + ua * 1.5]];
  const [b0, b1, b2] = [mid(a0, a1), mid(a1, a2), mid(a2, a3)];
  const [c0, c1] = [mid(b0, b1), mid(b1, b2)];
  return [a0, b0, c0, mid(c0, c1), c1, b2, a3];
})();
const slope = (points, side) => points.map(([dx, y], i) => (i % 3 === 0 ? "C" : "") + q(dx * side, y)).join(" ");
/** 옷 밖으로 드러나는 어깨와 가슴. 민소매나 수건 차림의 밑에 깐다. isBack이면 쇄골이 없는 등이다 */
export const chest = (skin, isBack = false) => {
  const d =
    `M${q(-SLOPE[0][0], SLOPE[0][1])} ${slope(SLOPE.slice(1), -1)} L${q(-ARMPIT[0], ARMPIT[1])} C${q(-sw * 0.8, yw - torso * 0.12)} ${q(-ww, yw - torso * 0.06)} ${q(-ww, yw)} ` +
    `C${q(-ww, yw + torso * 0.14)} ${q(-hw, yh - torso * 0.1)} ${q(-hw, yh)} L${q(hw, yh)} C${q(hw, yh - torso * 0.1)} ${q(ww, yw + torso * 0.14)} ${q(ww, yw)} ` +
    `C${q(ww, yw - torso * 0.06)} ${q(sw * 0.8, yw - torso * 0.12)} ${q(...ARMPIT)} L${q(...SLOPE[6])} ${slope(SLOPE.slice(0, 6).reverse(), 1)}`;
  // 위쪽을 닫지 않고 그어야 목을 가로지르는 선이 생기지 않는다
  return flat(d, skin) + P(d) + (isBack ? "" : fine(`M${q(-nw * 0.9, ys + 2.2)} Q${q(-nw * 0.3, ys + 3.2)} ${q(-0.6, ys + 2.4)} M${q(nw * 0.9, ys + 2.2)} Q${q(nw * 0.3, ys + 3.2)} ${q(0.6, ys + 2.4)}`, 0.45));
};

const lerp = (p, r, t) => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
const toRight = ([x, y]) => [CX - x, y];
/** 몸통에 가리던 안쪽까지 온전히 그린 내린 팔. armShape.ts가 이 그림을 휘어 모든 자세의 팔을 만든다 */
export const WIDE = "wide";
const SHOULDER_BONE = [sw - ua * 0.8, ys + ua * 0.8];
/** 팔의 굵기. 0이 어깨, 1이 팔꿈치, 2가 손목이다 */
const RADII = [[0, ua * 1.2], [0.35, ua * 1.08], [0.7, ua * 0.94], [1, ea], [1.3, ea * 1.05], [2, wr]];
const radiusAt = (u) => {
  const next = Math.max(1, RADII.findIndex(([at]) => at >= u));
  const [[u0, r0], [u1, r1]] = [RADII[next - 1], RADII[next] ?? RADII.at(-1)];
  return r0 + ((r1 - r0) * Math.min(1, Math.max(0, (u - u0) / (u1 - u0 || 1))));
};

/** 자세의 뼈대. 어깨, 팔꿈치, 손목을 가운데에서 잰 [dx, y]로 준다 */
export const bonesOf = (pose) => { const { elbow, wrist } = ARM_POSES[pose === WIDE ? "down" : pose]; return [SHOULDER_BONE, toRight(elbow), toRight(wrist)]; };
/** 소매가 몸통에 붙는 겨드랑이. 온전한 팔은 겨드랑이에서 잘리지 않고 어깨 바로 밑까지 이어진다 */
export const pitOf = (pose, pit, loose) => (pose === WIDE ? edgeAt(bonesOf(pose), 0.02, -1, loose) : pit);
const unit = (from, to) => { const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1; return [(to[0] - from[0]) / long, (to[1] - from[1]) / long]; };
/** 팔꿈치를 굽힌 자세인지. 굽히면 위팔과 아래팔을 따로 그려서 아래팔이 위팔 앞에 온다 */
export const isBent = (pose) => { const [s, e, w] = bonesOf(pose); const [d1, d2] = [unit(s, e), unit(e, w)]; return d1[0] * d2[0] + d1[1] * d2[1] < 0.9; };

/** 팔 가운데의 u 자리에서 바깥(side 1)이나 안쪽(side -1)으로 굵기에 extra를 더한 만큼 떨어진 점 */
const edgeAt = (bones, u, side, extra = 0, isFore = u > 1) => {
  const [from, to] = isFore ? [bones[1], bones[2]] : [bones[0], bones[1]];
  const [dx, dy] = unit(from, to);
  const [x, y] = lerp(from, to, isFore ? u - 1 : u);
  const r = (radiusAt(u) + extra) * side;
  return [x + dy * r, y - dx * r];
};
const steps = (from, to) => { const count = Math.max(1, Math.ceil(Math.abs(to - from) / 0.34)); return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count); };
const line = (points) => `M${q(...points[0])} ${through(points.map(([dx, y]) => [CX + dx, y]))}`;
const joined = (points) => through(points.map(([dx, y]) => [CX + dx, y]));

/**
 * 팔을 감싼 통. 맨팔이면 살갗이고 loose를 주면 그만큼 품이 남는 소매다.
 * to는 덮는 길이로 1이 팔꿈치, 2가 손목이다. seam은 어깨 솔기 위쪽 끝, pit은 겨드랑이고 둘 다 가운데에서 잰 [dx, y]다.
 * upper는 몸통에 붙는 조각이라 솔기에서 시작해 겨드랑이에서 끝나는 열린 path고, fore는 굽힌 팔의 아래팔이다.
 * from을 주면 몸통에 붙이지 않고 그 자리부터 닫힌 통으로 그린다. 소매 밑에 깔리는 살갗에 쓴다
 */
export const tube = (pose, { to = 2, loose = 0, seam, pit: drawnPit, flare = 0, from }) => {
  const pit = drawnPit && pitOf(pose, drawnPit, loose);
  const bones = bonesOf(pose);
  const bent = isBent(pose);
  const end = bent ? Math.min(to, 1) : to;
  // 소맷부리로 갈수록 flare만큼 더 벌어진다.
  const extraAt = (u) => loose + flare * (u / Math.max(to, 0.01));
  const isFree = from !== undefined;
  const outer = isFree ? steps(from, end).map((u) => edgeAt(bones, u, 1, extraAt(u))) : [seam, ...steps(0.16, end).map((u) => edgeAt(bones, u, 1, extraAt(u)))];
  // 겨드랑이보다 위에 있는 안쪽 점을 지나면 선이 겨드랑이에서 갈고리처럼 꺾인다.
  const inner = isFree ? steps(end, from).map((u) => edgeAt(bones, u, -1, extraAt(u))) : [...steps(end, pose === WIDE ? 0.1 : 0.42).map((u) => edgeAt(bones, u, -1, extraAt(u))).filter(([, y], i) => i === 0 || y > pit[1] + 2), pit];
  const close = isFree ? " Z" : "";
  /** u 자리를 가로지르는 선의 양 끝. 소맷부리 선과 줄무늬를 그을 때 쓴다. isFore를 주면 팔꿈치 너머도 위팔이나 아래팔을 곧게 늘인 자리로 친다 */
  const ring = (u, isFore) => [edgeAt(bones, u, 1, extraAt(u), isFore), edgeAt(bones, u, -1, extraAt(u), isFore)];
  if (!bent || to < 1) return { upper: `${line(outer)} L${q(...inner[0])} ${joined(inner)}${close}`, fore: "", ring };
  // 위팔과 아래팔이 팔꿈치를 가운데 둔 같은 원을 돌아서, 겹친 자리에서 선이 엇갈리지 않고 팔꿈치가 둥글다. tip은 두 조각이 만나는 원 위의 점이다.
  const [dx, dy] = unit(bones[0], bones[1]);
  const [fx, fy] = unit(bones[1], bones[2]);
  const r = radiusAt(1) + extraAt(1);
  const onElbow = ([nx, ny]) => [bones[1][0] + nx * r, bones[1][1] + ny * r];
  const back = unit([0, 0], [dx - fx, dy - fy]);
  const [nearTip, farTip] = [[dy, -dx], [fy, -fx]].map(([nx, ny]) => onElbow(unit([0, 0], [nx + back[0], ny + back[1]])));
  const tip = onElbow(back);
  const upper = `${line([...outer, nearTip, tip])} L${q(...inner[0])} ${joined(inner)}${close}`;
  if (to <= 1.02) return { upper, fore: "", ring };
  const out = [onElbow([fy, -fx]), ...steps(1, to).slice(1).map((u) => edgeAt(bones, u, 1, extraAt(u)))];
  const inn = steps(to, 1).map((u) => edgeAt(bones, u, -1, extraAt(u), true));
  return { upper, fore: `${line([inn.at(-1), tip])} ${joined([tip, farTip, ...out])} L${q(...inn[0])} ${joined(inn)} Z`, ring };
};

/** 맨팔이 몸통에 붙는 어깨 위쪽 끝 */
export const SHOULDER_TOP = SLOPE[3];
/**
 * 오른팔 살갗. 옷이 어깨를 덮지 않으면 isBare를 준다. 그러면 upper가 어깨에서 시작해 겨드랑이에서 끝나는 열린 path가 되고 rig가 소매처럼 읽는다.
 * 소매 밑에 깔리는 팔은 몸판 위로 살갗이 비치지 않게 어깨 아래에서 시작한다
 */
/** 소매 밑에 깔리는 팔이 시작하는 자리. 가장 짧은 소매(0.6)보다는 위, 겨드랑이보다는 아래다 */
const UNDER_SLEEVE = 0.55;
export const armSkin = (pose, skin, isBare = false) => {
  const { upper, fore } = tube(pose, isBare ? { seam: SHOULDER_TOP, pit: ARMPIT } : { from: UNDER_SLEEVE });
  return { upper: P(upper, skin, `data-mat="${isBare ? "sleeve" : "tube"}"`), fore: fore && P(fore, skin) };
};

/** 손에 다는 표시. 물건을 든 팔은 주먹을 따로 그려서 armShape.ts가 이것을 보고 손을 뺀다 */
const HAND = 'data-mat="hand"';
/** 내린 오른손. 엄지가 몸 쪽에 있다. 손목은 팔에서 이어지는 살이라 가로지르는 선을 긋지 않는다 */
export const hand = (skin) =>
  P(
    `M${q(wx - wr, ywr - 0.4)} C${q(wx - wr * 1.2, ywr + hl * 0.1)} ${q(wx - hd * 0.62, ywr + hl * 0.22)} ${q(wx - hd * 0.6, ywr + hl * 0.42)} C${q(wx - hd * 0.6, ywr + hl * 0.56)} ${q(wx - hd * 0.47, ywr + hl * 0.63)} ${q(wx - hd * 0.38, ywr + hl * 0.55)} ` +
      `C${q(wx - hd * 0.38, ywr + hl * 0.78)} ${q(wx - hd * 0.3, ywr + hl * 0.96)} ${q(wx - hd * 0.1, ywr + hl)} C${q(wx + hd * 0.12, ywr + hl * 1.04)} ${q(wx + hd * 0.36, ywr + hl * 0.96)} ${q(wx + hd * 0.42, ywr + hl * 0.7)} ` +
      `C${q(wx + hd * 0.48, ywr + hl * 0.45)} ${q(wx + wr * 1.25, ywr + hl * 0.2)} ${q(wx + wr, ywr - 0.4)}`,
    skin,
    HAND,
  ) +
  `<g ${HAND}>${fine(
    `M${q(wx - hd * 0.38, ywr + hl * 0.55)} C${q(wx - hd * 0.36, ywr + hl * 0.46)} ${q(wx - hd * 0.3, ywr + hl * 0.38)} ${q(wx - hd * 0.24, ywr + hl * 0.34)} ` +
      `M${q(wx - hd * 0.02, ywr + hl * 0.74)} L${q(wx - hd * 0.03, ywr + hl * 0.98)} M${q(wx + hd * 0.19, ywr + hl * 0.72)} L${q(wx + hd * 0.21, ywr + hl * 0.95)}`,
    0.75,
  )}</g>`;

/** 물건을 쥔 주먹. 그림판의 (x, y)가 가운데다. 손가락 마디가 바깥쪽을 보게 side로 좌우를 고른다 */
export const fist = (skin, [x, y], side = -1) => {
  const r = hd * 0.56;
  const d = `M${n2(x - r)} ${n2(y - r * 0.5)} C${n2(x - r)} ${n2(y - r * 1.25)} ${n2(x + r)} ${n2(y - r * 1.25)} ${n2(x + r)} ${n2(y - r * 0.4)} L${n2(x + r)} ${n2(y + r * 0.5)} C${n2(x + r)} ${n2(y + r * 1.3)} ${n2(x - r)} ${n2(y + r * 1.3)} ${n2(x - r)} ${n2(y + r * 0.5)} Z`;
  const knuckle = (dy) => `M${n2(x + side * r * 0.95)} ${n2(y + dy)} L${n2(x + side * r * 0.1)} ${n2(y + dy)}`;
  return P(d, skin) + fine(`${knuckle(-r * 0.3)} ${knuckle(r * 0.32)}`, 0.6);
};

/** 종아리에서 발목까지의 바깥선과 안쪽 선. 위에서 아래로 적은 세제곱 곡선이고, 양말도 이 선을 따라 그린다 */
const SHIN_OUT = [[kx + cf * 1.05, yk + L * 0.23], [kx + cf * 0.9, yk + L * 0.36], [ax + an * 1.15, ya - L * 0.1], [ax + an, ya + 1.2]];
const SHIN_IN = [[kx - cf * 0.92, yk + L * 0.16], [kx - cf * 0.98, yk + L * 0.3], [ax - an * 1.15, ya - L * 0.12], [ax - an, ya + 1.2]];
/** 이미 찍은 첫 점에서 곡선을 마저 긋는다 */
const along = ([, ...rest]) => `C${rest.map((p) => q(...p)).join(" ")}`;

const LEG =
  `M${q(hipX + th, yc - L * 0.1)} C${q(hipX + th * 1.03, yc + L * 0.16)} ${q(kx + kn * 1.18, yk - L * 0.16)} ${q(kx + kn, yk)} ` +
  `C${q(kx + kn * 1.04, yk + L * 0.07)} ${q(kx + cf * 1.13, yk + L * 0.13)} ${q(...SHIN_OUT[0])} ${along(SHIN_OUT)} ` +
  `L${q(...SHIN_IN[3])} ${along(SHIN_IN.toReversed())} C${q(kx - kn * 1.02, yk + L * 0.07)} ${q(kx - kn, yk + L * 0.02)} ${q(kx - kn, yk)} ` +
  `C${q(kx - kn * 1.12, yk - L * 0.2)} ${q(hipX - th, yc + L * 0.14)} ${q(hipX - th, yc)} Z`;
/** 오른쪽 다리. 골반에서 발목까지다. isBack이면 무릎 대신 오금과 종아리의 선을 긋는다 */
export const leg = (skin, isBack = false) => P(LEG, skin) + (isBack ? fine(`M${q(kx - kn * 0.5, yk + L * 0.005)} Q${q(kx, yk - L * 0.012)} ${q(kx + kn * 0.5, yk + L * 0.003)} M${q(kx + cf * 0.1, yk + L * 0.2)} Q${q(kx + cf * 0.3, yk + L * 0.26)} ${q(kx + cf * 0.05, yk + L * 0.31)}`, 0.45) : fine(`M${q(kx - kn * 0.5, yk + L * 0.012)} Q${q(kx, yk + L * 0.03)} ${q(kx + kn * 0.45, yk + L * 0.008)}`, 0.5));

/** 내려가는 곡선에서 y 높이 아래의 조각 */
const belowY = (curve, y) => {
  const cut = (t) => {
    const [ab, bc, cd] = [0, 1, 2].map((i) => lerp(curve[i], curve[i + 1], t));
    const [abc, bcd] = [lerp(ab, bc, t), lerp(bc, cd, t)];
    return [lerp(abc, bcd, t), bcd, cd, curve[3]];
  };
  let [from, to] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const t = (from + to) / 2;
    if (cut(t)[0][1] < y) from = t;
    else to = t;
  }
  return cut(to);
};

const sockY = ya - L * 0.11;
const SOCK_CORNER = 0.7;
/** 살갗에서 thick만큼 나온 양말의 옆선. 바깥쪽은 종아리가 발목에서 갑자기 가늘어져서, 천이 아래로 갈수록 남아야 깔때기처럼 보이지 않는다 */
const sockSide = (shin, side, thick) => belowY(shin, sockY + SOCK_CORNER).map(([x, y], i) => [x + side * thick[i], y]);
const SOCK_OUT = sockSide(SHIN_OUT, 1, [0.4, 0.7, 1.2, 1.5]);
const SOCK_IN = sockSide(SHIN_IN, -1, [0.4, 0.4, 0.4, 0.4]);
const SOCK = (() => {
  const [[outX], [inX]] = [SOCK_OUT[0], SOCK_IN[0]];
  const brim = sockY + 0.3;
  return (
    `M${q(...SOCK_OUT[0])} ${along(SOCK_OUT)} L${q(...SOCK_IN[3])} ${along(SOCK_IN.toReversed())} ` +
    `Q${q(inX, sockY)} ${q(inX + SOCK_CORNER, brim)} Q${q((inX + outX) / 2, brim + 1.6)} ${q(outX - SOCK_CORNER, brim)} Q${q(outX, sockY)} ${q(...SOCK_OUT[0])} Z`
  );
})();
const SOCK_BAND = (() => {
  const y = sockY + L * 0.032;
  const [[outX], [inX]] = [belowY(SHIN_OUT, y)[0], belowY(SHIN_IN, y)[0]];
  return `M${q(inX, y)} Q${q((inX + outX) / 2, y + 1.6)} ${q(outX, y)}`;
})();
export const sock = (c = "#fdfbf8") => P(SOCK, c) + fine(SOCK_BAND, 0.45);

const shw = an * (2.15 + 0.3 * round);
const sx = ax + shw * 0.14;
const SHOE =
  `M${q(sx - shw * 0.62, ya - 0.4)} C${q(sx - shw * 0.95, ya + footH * 0.25)} ${q(sx - shw * 1.08, ya + footH * 0.62)} ${q(sx - shw * 1.02, GROUND - 1.2)} ` +
  `Q${q(sx - shw, GROUND)} ${q(sx - shw * 0.8, GROUND)} L${q(sx + shw * 0.86, GROUND)} Q${q(sx + shw * 1.06, GROUND)} ${q(sx + shw * 1.08, GROUND - 1.6)} C${q(sx + shw * 1.14, ya + footH * 0.6)} ${q(sx + shw * 0.96, ya + footH * 0.22)} ${q(sx + shw * 0.6, ya - 0.4)} ` +
  `Q${q(sx, ya + 1.4)} ${q(sx - shw * 0.62, ya - 0.4)} Z`;
const soleY = GROUND - footH * 0.2;
/** 뒤에서 본 오른쪽 운동화. 끈 대신 뒤꿈치 솔기와 손잡이가 보인다 */
export const shoeRear = (c) =>
  P(SHOE, c) +
  fine(`M${q(sx - shw * 1.03, soleY)} Q${q(sx, soleY + 1)} ${q(sx + shw * 1.1, soleY)}`) +
  fine(`M${q(sx - shw * 0.42, soleY)} C${q(sx - shw * 0.5, ya + footH * 0.5)} ${q(sx - shw * 0.3, ya + footH * 0.3)} ${q(sx - shw * 0.22, ya + 0.8)} M${q(sx + shw * 0.46, soleY)} C${q(sx + shw * 0.54, ya + footH * 0.5)} ${q(sx + shw * 0.34, ya + footH * 0.3)} ${q(sx + shw * 0.24, ya + 0.8)}`, 0.7);

/** 끈과 밑창 선까지 그린 오른쪽 운동화 */
export const shoe = (c) =>
  P(SHOE, c) +
  fine(`M${q(sx - shw * 1.03, soleY)} Q${q(sx, soleY + 1)} ${q(sx + shw * 1.1, soleY)}`) +
  fine(`M${q(sx - shw * 0.5, GROUND - footH * 0.42)} Q${q(sx + shw * 0.05, GROUND - footH * 0.62)} ${q(sx + shw * 0.62, GROUND - footH * 0.42)}`, 0.75) +
  fine(`M${q(sx - shw * 0.26, ya + footH * 0.2)} L${q(sx + shw * 0.3, ya + footH * 0.2)} M${q(sx - shw * 0.3, ya + footH * 0.36)} L${q(sx + shw * 0.36, ya + footH * 0.36)}`, 0.7);

/** 오른쪽 맨발. 발등과 발가락 금만 그린다. isBack이면 발가락이 보이지 않는다 */
export const bareFoot = (skin, isBack = false) => {
  const w = shw * 0.84;
  const d =
    `M${q(ax - an, ya - 0.6)} C${q(sx - w * 0.9, ya + footH * 0.4)} ${q(sx - w * 1.02, ya + footH * 0.7)} ${q(sx - w, GROUND - 1)} Q${q(sx - w, GROUND)} ${q(sx - w * 0.8, GROUND)} L${q(sx + w * 0.86, GROUND)} ` +
    `Q${q(sx + w * 1.08, GROUND)} ${q(sx + w * 1.06, GROUND - 1.4)} C${q(sx + w * 1.06, ya + footH * 0.66)} ${q(sx + w * 0.8, ya + footH * 0.3)} ${q(ax + an, ya - 0.6)} Z`;
  return flat(d, skin) + P(d.replace(" Z", "")) + (isBack ? "" : fine(`M${q(sx - w * 0.3, GROUND - footH * 0.3)} L${q(sx - w * 0.3, GROUND - 0.5)} M${q(sx + w * 0.16, GROUND - footH * 0.28)} L${q(sx + w * 0.16, GROUND - 0.5)} M${q(sx + w * 0.58, GROUND - footH * 0.24)} L${q(sx + w * 0.58, GROUND - 0.5)}`, 0.6));
};

