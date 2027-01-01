// 머리를 그리는 도구. 머리 모양(hairstyles/)이 받아 쓴다.
// 좌표는 머리 너비의 반(x)과 머리 높이(y)를 1로 잡은 값이다. 가운데가 x = 0, 머리카락을 뺀 정수리가 y = 0, 턱 끝이 y = 1이다.
// 도구가 돌려주는 path는 가운데와 정수리를 (0, 0)에 둔 것이라, 그림판에 놓을 때 hair.js가 통째로 옮긴다.
import { CROWN, CX, M } from "./body.js";
import { at, n2 } from "./draw.js";

const { a, h } = M;
const r3 = (v) => Math.round(v * 1000) / 1000;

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
  const spot = (t, side) => `${n2(X0 + ux * long * t + uy * side)} ${n2(Y0 + uy * long * t - ux * side)}`;
  const d = `M${spot(0, -half)} C${spot(0.4, k * 0.9 - half * 1.05)} ${spot(hold, k * 0.45 - half * blunt)} ${spot(1, 0)} C${spot(hold, k * 0.45 + half * blunt)} ${spot(0.4, k * 0.9 + half * 1.05)} ${spot(0, half)} Z`;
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

const isInside = ([x, y], poly) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i], poly[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

/**
 * 가닥의 폭에 곱하는 값. t는 뿌리에서 끝까지고, hold까지 폭을 지키다가 볼록하게 모은다.
 * 곧게 줄이면 끝이 삼각형 이빨처럼 뾰족해 보인다
 */
export const taper = (t, hold) => (t < hold ? 1 : 1 - ((t - hold) / (1 - hold)) ** 1.8);

/**
 * 완만하게 휜 가닥의 뼈대(3차 곡선의 점 넷). bend는 lock의 bend와 같이 부푸는 쪽이고, curl은 끝이 그 반대쪽으로 더 도는 정도다.
 * 둘의 부호가 같으면 C자, 다르면 S자로 휜다
 */
const arc = (x0, y0, x1, y1, bend = 0, curl = 0) => {
  const [vx, vy] = [(x1 - x0) * a, (y1 - y0) * h];
  const off = (t, k) => [x0 + (vx * t + vy * k) / a, y0 + (vy * t - vx * k) / h];
  return [[x0, y0], off(0.36, bend * 1.33), off(0.74, (bend + curl) * 1.33), [x1, y1]];
};

// 면의 윤곽을 나누는 자리. 점이 많으면 canvas 2D가 느려져서 끝이 모이는 쪽에만 촘촘히 둔다
const CUTS = [0, 0.5, 0.82, 1];

/**
 * 끝이 부드럽게 휘며 가늘어지는 가닥들. list는 뒤에 놓인 것부터 [뼈대, 폭, 더 정할 것]이고 뼈대는 arc로 만들거나 점 넷을 직접 적는다.
 * frays는 곁에 붙는 가는 끝으로 [본래 끝에서 옮기는 x, y, 폭의 비율]이다. root가 1보다 작으면 뿌리도 가늘게 시작한다.
 * lines는 가장자리를 끝에서 위로 run(가닥 길이의 비율)만큼 따라간 결이고, 앞 가닥에 가리는 곳을 빼서 서로 엇갈리지 않는다.
 * rims는 끝에서 rim만큼 그은 윤곽이라 같은 색 옆머리 위에 겹쳐도 끝이 갈라져 보인다
 */
const feather = (list) => {
  const wisps = list.flatMap(([spine, w, { frays = [], hold = 0.35, run = 0.4, rim = 0, root = 1, side = -1 } = {}]) =>
    [...frays, [0, 0, 1]].map(([dx, dy, thin]) => {
      const moved = spine.map(([x, y], n) => [(x + dx * [0.3, 0.3, 0.5, 1][n]) * a, (y + dy * [0, 0, 0.4, 1][n]) * h]);
      const point = (t, s) => {
        const u = 1 - t;
        const along = (ws, axis) => ws.reduce((sum, v, n) => sum + v * moved[n][axis], 0);
        const place = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const slope = [-u * u, u * u - 2 * u * t, 2 * u * t - t * t, t * t];
        const [tx, ty] = [along(slope, 0), along(slope, 1)];
        const r = (((w * a * thin) / 2) * Math.min(1, root + t * 2) * taper(t, hold) * s) / (Math.hypot(tx, ty) || 1);
        return [along(place, 0) + ty * r, along(place, 1) - tx * r];
      };
      return { point, run, rim, side };
    }),
  );
  /** 가장자리를 곡선으로 잇는다. 나눈 자리의 기울기를 재서 제어점을 놓아야 토막이 적어도 모양이 지켜진다 */
  const edge = (point, cuts, s) =>
    cuts.slice(1).map((t1, i) => {
      const t0 = cuts[i];
      const step = (t1 - t0) * 0.02;
      const ctrl = (from, near) => [0, 1].map((n) => from[n] + ((near[n] - from[n]) * 50) / 3);
      const end = point(t1, s);
      return `C${at(ctrl(point(t0, s), point(t0 + step, s)))} ${at(ctrl(end, point(t1 - step, s)))} ${at(end)}`;
    });
  const polys = wisps.map(({ point }) => [1, -1].flatMap((s) => Array.from({ length: 9 }, (_, n) => point(s > 0 ? n / 8 : 1 - n / 8, s))));
  /** 끝에서 long만큼 위로 가면서 covers에 가리지 않는 토막만 긋는다 */
  const trace = ({ point }, s, long, covers) => {
    const seen = [[]];
    for (let n = 0; n <= 16; n++) {
      const t = 0.99 - (long * n) / 16;
      if (covers.some((poly) => isInside(point(t, s), poly))) seen.push([]);
      else seen.at(-1).push(t);
    }
    return seen.filter((ts) => ts.length > 3).map((ts) => `M${at(point(ts[0], s))} ${edge(point, [ts[0], (ts[0] + ts.at(-1)) / 2, ts.at(-1)], s).join(" ")}`);
  };
  return {
    locks: wisps.map(({ point }) => `M${at(point(0, 1))} ${edge(point, CUTS, 1).join(" ")} ${edge(point, [...CUTS].reverse(), -1).join(" ")} Z`),
    lines: wisps.flatMap((wisp, i) => trace(wisp, wisp.side, wisp.run, polys.slice(i + 1))),
    rims: wisps.flatMap((wisp, i) => (wisp.rim ? [1, -1].flatMap((s) => trace(wisp, s, wisp.rim, polys.filter((_, n) => n !== i))) : [])),
  };
};

// 앞머리 가닥마다 곁에 붙는 가는 끝. [끝이 감기는 반대쪽으로 옮기는 거리(폭에 곱하는 값), y, 폭의 비율]을 돌려 가며 쓴다
const FRAYS = [[[0.36, -0.03, 0.5]], [[0.3, -0.025, 0.55], [0.6, -0.06, 0.4]], [], [[-0.36, -0.03, 0.55]], [[0.34, -0.04, 0.5]]];

/**
 * 가마에서 이마의 둥근 면을 따라 내려오는 앞머리. rows는 [끝 x, 끝 y, 폭, 곁에 붙는 끝을 뺄지]이고 뒤에 놓인 것부터 적는다. isPlain이면 모두 뺀다.
 * 끝 사이의 거리와 폭은 두세 가닥씩 뭉치게 들쭉날쭉 적는다. 고르게 놓으면 톱니처럼 보인다.
 * turn의 왼쪽은 화면 오른쪽으로, 오른쪽은 왼쪽으로 끝이 감긴다. isOneWay면 모두 왼쪽으로 감긴다.
 * 뿌리는 (끝 x * lean + partX, top)에 놓고, bow는 turn에서 멀수록 더 부푸는 정도, curl은 끝이 감기는 정도다
 */
const bangs = (rows, { turn = 0.1, isOneWay = false, lean = 0.66, partX = 0.02, top = 0, bow = 0.06, curl = 0.1, hold = 0.4, isPlain = false } = {}) =>
  feather(
    rows.map(([x, y, w, isAlone = isPlain], i) => {
      const s = isOneWay || x > turn ? 1 : -1;
      const frays = isAlone ? [] : FRAYS[i % FRAYS.length].map(([dx, dy, thin]) => [dx * w * s, dy, thin]);
      // 가운데 가닥까지 세게 감으면 좌우가 갈라져 이마가 네모로 드러난다
      const turned = s * curl * (isOneWay ? 1 : 0.55 + 0.45 * Math.min(1, Math.abs(x - turn) / 0.5));
      return [arc(x * lean + partX, top, x, y, bow * (x - turn), turned), w, { frays, hold, run: 0.3 + ((i * 3) % 5) * 0.12, side: x > (rows[i - 1]?.[0] ?? 0) ? -1 : 1 }];
    }),
  );

/** 귀 앞으로 내려오는 짧은 구레나룻 한 쌍. left와 right는 끝의 y다 */
const sideburns = (left, right) =>
  feather([
    [arc(-0.96, 0.26, -0.95, left, -0.06, -0.05), 0.19, { frays: [[0.05, -0.06, 0.6]] }],
    [arc(0.96, 0.26, 0.96, right, 0.06, 0.05), 0.19, { frays: [[-0.05, -0.06, 0.6]], side: 1 }],
  ]).locks;

/**
 * 일자로 자른 밑단. 끝의 높이는 cut(x)로 거의 같고, 다발 사이를 가는 칼집으로 가른다. 왼쪽에서 오른쪽으로 간다.
 * widths는 [다발의 폭, 오른쪽 칼집의 깊이]다. 다발마다 가운데 쪽 모서리가 조금 더 내려오고 바깥쪽 모서리는 크게 둥글어서, 자른 종이가 아니라 겹친 머리로 보인다
 */
const hem = (widths, from, cut) => {
  const notches = [];
  let x = from;
  const q = (...v) => `Q${v.map(r3).join(" ")}`;
  const path = widths.map(([w, slit], i) => {
    const [x0, x1] = [x, x + w];
    const isLeft = x0 + x1 < 0;
    const [near, far] = isLeft ? [Math.min(0.12, w * 0.45), 0.02] : [0.02, Math.min(0.12, w * 0.45)];
    const [liftNear, liftFar] = isLeft ? [0.014, 0] : [0, 0.014];
    if (i < widths.length - 1) notches.push([x1, cut(x1) - slit]);
    x = x1;
    return [
      q(x0 + 0.006, cut(x0) - liftNear, x0 + near, cut(x0 + near) - liftNear * 0.4),
      q((x0 + x1) / 2, cut((x0 + x1) / 2) + 0.004, x1 - far, cut(x1 - far) - liftFar * 0.4),
      q(x1 - 0.006, cut(x1) - liftFar, x1, cut(x1) - slit),
    ].join(" ");
  });
  return { path: path.join(" "), notches };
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
export const HAIR_TOOLS = { shape, lock, split, arc, feather, bangs, sideburns, hem, strand, mirror };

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
