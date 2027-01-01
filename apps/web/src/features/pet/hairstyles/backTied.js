// 묶거나 올린 뒷머리. 도구와 좌표는 ../hairTools.js를 본다.

/** y의 1이 x의 1보다 긴 비율. 휨과 폭은 이 비율로 편 자리에서 재야 찌그러지지 않는다 */
const K = 1 / 0.45;
const CORAL = "#dc7468";

const range = (count, from = 0, to = 1) => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
const pair = ([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`;

/** 점을 부드럽게 잇는 C 명령. 첫 점으로 가는 M은 붙이지 않는다 */
const through = pts =>
  pts
    .slice(1)
    .map((p, i) => {
      const [o, a, b] = [pts[Math.max(0, i - 1)], pts[i], pts[Math.min(pts.length - 1, i + 2)]];
      return `C${pair([a[0] + (p[0] - o[0]) / 6, a[1] + (p[1] - o[1]) / 6])} ${pair([p[0] - (b[0] - a[0]) / 6, p[1] - (b[1] - a[1]) / 6])} ${pair(p)}`;
    })
    .join(" ");
const open = pts => `M${pair(pts[0])} ${through(pts)}`;

/** [x, y, 폭]을 잇는 등뼈. at(t, side)는 등뼈의 t에서 옆으로 반폭의 side배만큼 비킨 자리다. 아래로 내려가는 등뼈면 +가 화면 오른쪽이다 */
const spineOf = pts => {
  const p = pts.map(([x, y, w]) => [x, y * K, w]);
  const last = p.length - 1;
  const q = i => p[Math.max(0, Math.min(last, i))];
  return (t, side = 0) => {
    const u = Math.max(0, Math.min(1, t)) * last;
    const i = Math.min(last - 1, Math.floor(u));
    const f = u - i;
    const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
    const terms = k => [2 * b[k], c[k] - a[k], 2 * a[k] - 5 * b[k] + 4 * c[k] - d[k], 3 * b[k] - a[k] - 3 * c[k] + d[k]];
    const [x, y] = [0, 1].map(k => terms(k).reduce((sum, v, n) => sum + v * f ** n, 0) / 2);
    const [dx, dy] = [0, 1].map(k => terms(k).reduce((sum, v, n) => sum + (n ? n * v * f ** (n - 1) : 0), 0) / 2);
    const len = Math.hypot(dx, dy) || 1;
    const off = (side * (b[2] + (c[2] - b[2]) * f * f * (3 - 2 * f))) / 2;
    return [x + (dy / len) * off, (y - (dx / len) * off) / K];
  };
};

/**
 * 등뼈를 따라 흐르다 끝이 여러 갈래로 갈라지는 꼬리. tips는 [옆자리 -1~1, 끝나는 t, 반폭에 곱하는 굵기, 끝이 옆으로 휘는 정도].
 * m이 -1이면 좌우를 뒤집는다. flow는 묶은 자리에서 퍼져 나오는 결로 [옆자리, 시작 t, 끝 t]다.
 * folds는 다발과 다발이 겹친 선으로 [옆자리, 시작 t, 끝 t, 끝에서 옮겨 간 옆자리]다
 */
const tailOf = ({ shape }, spine, tips, { m = 1, flow = [[-0.6, 0.05, 0.42], [-0.2, 0.03, 0.3], [0.2, 0.05, 0.5], [0.62, 0.04, 0.34]], folds = [] } = {}) => {
  const at = spineOf(spine.map(([x, y, w]) => [x * m, y, w]));
  const edge = ([s, end, f, flick = 0], side) => u => at(end * u, m * (s + flick * u ** 3 + side * f * (u < 0.5 ? 1 : 1 - ((u - 0.5) / 0.5) ** 1.15)));
  return {
    at,
    // 옆으로 삐져나온 머리카락 한 올. t0에서 가장자리를 떠나 t1에서 반폭의 out배까지 벌어진다
    stray: (side, t0, t1, out) => shape(open([at(t0, m * side * 0.92), at(t0 + (t1 - t0) * 0.5, m * side * (1 + (out - 1) * 0.45)), at(t1, m * side * out)])),
    pieces: tips.map(tip => {
      const us = range(10);
      const [one, two] = [us.map(edge(tip, 1)), us.map(edge(tip, -1)).reverse()];
      return shape(`${open(one)} ${through(two)} Z`);
    }),
    lines: [
      ...tips.filter((_, i) => i % 4 !== 3).map((tip, i) => shape(open(range(7, 0.4 + ((i * 3) % 5) * 0.08, 0.97).map(edge(tip, tip[0] > 0 ? -1 : 1))))),
      ...flow.map(([s, from, to]) => shape(open(range(6, from, to).map(t => at(t, m * s))))),
    ],
    rims: folds.map(([s0, from, to, s1]) => shape(open(range(7).map(u => at(from + (to - from) * u, m * (s0 + (s1 - s0) * u ** 2)))))),
  };
};

/** 땋은 머리. 양쪽 가장자리의 마디를 반 칸씩 어긋나게 놓고, 골에서 안쪽으로 감아 내려가는 선으로 엮인 모양을 낸다 */
const braidOf = ({ shape }, spine, count, m = 1) => {
  const at = spineOf(spine.map(([x, y, w]) => [x * m, y, w]));
  const p = (i, side) => pair(at(i / count, m * side));
  const knots = Array.from({ length: count }, (_, i) => i);
  const outer = knots.map(i => `C${p(i + 0.16, -1.22)} ${p(i + 0.72, -1.3)} ${p(i + 1, -0.74)}`).join(" ");
  const inner = knots
    .slice(1)
    .reverse()
    .map(i => `C${p(i + 0.22, 1.3)} ${p(i - 0.34, 1.22)} ${p(i - 0.5, 0.74)}`)
    .join(" ");
  const weave = (i, s) => `M${p(i, 0.74 * s)} C${p(i + 0.1, 0.2 * s)} ${p(i + 0.42, -0.2 * s)} ${p(i + 0.78, -0.42 * s)}`;
  const grain = (i, s) => `M${p(i + 0.3, 0.92 * s)} C${p(i + 0.5, 0.66 * s)} ${p(i + 0.72, 0.3 * s)} ${p(i + 0.98, 0.02 * s)}`;
  return {
    pieces: [shape(`M${p(0, -0.74)} ${outer} L${p(count, 0.74)} C${p(count - 0.1, 1.1)} ${p(count - 0.3, 1.2)} ${p(count - 0.5, 0.74)} ${inner} L${p(0, 0.74)} Z`)],
    rims: knots.flatMap(i => [weave(i, -1), weave(i + 0.5, 1)]).map(d => shape(d)),
    lines: knots.slice(0, -1).flatMap(i => [grain(i, -1), grain(i + 0.5, 1)]).map(d => shape(d)),
  };
};

/**
 * 가운데가 (cx, cy)이고 반지름이 r인 번. 위쪽을 감싼 다발과 아래로 말려 들어간 다발 위에 굵은 다발 하나가 비스듬히 넘어간다.
 * turn은 번을 돌린 각도고, 각도는 오른쪽이 0, 아래가 90이다
 */
const bunOf = ({ shape, lock }, cx, cy, r, { m = 1, turn = 0, ends = [] } = {}) => {
  const at = (deg, k) => [cx + m * Math.cos((deg * Math.PI) / 180) * r * k, cy + (Math.sin((deg * Math.PI) / 180) * r * k) / K];
  const arc = (d0, d1, k) => shape(open(range(Math.max(4, Math.ceil(Math.abs(d1 - d0) / 30) + 1), d0, d1).map(deg => at(deg, k))));
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const put = ([u, v]) => [cx + m * r * (u * c - v * s), cy + (r * (u * s + v * c)) / K];
  const line = pts => shape(open(pts.map(put)));
  const disc = (u, v, k) => shape(`${open(range(11, 0, 2 * Math.PI).map(t => put([u + Math.cos(t) * k, v + Math.sin(t) * k])))} Z`);
  const spine = spineOf([[-0.74, -0.46, 0.5], [-0.18, -0.32, 0.66], [0.36, 0.02, 0.72], [0.62, 0.6, 0.7]].map(([u, v, w]) => [u, v / K, w]));
  const band = (t, side) => {
    const [u, v] = spine(t, side);
    return [u, v * K];
  };
  const along = (side, from, to) => range(6, from, to).map(t => band(t, side));
  const wrap = (k, d0, d1) => range(5, d0, d1).map(deg => [0.1 + Math.cos((deg * Math.PI) / 180) * k, -0.1 + Math.sin((deg * Math.PI) / 180) * k]);
  const [top, low] = [along(1, 0, 1), along(-1, 1, 0)];
  return {
    at,
    arc,
    // 번에서 풀려나온 머리카락 한 올. deg에서 감긴 방향(turn)을 따라 떠난다
    stray: (deg, sweep, out = 1.34) => shape(open([at(deg, 0.94), at(deg + sweep * 0.45, 1.08), at(deg + sweep * 0.8, 1.2), at(deg + sweep, out)])),
    // ends는 말다 남아 가장자리로 삐져나온 짧은 끝. [떠나는 각도, 감긴 방향으로 더 가는 각도, 길이]
    pieces: [
      disc(0.1, -0.1, 0.9),
      disc(-0.1, 0.14, 0.86),
      shape(`${open(top.map(put))} ${through([top.at(-1), [0.7, 0.77], low[0]].map(put))} ${through(low.map(put))} ${through([low.at(-1), [-0.91, -0.52], top[0]].map(put))} Z`),
      ...ends.map(([deg, sweep, out]) => lock(...at(deg, 0.8), ...at(deg + sweep, out), r * 0.2, sweep * m > 0 ? 0.2 : -0.2, 0.2, 0.6)),
    ],
    // 다발이 겹친 선
    rims: [line(top), line(low), line([[-0.72, 0.68], [-0.5, 0.42], [-0.3, 0.04]])],
    lines: [
      ...[[0.34, 0.06, 0.66], [-0.3, 0.3, 0.97], [0.5, 0.78, 0.99]].map(a => line(along(...a))),
      ...[[0.76, -108, -32], [0.62, -40, 2]].map(a => line(wrap(...a))),
      line([[-0.38, 0.86], [-0.14, 0.56], [0.0, 0.3]]),
    ],
  };
};

const cubic = ([x0, y0], [x1, y1], [x2, y2], [x3, y3], t) => {
  const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
  return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3];
};
/** 앞머리가 정수리를 덮는 덩어리의 오른쪽 바깥선. 앞머리마다 조금 다르지만 가장 좁은 시스루뱅에 맞춘다 */
const CROWN = range(25).map(t => cubic([0, -0.165], [0.63, -0.165], [1.235, 0.085], [1.088, 0.4], t));
/** 머리 뒤에 달려 정수리 너머로만 보이는 장식. 머리끈과 리본은 맨 위에 그려서 머리에 가릴 곳을 path에서 미리 잘라 낸다 */
const tuck = d => {
  const isHidden = ([x, y]) => x > 0 && CROWN.some(([cx, cy], i) => i > 0 && x >= CROWN[i - 1][0] && x < cx && y > cy);
  const snap = p => CROWN.reduce((best, q) => (Math.hypot(q[0] - p[0], (q[1] - p[1]) * K) < Math.hypot(best[0] - p[0], (best[1] - p[1]) * K) ? q : best));
  return d
    .split(/(?=M)/)
    .map(sub => {
      const pts = [];
      for (const [, cmd, rest] of sub.matchAll(/([MCL])([^MCLZ]*)/g)) {
        const v = rest.match(/-?\d*\.?\d+/g).map(Number);
        const ps = Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2], v[i * 2 + 1]]);
        if (cmd !== "C") pts.push(...ps);
        else
          for (let i = 0; i < ps.length; i += 3) {
            const from = pts.at(-1);
            pts.push(...range(5, 0.2, 1).map(t => cubic(from, ps[i], ps[i + 1], ps[i + 2], t)));
          }
      }
      const isClosed = sub.includes("Z");
      const kept = isClosed ? (pts.every(isHidden) ? [] : pts.map(p => (isHidden(p) ? snap(p) : p))) : pts.filter(p => !isHidden(p));
      return kept.length > 1 ? `M${kept.map(pair).join(" L")}${isClosed ? " Z" : ""}` : "";
    })
    .join(" ");
};

/** 주름 잡힌 머리끈. deg는 끈이 놓인 각도고 0이면 가로로 눕는다 */
const tieOf = ({ shape }, cx, cy, deg, w, thick, color = CORAL) => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const p = (u, v) => pair([cx + (u * w * c) / 2 - (v * thick * s) / 2, cy + ((u * w * s) / 2 + (v * thick * c) / 2) / K]);
  return [
    shape(
      `M${p(-0.92, -0.6)} C${p(-0.8, -1.2)} ${p(-0.45, -1.2)} ${p(-0.32, -0.86)} C${p(-0.18, -1.25)} ${p(0.18, -1.25)} ${p(0.32, -0.86)} C${p(0.45, -1.2)} ${p(0.8, -1.2)} ${p(0.92, -0.6)} ` +
        `C${p(1.1, -0.2)} ${p(1.1, 0.2)} ${p(0.92, 0.6)} C${p(0.8, 1.2)} ${p(0.45, 1.2)} ${p(0.32, 0.86)} C${p(0.18, 1.25)} ${p(-0.18, 1.25)} ${p(-0.32, 0.86)} C${p(-0.45, 1.2)} ${p(-0.8, 1.2)} ${p(-0.92, 0.6)} C${p(-1.1, 0.2)} ${p(-1.1, -0.2)} ${p(-0.92, -0.6)} Z ` +
        `M${p(-0.32, -0.8)} L${p(-0.36, -0.1)} M${p(0.32, -0.8)} L${p(0.28, 0)} M${p(-0.32, 0.8)} L${p(-0.28, 0.3)}`,
    ),
    color,
  ];
};

/** 번의 밑동을 감싼 머리끈. 번 아래 가장자리를 따라 d0에서 d1까지 초승달처럼 놓인다 */
const cuffOf = ({ shape }, bun, d0, d1, thick, color = CORAL) => {
  const mid = t => d0 + (d1 - d0) * t;
  // 주름 사이마다 볼록하게 부푼다
  const puff = t => thick * (0.45 + 0.55 * Math.sin(Math.PI * t)) * (0.72 + 0.28 * Math.abs(Math.sin(4 * Math.PI * t)));
  const creases = [0.25, 0.5, 0.75].map(t => `M${pair(bun.at(mid(t), 0.97 + puff(t)))} L${pair(bun.at(mid(t) + (t - 0.5) * 10, 0.97 + puff(t) * 0.4))}`).join(" ");
  const [outside, inside] = [range(17).map(t => bun.at(mid(t), 0.97 + puff(t))), range(7).map(t => bun.at(mid(t), 0.97)).reverse()];
  return [shape(`${open(outside)} L${pair(inside[0])} ${through(inside)} Z ${creases}`), color];
};

/** 정수리 뒤에 묶어 머리 너머로 보이는 리본. size는 한쪽 고리의 길이 */
const bowOf = ({ shape }, cx, cy, deg, size, color = CORAL) => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const draw = d => {
    let i = 0;
    const v = d.match(/-?\d*\.?\d+/g).map(Number);
    return shape(
      tuck(
        d.replace(/-?\d*\.?\d+ -?\d*\.?\d+/g, () => {
          const [x, y] = [v[i++] * size, v[i++] * size];
          return pair([cx + x * c - y * s, cy + (x * s + y * c) / K]);
        }),
      ),
    );
  };
  return [
    draw("M-0.06 0.04 C-0.2 0.3 -0.34 0.56 -0.62 0.78 L-0.42 0.8 L-0.32 0.98 C-0.12 0.7 0.02 0.4 0.08 0.06 Z"),
    draw("M0.06 0.04 C0.16 0.3 0.28 0.5 0.5 0.7 L0.32 0.75 L0.26 0.92 C0.06 0.68 -0.04 0.4 -0.08 0.06 Z"),
    draw("M0 0 C-0.2 -0.42 -0.72 -0.62 -0.94 -0.42 C-1.06 -0.2 -1.04 0.16 -0.9 0.34 C-0.66 0.46 -0.22 0.24 0 0 Z M-0.16 -0.06 C-0.34 -0.18 -0.5 -0.24 -0.64 -0.24 M-0.16 0.04 C-0.32 0.1 -0.42 0.12 -0.54 0.12"),
    draw("M0 0 C0.2 -0.42 0.72 -0.62 0.94 -0.42 C1.06 -0.2 1.04 0.16 0.9 0.34 C0.66 0.46 0.22 0.24 0 0 Z M0.16 -0.06 C0.34 -0.18 0.5 -0.24 0.64 -0.24 M0.16 0.04 C0.32 0.1 0.42 0.12 0.54 0.12"),
    draw("M-0.17 -0.14 C-0.1 -0.22 0.1 -0.22 0.17 -0.14 C0.22 -0.04 0.22 0.08 0.17 0.16 C0.1 0.23 -0.1 0.23 -0.17 0.16 C-0.22 0.08 -0.22 -0.04 -0.17 -0.14 Z"),
  ].map(d => [d, color]);
};

/** 묶어 올려 목덜미가 드러나는 뒤통수. 얼굴 뒤에 숨고 귀 뒤로만 살짝 보인다 */
const NAPE_UP = "M-1.03 0.40 C-1.16 0.04 -0.62 -0.14 0 -0.14 C0.62 -0.14 1.16 0.04 1.03 0.40 C1.04 0.5 1.0 0.58 0.92 0.66 C0.7 0.78 -0.7 0.78 -0.92 0.66 C-1.0 0.58 -1.04 0.5 -1.03 0.40 Z";

/** 귀 앞과 목덜미로 흘러내린 잔머리 */
const wisps = ({ lock }) => ({
  nape: [lock(-0.5, 0.84, -0.37, 1.07, 0.07, -0.16, 0.2, 0.5), lock(-0.58, 0.82, -0.52, 1.0, 0.06, -0.14, 0.2, 0.5), lock(0.52, 0.84, 0.4, 1.05, 0.07, 0.16, 0.2, 0.5)],
  temple: [lock(-0.99, 0.4, -0.95, 0.86, 0.11, -0.07, 0.2, 0.6), lock(-1.0, 0.4, -1.07, 0.75, 0.08, 0.08, 0.2, 0.6), lock(0.99, 0.4, 0.96, 0.82, 0.11, 0.07, 0.2, 0.6)],
});

// 끝이 서로 다른 데서 모이고 바깥 가닥은 짧게 뻗친다. 두 벌을 두어 좌우가 판박이가 되지 않게 한다
const TIPS = [
  [0.74, 0.72, 0.3, 0.55],
  [0.62, 0.84, 0.32, 0.12],
  [0.36, 0.94, 0.34, 0.2],
  [0.08, 1, 0.34, -0.02],
  [-0.1, 0.89, 0.3, -0.2],
  [-0.38, 0.97, 0.33, 0.06],
  [-0.68, 0.85, 0.32, 0.04],
  [-0.74, 0.74, 0.28, -0.4],
];
const TIPS_B = [
  [0.73, 0.78, 0.29, 0.5],
  [0.6, 0.9, 0.32, 0.16],
  [0.3, 1, 0.34, 0.04],
  [0.06, 0.9, 0.3, 0.14],
  [-0.14, 0.96, 0.33, -0.1],
  [-0.44, 0.86, 0.32, -0.04],
  [-0.68, 0.93, 0.32, 0.16],
  [-0.75, 0.69, 0.28, -0.46],
];
const FOLDS = [[0.34, 0.1, 0.8, 0.52], [-0.3, 0.3, 0.84, -0.5]];
const FOLDS_B = [[0.3, 0.26, 0.82, 0.46], [-0.24, 0.08, 0.78, -0.52]];

export default {
  // 반묶음. 윗머리만 귀 위로 넘겨 뒤통수에서 리본으로 묶고, 나머지는 귀 뒤로 넘어가 어깨 앞으로 흐른다.
  halfup: tools => {
    const { lock, shape, strand } = tools;
    const inner = [[0.82, 0.6, 0.5], [0.84, 0.9, 0.84], [0.84, 1.2, 0.9], [0.86, 1.6, 0.8]];
    const back = [1, -1].map(m => tailOf(tools, inner, m > 0 ? TIPS_B : TIPS, { m, flow: [] }));
    const side = [[0.84, 0.1, 0.24], [1.07, 0.34, 0.22], [1.22, 0.6, 0.22], [1.16, 0.88, 0.42], [1.02, 1.18, 0.54], [1.04, 1.46, 0.54], [1.16, 1.72, 0.44], [1.08, 2.0, 0.28]];
    const right = tailOf(tools, side, [...TIPS, [0.84, 0.58, 0.2, 0.6]], { folds: FOLDS.map(([s, from, to, end]) => [s, from + 0.3, to, end]) });
    const left = tailOf(tools, side.map(([x, y, w], i) => [x - (i === 6 ? 0.05 : 0), y * (i > 3 ? 1.02 : 1), w]), [...TIPS_B, [0.84, 0.64, 0.2, 0.56]], { m: -1, folds: FOLDS_B.map(([s, from, to, end]) => [s, from + 0.34, to, end]) });
    return {
      back: [shape("M-1.06 0.30 C-1.18 0.02 -0.62 -0.13 0 -0.13 C0.62 -0.13 1.18 0.02 1.06 0.30 C1.2 0.5 1.22 0.7 1.14 0.9 L0.9 1.22 L0.42 1.22 C0.38 1.12 0.32 1.02 0.2 0.96 L-0.2 0.96 C-0.32 1.02 -0.38 1.12 -0.42 1.22 L-0.9 1.22 L-1.14 0.9 C-1.22 0.7 -1.2 0.5 -1.06 0.30 Z"), ...back.flatMap(b => b.pieces)],
      backLines: back.flatMap(b => b.lines),
      drape: [...right.pieces, ...left.pieces, lock(0.95, 0.4, 0.86, 0.86, 0.1, 0.06, 0.2, 0.6), lock(-0.95, 0.4, -0.87, 0.92, 0.11, -0.06, 0.2, 0.6)],
      strands: [...right.lines, ...left.lines, ...[1, -1].flatMap(m => [strand(m * 1.0, 0.36, m * 0.84, 0.0, m * 0.1), strand(m * 0.86, 0.28, m * 0.72, -0.04, m * 0.08)])],
      rims: [...right.rims, ...left.rims],
      fly: [right.stray(1, 0.44, 0.62, 1.34), left.stray(1, 0.52, 0.74, 1.4)],
      ornaments: bowOf(tools, 0.81, -0.06, 44, 0.38),
    };
  },
  // 포니테일. 정수리 뒤에서 묶은 꼬리가 솟았다가 귀 뒤를 지나 어깨 뒤로 휘어 내려간다.
  pony: tools => {
    const { shape, strand } = tools;
    const { nape, temple } = wisps(tools);
    const tail = tailOf(tools, [[0.18, -0.08, 0.3], [0.52, -0.2, 0.46], [0.94, -0.14, 0.56], [1.2, 0.14, 0.6], [1.2, 0.5, 0.56], [1.07, 0.88, 0.5], [1.1, 1.22, 0.5], [1.3, 1.56, 0.44], [1.58, 1.82, 0.24]], [...TIPS, [0.84, 0.56, 0.18, 0.7]]);
    const fold = (s0, from, to, s1) => shape(open(range(7).map(u => tail.at(from + (to - from) * u, s0 + (s1 - s0) * u ** 2))));
    return {
      back: [shape(NAPE_UP), ...tail.pieces, ...nape],
      backLines: tail.lines,
      drape: temple,
      strands: [1, -1].flatMap(m => [strand(m * 1.07, 0.38, m * 0.54, -0.1, -m * 0.2), strand(m * 1.0, 0.36, m * 0.5, -0.09, -m * 0.14), strand(m * 0.9, 0.32, m * 0.46, -0.08, -m * 0.08)]),
      fly: [tail.stray(1, 0.2, 0.4, 1.24), tail.stray(1, 0.56, 0.78, 1.5), fold(0.42, 0.26, 0.86, 0.3), fold(0.72, 0.5, 0.74, 0.66)],
    };
  },
  // 옆묶음. 귀 뒤에서 느슨하게 늘어진 머리를 어깨 위에서 묶어 앞으로 넘긴다.
  lowpony: tools => {
    const { lock, shape, strand } = tools;
    const tail = tailOf(tools, [[0.91, 1.02, 0.2], [0.99, 1.16, 0.42], [1.04, 1.4, 0.54], [0.94, 1.68, 0.48], [0.83, 1.92, 0.36], [0.88, 2.18, 0.2]], TIPS, { folds: FOLDS });
    return {
      back: [shape("M-1.03 0.40 C-1.16 0.04 -0.62 -0.14 0 -0.14 C0.62 -0.14 1.16 0.04 1.03 0.40 C1.2 0.52 1.27 0.74 1.17 0.9 C1.12 0.97 1.06 1.01 1.0 1.05 L0.83 1.03 C0.77 0.98 0.68 0.95 0.58 0.94 C0.4 0.95 0.1 0.94 0 0.93 L-0.45 0.88 C-0.8 0.84 -1.06 0.68 -1.03 0.40 Z")],
      backLines: [strand(1.12, 0.62, 0.95, 1.02, 0.22), strand(1.02, 0.7, 0.9, 1.0, 0.16), strand(0.9, 0.76, 0.86, 1.0, 0.1), strand(0.62, 0.93, 0.85, 1.0, 0.06)],
      drape: [...tail.pieces, lock(-0.99, 0.4, -0.94, 0.92, 0.13, -0.07, 0.2, 0.6), lock(-1.01, 0.4, -1.07, 0.8, 0.09, 0.08, 0.2, 0.6), lock(0.99, 0.4, 0.93, 0.8, 0.11, 0.07, 0.2, 0.6)],
      strands: tail.lines,
      rims: tail.rims,
      fly: [tail.stray(1, 0.28, 0.56, 1.45), tail.stray(-1, 0.5, 0.78, 1.6), strand(1.08, 0.7, 0.93, 1.01, 0.2)],
      ornaments: [tieOf(tools, 0.92, 1.045, 10, 0.3, 0.13)],
    };
  },
  // 로우번. 목덜미에서 낮게 말아 올린 번이 귀 아래 옆으로 보인다.
  lowbun: tools => {
    const { lock, shape, strand } = tools;
    const bun = bunOf(tools, 1.18, 0.9, 0.42, { turn: -14, ends: [[20, 46, 1.2], [96, -40, 1.16]] });
    return {
      back: [shape("M-1.03 0.40 C-1.16 0.04 -0.62 -0.14 0 -0.14 C0.62 -0.14 1.16 0.04 1.03 0.40 C1.16 0.5 1.24 0.66 1.2 0.84 L0.9 1.0 C0.8 1.0 0.66 0.98 0.56 0.96 C0.4 0.95 0.2 0.94 0 0.93 L-0.45 0.88 C-0.8 0.84 -1.06 0.68 -1.03 0.40 Z"), ...wisps(tools).nape],
      backLines: [strand(1.1, 0.6, 1.1, 0.8, 0.1), strand(0.66, 0.9, 0.86, 0.94, 0.06)],
      drape: [...bun.pieces, lock(-0.99, 0.38, -0.9, 0.99, 0.15, -0.07, 0.2, 0.6), lock(-1.01, 0.4, -1.08, 0.84, 0.1, 0.08, 0.2, 0.6), lock(0.98, 0.38, 0.93, 0.74, 0.13, 0.07, 0.2, 0.6)],
      strands: bun.lines,
      rims: bun.rims,
      fly: [bun.stray(-70, 62, 1.28), bun.stray(70, 44, 1.26)],
      ornaments: [cuffOf(tools, bun, 226, 306, 0.26)],
    };
  },
  // 양갈래. 귀 위에서 묶은 꼬리 둘이 귀 옆을 타고 어깨 앞으로 내려온다.
  twintail: tools => {
    const { shape, strand } = tools;
    const { nape } = wisps(tools);
    const spine = [[1.02, 0.2, 0.18], [1.2, 0.13, 0.36], [1.39, 0.28, 0.5], [1.42, 0.6, 0.56], [1.24, 0.96, 0.54], [0.99, 1.3, 0.52], [0.84, 1.62, 0.44], [0.86, 1.94, 0.3], [0.99, 2.16, 0.18]];
    const right = tailOf(tools, spine, [...TIPS, [0.84, 0.56, 0.18, 0.7]], { folds: FOLDS });
    const left = tailOf(tools, spine.map(([x, y, w], i) => [x - (i > 6 ? 0.08 : 0), y - i * 0.008, w]), [...TIPS_B, [0.84, 0.48, 0.18, 0.6]], { m: -1, folds: FOLDS_B });
    return {
      back: [shape(NAPE_UP), ...nape],
      drape: [...right.pieces, ...left.pieces],
      strands: [...right.lines, ...left.lines, ...[1, -1].flatMap(m => [strand(m * 0.72, 0.0, m * 1.06, 0.16, m * 0.08), strand(m * 0.62, 0.08, m * 1.04, 0.2, m * 0.07), strand(m * 0.92, 0.38, m * 1.05, 0.23, m * 0.1)])],
      rims: [...right.rims, ...left.rims],
      fly: [right.stray(1, 0.24, 0.42, 1.22), right.stray(1, 0.56, 0.78, 1.5), left.stray(1, 0.2, 0.36, 1.24), left.stray(1, 0.62, 0.84, 1.5), left.stray(-1, 0.56, 0.76, 1.4)],
      ornaments: [tieOf(tools, 1.1, 0.175, 72, 0.28, 0.13), tieOf(tools, -1.1, 0.172, -72, 0.28, 0.13)],
    };
  },
  // 땋은 머리. 양쪽 옆머리를 모아 땋은 두 가닥이 어깨 앞으로 내려온다.
  braids: tools => {
    const { shape, strand } = tools;
    const spine = [[1.02, 0.84, 0.3], [1.09, 1.05, 0.34], [1.08, 1.3, 0.33], [1.0, 1.55, 0.29], [0.93, 1.76, 0.24]];
    const tuft = [[0.93, 1.75, 0.16], [0.9, 1.88, 0.34], [0.86, 2.04, 0.38], [0.9, 2.26, 0.34]];
    const sides = [1, -1].map(m => ({
      braid: braidOf(tools, spine, 6, m),
      tuft: tailOf(tools, tuft, m > 0 ? TIPS : TIPS_B, { m, flow: [[0.1, 0.1, 0.5]] }),
      gather: shape(`M${m * 0.94} 0.22 L${m * 1.09} 0.2 C${m * 1.13} 0.3 ${m * 1.165} 0.42 ${m * 1.185} 0.56 C${m * 1.205} 0.7 ${m * 1.2} 0.82 ${m * 1.15} 0.9 L${m * 0.88} 0.9 C${m * 0.84} 0.84 ${m * 0.84} 0.76 ${m * 0.87} 0.68 C${m * 0.92} 0.56 ${m * 0.92} 0.44 ${m * 0.94} 0.22 Z`),
      lines: [strand(m * 1.06, 0.42, m * 1.08, 0.86, m * 0.1), strand(m * 1.0, 0.5, m * 0.99, 0.84, m * 0.04), strand(m * 1.13, 0.52, m * 1.12, 0.86, m * 0.07), strand(m * 0.93, 0.6, m * 0.92, 0.84, -m * 0.05)],
    }));
    return {
      hidesEars: true,
      back: [shape("M-1.06 0.30 C-1.18 0.02 -0.62 -0.13 0 -0.13 C0.62 -0.13 1.18 0.02 1.06 0.30 C1.14 0.5 1.14 0.74 1.06 0.9 C0.9 0.96 0.7 0.9 0.5 0.84 L-0.5 0.84 C-0.7 0.9 -0.9 0.96 -1.06 0.9 C-1.14 0.74 -1.14 0.5 -1.06 0.30 Z")],
      drape: sides.flatMap(s => [s.gather, ...s.braid.pieces, ...s.tuft.pieces]),
      strands: sides.flatMap(s => [...s.braid.lines, ...s.tuft.lines, ...s.lines]),
      rims: sides.flatMap(s => s.braid.rims),
      fly: [strand(1.22, 0.72, 1.36, 0.98, 0.16), strand(-1.22, 0.66, -1.34, 0.92, -0.16), strand(1.26, 1.22, 1.36, 1.36, 0.2), strand(-1.24, 1.38, -1.34, 1.54, -0.18), strand(-0.86, 1.0, -0.78, 1.14, 0.16)],
      ornaments: [tieOf(tools, 0.93, 1.76, 8, 0.24, 0.12), tieOf(tools, -0.93, 1.76, -8, 0.24, 0.12)],
    };
  },
  // 당고. 머리 위 양쪽에 말아 올린 번 둘.
  buns: tools => {
    const { shape, strand } = tools;
    const { nape, temple } = wisps(tools);
    const right = bunOf(tools, 0.75, -0.13, 0.38, { turn: 6, ends: [[-64, 44, 1.2], [-20, 40, 1.16]] });
    const left = bunOf(tools, -0.77, -0.125, 0.37, { m: -1, turn: -8, ends: [[-46, 44, 1.2], [-116, -36, 1.15]] });
    return {
      back: [shape(NAPE_UP), ...nape],
      drape: [...right.pieces, ...left.pieces, ...temple],
      strands: [...right.lines, ...left.lines, ...[1, -1].flatMap(m => [strand(m * 1.06, 0.36, m * 0.92, 0.04, -m * 0.06), strand(m * 0.98, 0.34, m * 0.82, 0.05, -m * 0.06), strand(m * 0.86, 0.28, m * 0.72, 0.05, -m * 0.05)])],
      rims: [...right.rims, ...left.rims, right.arc(0, 184, 0.98), left.arc(0, 184, 0.98)],
      fly: [right.stray(-112, 60, 1.24), left.stray(-82, 56, 1.26)],
      ornaments: [cuffOf(tools, right, 28, 156, 0.3), cuffOf(tools, left, 28, 156, 0.3)],
      hidesFly: true,
    };
  },
  // 올림머리. 정수리에 번 하나로 올려 목덜미가 드러난다.
  topbun: tools => {
    const { shape, strand } = tools;
    const { nape, temple } = wisps(tools);
    const bun = bunOf(tools, 0.05, -0.2, 0.35, { turn: 8, ends: [[-40, 48, 1.24], [-130, -44, 1.22]] });
    return {
      back: [shape(NAPE_UP), ...nape],
      drape: [...bun.pieces, ...temple],
      strands: [...bun.lines, strand(-1.0, 0.34, -0.2, -0.07, 0.2), strand(-0.7, 0.2, -0.12, -0.05, 0.14), strand(1.0, 0.34, 0.3, -0.07, -0.2), strand(0.7, 0.2, 0.24, -0.05, -0.14)],
      rims: [...bun.rims, bun.arc(0, 180, 0.98)],
      fly: [bun.stray(-76, 50, 1.26), bun.stray(-160, -32, 1.3)],
      ornaments: [cuffOf(tools, bun, 28, 152, 0.3)],
      hidesFly: true,
    };
  },
};
