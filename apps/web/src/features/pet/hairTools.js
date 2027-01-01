// 머리를 그리는 도구. 머리 모양(hairstyles/)이 받아 쓴다.
// 좌표는 머리 너비의 반(x)과 머리 높이(y)를 1로 잡은 값이다. 가운데가 x = 0, 머리카락을 뺀 정수리가 y = 0, 턱 끝이 y = 1이다.
// 도구가 돌려주는 path는 가운데와 정수리를 (0, 0)에 둔 것이라, 그림판에 놓을 때 hair.js가 통째로 옮긴다.
import { CROWN, CX, M } from "./body.js";
import { n2 } from "./draw.js";

const { a, h } = M;

/** path의 좌표 쌍마다 (sx, sy)를 곱하고 (dx, dy)를 더한다. 절대 좌표 명령(M L C Q Z)만 쓴 path에 쓴다 */
export const scaled = (d, sx, sy, dx = 0, dy = 0) => {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (v) => (i++ % 2 === 0 ? n2(Number(v) * sx + dx) : n2(Number(v) * sy + dy)));
};

/** 머리 크기를 1로 잡고 적은 path를 곧바로 그림판에 놓는다. 머리 모양이 아니라 모자가 쓴다 */
export const norm = (d) => scaled(d, a, h, CX, CROWN);

/** lock으로 만든 가닥들. 가닥만 가장자리를 결로 쓰고 shape로 만든 덩어리는 쓰지 않는다 */
const LOCKS = new Set();
export const isLock = (d) => LOCKS.has(d);

/** 머리 크기를 1로 잡고 적은 path를 그대로 조각으로 만든다 */
const shape = (d) => scaled(d, a, h);

/**
 * 가닥 하나. 뿌리 (x0, y0)에서 hold까지 w 폭을 지키다가 끝 (x1, y1)로 모인다. blunt와 hold가 작을수록 끝이 가늘고 길다.
 * bend는 길이에 곱하는 값이고, 양수면 가는 방향의 왼쪽(아래로 가는 가닥이면 화면 오른쪽)으로 부푼다
 */
const lock = (x0, y0, x1, y1, w, bend = 0, blunt = 0.8, hold = 0.86) => {
  const [X0, Y0, X1, Y1] = [x0 * a, y0 * h, x1 * a, y1 * h];
  const long = Math.hypot(X1 - X0, Y1 - Y0);
  const [ux, uy] = [(X1 - X0) / long, (Y1 - Y0) / long];
  const half = (w * a) / 2;
  const k = bend * long;
  const at = (t, side) => `${n2(X0 + ux * long * t + uy * side)} ${n2(Y0 + uy * long * t - ux * side)}`;
  const d = `M${at(0, -half)} C${at(0.4, k * 0.9 - half * 1.05)} ${at(hold, k * 0.45 - half * blunt)} ${at(1, 0)} C${at(hold, k * 0.45 + half * blunt)} ${at(0.4, k * 0.9 + half * 1.05)} ${at(0, half)} Z`;
  LOCKS.add(d);
  return d;
};

/** 가닥 하나의 끝을 가는 끝 여러 개로 가른다. ends는 [끝을 옮기는 x, y, 더 휘는 정도]이고 [0, 0]이 본래 끝이다 */
const split = (x0, y0, x1, y1, w, bend, ends) => ends.map(([dx, dy, curl = 0]) => lock(x0, y0, x1 + dx, y1 + dy, w, bend + curl, 0.16, 0.66));

/** 머리카락 안쪽에 긋는 결 선 하나. 덩어리 밖에 그으면 삐친 머리카락이 된다 */
const strand = (x0, y0, x1, y1, bend = 0) => {
  const [X0, Y0, X1, Y1] = [x0 * a, y0 * h, x1 * a, y1 * h];
  return `M${n2(X0)} ${n2(Y0)} Q${n2((X0 + X1) / 2 + (Y1 - Y0) * bend)} ${n2((Y0 + Y1) / 2 - (X1 - X0) * bend)} ${n2(X1)} ${n2(Y1)}`;
};

// 앞머리 가닥마다 끝이 갈라지는 모양을 돌려 가며 쓴다. 가운데 끝이 가장 길고 곁의 끝은 짧다.
const FRAY = [
  [[0, 0], [-0.085, -0.06, -0.03]],
  [[0.01, 0], [-0.075, -0.04, -0.02], [0.085, -0.08, 0.04]],
  [[-0.01, 0], [0.085, -0.045, 0.03]],
];

/**
 * 가르마(partX)에서 부채꼴로 내려오는 앞머리. tips에 가닥마다 [끝 x, 끝 y, 폭, 휨]만 적으면 뿌리는 이마 위 머리선에 놓고 끝은 저절로 가른다.
 * 이웃한 끝이 가까우면 그 사이 골에서 위로 올라가는 결 선(lines)도 같이 준다. 멀면 이마가 보이는 틈이 된다
 */
const fringe = (tips, partX = 0.03, lean = 0.84) => {
  const rootOf = (x) => [x * lean + partX, 0.13 + Math.abs(x) * 0.05];
  const ends = tips.flatMap(([x, y, w, bend], i) => FRAY[i % 3].map(([dx, dy, curl = 0]) => [x + dx, y + dy, x, w, bend + curl])).sort((p, q) => p[0] - q[0]);
  return {
    locks: ends.map(([endX, endY, x, w, bend]) => lock(...rootOf(x), endX, endY, w * 1.3, bend, 0.16, 0.66)),
    lines: ends.slice(1).flatMap(([endX, endY, x], i) => {
      const [beforeX, beforeY, before] = ends[i];
      if (endX - beforeX > 0.16 || i % 2) return [];
      const mid = (endX + beforeX) / 2;
      const low = Math.min(endY, beforeY) - 0.06;
      const [rootX] = rootOf((x + before) / 2);
      return [strand(mid + (rootX - mid) * 0.5, low - 0.13 - (i % 3) * 0.035, mid, low, Math.sign(mid - partX) * 0.03)];
    }),
  };
};

/** 조각들의 좌우를 뒤집는다 */
const mirror = (pieces) =>
  pieces.map((d) => {
    const flipped = scaled(d, -1, 1);
    if (isLock(d)) LOCKS.add(flipped);
    return flipped;
  });

/**
 * 머리에 쓴 것에 눌린 조각. at보다 위에서는 가운데에서 half보다 넓은 만큼을 안으로 넣고, until까지 내려오면서 본래 폭으로 돌아간다.
 * sink를 주면 at 위로 솟은 높이에 이 값을 곱해서 낮춘다. 좌표는 머리 크기를 1로 잡은 값이다
 */
export const pressed = (d, { at, until, half }, sink = 1) => {
  const v = d.match(/-?\d*\.?\d+/g).map(Number);
  let i = 0;
  const out = d.replace(/-?\d*\.?\d+/g, () => {
    const [x, y] = [v[i - (i % 2)] / a, v[i - (i % 2) + 1] / h];
    if (i++ % 2) return n2((y < at ? at - (at - y) * sink : y) * h);
    const k = Math.min(1, Math.max(0, (y - at) / (until - at)));
    return n2(Math.sign(x) * (Math.min(Math.abs(x), half) + Math.max(0, Math.abs(x) - half) * k * k * (3 - 2 * k)) * a);
  });
  if (isLock(d)) LOCKS.add(out);
  return out;
};

/** 머리 모양 함수가 받는 도구 묶음 */
export const HAIR_TOOLS = { shape, lock, split, fringe, strand, mirror };

const numbersOf = (d) => d.match(/-?\d*\.?\d+/g).map(Number);
const between = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const splitCurve = ([p0, p1, p2, p3], t) => {
  const [b0, b1, b2] = [between(p0, p1, t), between(p1, p2, t), between(p2, p3, t)];
  const [c0, c1] = [between(b0, b1, t), between(b1, b2, t)];
  return [p0, b0, c0, between(c0, c1, t)];
};
const CURVE_STEPS = 24;

/**
 * 가닥의 한쪽 가장자리를 끝에서 위로 따라간 선. run은 가닥 길이에 곱하는 값이다.
 * 점선(stroke-dashoffset)으로 가리지 않고 곡선을 잘라 내서, 머리가 흔들려 가닥이 휘어도 같은 자리에서 끊긴다
 */
export const contourOf = (d, run) => {
  const v = numbersOf(d);
  const tip = [v[6], v[7]];
  const edge = [tip, [v[8], v[9]], [v[10], v[11]], [v[12], v[13]]];
  const wanted = run * Math.hypot((v[0] + v[12]) / 2 - tip[0], (v[1] + v[13]) / 2 - tip[1]);
  let [t, walked, before] = [0, 0, tip];
  while (walked < wanted && t < 1) {
    t += 1 / CURVE_STEPS;
    const next = splitCurve(edge, t)[3];
    walked += Math.hypot(next[0] - before[0], next[1] - before[1]);
    before = next;
  }
  const [from, ...rest] = splitCurve(edge, Math.min(1, t)).map(([x, y]) => `${n2(x)} ${n2(y)}`);
  return `M${from} C${rest.join(" ")}`;
};

/** 닫힌 path가 도는 방향. 제어점을 이은 다각형의 넓이 부호로 어림한다 */
const turnOf = (d) => {
  const v = numbersOf(d);
  let sum = v.at(-2) * v[1] - v[0] * v.at(-1);
  for (let i = 0; i + 3 < v.length; i += 2) sum += v[i] * v[i + 3] - v[i + 2] * v[i + 1];
  return Math.sign(sum);
};
const reversed = (d) => {
  const steps = [...d.matchAll(/([MLCQ])([^MLCQZ]*)/g)].map(([, command, text]) => ({ command, v: numbersOf(text) }));
  let out = `M${steps.at(-1).v.slice(-2).join(" ")}`;
  for (let i = steps.length - 1; i > 0; i--) {
    const { command, v } = steps[i];
    const handles = [];
    for (let k = v.length - 4; k >= 0; k -= 2) handles.push(v[k], v[k + 1]);
    out += ` ${command}${[...handles, ...steps[i - 1].v.slice(-2)].join(" ")}`;
  }
  return `${out} Z`;
};
/** 조각들을 합친 모양으로 자르는 path. 도는 방향이 엇갈린 조각이 겹치면 그 자리가 뚫려서 한 방향으로 맞춘다 */
export const unionOf = (pieces) =>
  pieces
    .flatMap((d) => d.match(/M[^M]+/g))
    .map((d) => (turnOf(d) < 0 ? reversed(d) : d))
    .join(" ");
