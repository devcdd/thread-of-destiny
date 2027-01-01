// 길이와 결로 나뉘는 뒷머리. 물결치는 뒷머리는 perm.js에 있다. 도구와 좌표는 ../hairTools.js를 본다.
const lerp = (p, q, k) => p + (q - p) * k;
const beyond = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];

/** 점들을 지나는 곡선 위의 자리. t가 1을 넘으면 끝의 방향으로 곧게 나간다 */
const along = (pts, t) => {
  if (t > 1) {
    const [end, before] = [along(pts, 1), along(pts, 0.96)];
    return [0, 1].map(k => end[k] + ((end[k] - before[k]) / 0.04) * (t - 1));
  }
  const s = Math.max(t, 0) * (pts.length - 1);
  const i = Math.min(Math.floor(s), pts.length - 2);
  const f = s - i;
  const [p1, p2] = [pts[i], pts[i + 1]];
  const p0 = pts[i - 1] ?? beyond(p1, p2);
  const p3 = pts[i + 2] ?? beyond(p2, p1);
  return [0, 1].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f ** 2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f ** 3));
};

const at = ([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`;
/** 점들을 부드럽게 잇는 C 명령. 첫 점으로 옮기는 명령은 부르는 쪽이 쓴다 */
const through = pts =>
  pts
    .slice(1)
    .map((p2, i) => {
      const p1 = pts[i];
      const p0 = pts[i - 1] ?? beyond(p1, p2);
      const p3 = pts[i + 2] ?? beyond(p2, p1);
      return `C${at([0, 1].map(k => p1[k] + (p2[k] - p0[k]) / 6))} ${at([0, 1].map(k => p2[k] - (p3[k] - p1[k]) / 6))} ${at(p2)}`;
    })
    .join(" ");
const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count));

// 가닥 하나가 갈라지는 모양. [끝을 옮기는 자리(가닥 폭에 곱함), 길이 차이(머리 높이에 곱함)]
const FRAYS = [
  [[0, 0], [-0.33, -0.07], [0.35, -0.12]],
  [[0.05, 0], [-0.34, -0.05]],
  [[-0.04, 0], [0.34, -0.06], [-0.36, -0.13]],
  [[0, 0], [0.33, -0.055]],
];

// 층이 진 가닥의 끝. 굵은 끝 하나에 가는 끝 하나만 붙여 C자가 또렷하다
const FEATHERS = [
  [[0, 0], [-0.34, -0.06]],
  [[0.04, 0], [0.36, -0.07]],
];

/**
 * 머리가 흐르는 결. 안쪽 가장자리와 바깥쪽 가장자리를 점으로 적으면 그 사이의 모든 가닥과 결 선이 두 가장자리를 따라 흘러서 서로 엇갈리지 않는다.
 * sx는 오른쪽이 1, 왼쪽이 -1이다. u는 안쪽이 0이고 바깥쪽이 1이다
 */
const flow = (shape, sx, inner, outer) => {
  const spot = (u, t) => {
    const [p, q] = [along(inner, t), along(outer, t)];
    return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
  };
  const length = steps(0, 1, 24).reduce((sum, t, i, all) => (i ? sum + Math.hypot((spot(0.5, t)[0] - spot(0.5, all[i - 1])[0]) * 0.45, spot(0.5, t)[1] - spot(0.5, all[i - 1])[1]) : 0), 0);
  const open = pts => shape(`M${at(pts[0])} ${through(pts)}`);
  const turn = pts => pts.map(([x, y]) => [x * sx, y]);
  /** 결 선 하나 */
  const line = (u, t0, t1, u1 = u, count = 7) => open(turn(steps(0, 1, count).map(s => spot(lerp(u, u1, s), lerp(t0, t1, s)))));
  /**
   * tips는 [u, 폭(흐름 폭에 곱함), 끝을 늘이는 길이, 밖으로 뻗치는 x, y, 지킴]. 가닥마다 끝이 가는 끝 둘이나 셋으로 갈라진다.
   * keep은 갈라진 끝 가운데 결 선을 긋는 수다. rim을 주면 끝에서 그 길이만큼 rimSide 쪽(1이 바깥, -1이 안) 윤곽을 rims로 돌려준다.
   * cut은 일자로 자른 머리다. 모이기 시작하는 자리에 점을 더 찍어 끝이 부풀지 않게 한다
   */
  const panel = (tips, { t0 = 0, hold: common = 0.7, from = 0.6, run = [0.14, 0.5], count = 6, fray = 1, frays = FRAYS, seed = 0, both = false, keep = 3, rim = 0, rimSide = -1, cut = false } = {}) => {
    const locks = [];
    const lines = [];
    const rims = [];
    tips.forEach(([u, w, more = 0, hx = 0, hy = 0, hold = common], i) =>
      frays[(i + seed) % frays.length].forEach(([du, dy], j) => {
        const t1 = 1 + (more + dy * fray) / length;
        const side = (s, sign) => {
          const half = w * (j ? 0.34 : 0.42) * (1 - Math.max(0, (s - hold) / (1 - hold))) ** 1.2;
          const [x, y] = spot(u + du * w * s ** 1.5 + sign * half, lerp(t0, t1, s));
          const k = Math.max(0, (s - from) / (1 - from)) ** 2;
          return [x + (hx + du * 0.06) * k, y + hy * k];
        };
        const stops = cut ? [...steps(0, hold, count), lerp(hold, 1, 0.45), 1] : steps(0, 1, count);
        const left = turn(stops.map(s => side(s, -1)));
        const right = turn([...stops].reverse().map(s => side(s, 1)));
        locks.push(shape(`M${at(left[0])} ${through(left)} ${through(right)} Z`));
        if (rim) rims.push(open(turn(steps(1, 1 - rim * (j ? 0.7 : 1), 6).map(s => side(s, rimSide)))));
        if (j >= keep) return;
        const reach = lerp(run[0], run[1], ((i * 3 + j * 5 + seed) % 7) / 6);
        lines.push(open(turn(steps(1, 1 - reach, 5).map(s => side(s, 1)))));
        if (both) lines.push(open(turn(steps(1, 1 - reach * 0.5, 4).map(s => side(s, -1)))));
      }),
    );
    return { locks, lines, rims };
  };
  return { line, panel };
};

/** 굵기가 다른 가닥을 빈틈없이 늘어놓은 tips. 굵은 가닥은 끝까지 폭을 지켜 뭉툭하고 가는 가닥은 뾰족하다 */
const cutRow = (widths, mores) => {
  const total = widths.reduce((sum, w) => sum + w, 0);
  let done = 0;
  return widths.map((w, i) => {
    done += w;
    return [(done - w / 2) / total, (w / total) * 1.6, mores[i % mores.length], 0, 0, w > 4 ? 0.945 : 0.88];
  });
};

const NAPE = "M-1.06 0.30 C-1.18 0.02 -0.62 -0.13 0 -0.13 C0.62 -0.13 1.18 0.02 1.06 0.30 C1.1 0.45 1.08 0.6 1.0 0.72 L-1.0 0.72 C-1.08 0.6 -1.1 0.45 -1.06 0.30 Z";
// 옷깃 안쪽으로 등 뒤 가닥의 틈이 비치지 않게 목 뒤를 채운다
export const NECK = "M-0.62 0.6 L0.62 0.6 C0.64 0.9 0.6 1.1 0.5 1.3 L-0.5 1.3 C-0.6 1.1 -0.64 0.9 -0.62 0.6 Z";
const flipped = pts => pts.map(([x, y]) => [-x, y]);

// 등 뒤 머리는 몸에 가려 양 끝만 보이니 가는 가닥을 양 끝에 모은다
const FINE_ENDS = [0.02, 0.055, 0.095, 0.14, 0.19, 0.26, 0.36, 0.5, 0.64, 0.74, 0.81, 0.86, 0.905, 0.945, 0.98];

export default {
  // 없음. 짧게 깎은 뒤통수다. 정면에서는 귀 뒤의 짧은 끝만 턱선 밖으로 조금 보인다.
  none: ({ shape, split }) => ({
    back: [
      shape("M-1.03 0.40 C-1.16 0.04 -0.62 -0.14 0 -0.14 C0.62 -0.14 1.16 0.04 1.03 0.40 C1.05 0.54 0.99 0.63 0.9 0.7 L-0.9 0.7 C-0.99 0.63 -1.05 0.54 -1.03 0.40 Z"),
      ...split(-0.86, 0.58, -0.87, 0.795, 0.2, 0.05, [[0, 0], [0.085, 0.03, -0.03]]),
      ...split(0.86, 0.58, 0.875, 0.785, 0.2, -0.05, [[0, 0], [-0.08, 0.035, 0.03]]),
    ],
  }),
  // 중단발. 어깨에 닿아 끝이 밖으로 한 번 휜다. 층이 없어서 겉이 매끈하고 끝 높이가 거의 같다.
  lob: ({ shape, strand }) => {
    const inner = [[0.7, 0.1], [0.86, 0.25], [0.92, 0.42], [0.89, 0.6], [0.83, 0.78], [0.77, 0.95], [0.72, 1.11], [0.71, 1.27]];
    const outer = [[0.94, 0.08], [1.09, 0.22], [1.19, 0.4], [1.24, 0.58], [1.25, 0.77], [1.21, 0.95], [1.2, 1.1], [1.28, 1.25]];
    const [l, r] = [flow(shape, -1, inner, outer), flow(shape, 1, inner, outer)];
    const flip = { hold: 0.8, from: 0.68, run: [0.1, 0.44], fray: 0.7, keep: 1 };
    const left = l.panel([[0.1, 0.34, 0.01, -0.01, 0], [0.4, 0.4, 0.05, 0.07, 0], [0.7, 0.36, 0.015, 0.16, -0.01], [0.95, 0.26, -0.03, 0.25, -0.04]], flip);
    const right = r.panel([[0.1, 0.34, 0.03, -0.02, 0], [0.38, 0.36, 0.01, 0.05, 0], [0.68, 0.4, 0.05, 0.14, -0.01], [0.95, 0.26, -0.01, 0.24, -0.04]], { ...flip, seed: 2 });
    const rim = [[0.9, 0.1], [1.06, 0.4], [1.12, 0.7], [1.11, 0.94], [1.12, 1.1], [1.2, 1.22]];
    const nape = flow(shape, 1, flipped(rim), rim).panel(steps(0.04, 0.96, 10).map((u, i) => [u, 0.2, [0, 0.04, 0.01, 0.05][i % 4], (u - 0.5) * 0.3, 0]), { hold: 0.7, from: 0.7, fray: 0.8, keep: 1 });
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...nape.locks],
      backLines: nape.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines, l.line(0.38, 0.28, 0.66), l.line(0.74, 0.2, 0.52), r.line(0.3, 0.3, 0.6), r.line(0.66, 0.2, 0.68)],
      fly: [strand(1.24, 0.84, 1.45, 1.13, 0.16), strand(-1.24, 0.72, -1.36, 1.04, -0.1)],
    };
  },
  // 단발. 턱 높이가 가장 넓고 끝이 턱 아래로 말려 들어간다. 겉이 매끈해야 해서 결 선을 아낀다.
  bob: ({ shape, strand }) => {
    const inner = [[0.7, 0.1], [0.84, 0.24], [0.91, 0.4], [0.9, 0.56], [0.86, 0.71], [0.8, 0.84], [0.69, 0.94]];
    const outer = [[0.94, 0.08], [1.09, 0.22], [1.2, 0.4], [1.27, 0.58], [1.29, 0.75], [1.22, 0.91], [1.05, 1.03]];
    const [l, r] = [flow(shape, -1, inner, outer), flow(shape, 1, inner, outer)];
    const curl = { frays: FEATHERS, hold: 0.8, from: 0.6, fray: 0.5, run: [0.1, 0.42], keep: 1 };
    const left = l.panel([[0.08, 0.3, 0, -0.03, 0], [0.37, 0.36, 0.03, -0.06, 0], [0.68, 0.34, 0.005, -0.09, 0], [0.95, 0.3, -0.015, -0.12, 0]], curl);
    const right = r.panel([[0.08, 0.28, 0.02, -0.03, 0], [0.34, 0.32, 0, -0.06, 0], [0.65, 0.38, 0.03, -0.09, 0], [0.95, 0.3, -0.005, -0.12, 0]], { ...curl, seed: 1 });
    const rim = [[0.9, 0.1], [1.1, 0.4], [1.14, 0.66], [1.06, 0.88], [0.84, 1.03]];
    const nape = flow(shape, 1, flipped(rim), rim).panel(steps(0.06, 0.94, 7).map((u, i) => [u, 0.22, [0, 0.03, -0.01, 0.02][i % 4]]), { frays: FEATHERS, hold: 0.84, fray: 0.5, keep: 1 });
    return {
      hidesEars: true,
      back: [shape(NAPE), ...nape.locks],
      backLines: nape.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines, l.line(0.5, 0.3, 0.72), l.line(0.82, 0.24, 0.58), r.line(0.42, 0.34, 0.74), r.line(0.76, 0.22, 0.62)],
      fly: [strand(1.27, 0.66, 1.36, 0.93, 0.1), strand(-1.24, 0.9, -1.04, 1.08, -0.14)],
    };
  },
  // 태슬컷. 목 가운데에서 일자로 떨어진다. 굵은 뭉치와 가는 가닥이 섞여 끝만 가볍게 갈라진다.
  tassel: ({ shape, strand }) => {
    const inner = [[0.7, 0.1], [0.86, 0.24], [0.92, 0.4], [0.89, 0.56], [0.855, 0.72], [0.84, 0.9], [0.84, 1.08]];
    const outer = [[0.94, 0.08], [1.09, 0.22], [1.19, 0.4], [1.23, 0.58], [1.26, 0.76], [1.285, 0.92], [1.31, 1.08]];
    const [l, r] = [flow(shape, -1, inner, outer), flow(shape, 1, inner, outer)];
    const even = [0.006, -0.012, 0.01, -0.004, 0];
    const blunt = { frays: [[[0, 0]]], from: 0.8, run: [0.06, 0.42], cut: true };
    const left = l.panel(cutRow([7, 2, 5, 3, 8, 2, 6], even), blunt);
    const right = r.panel(cutRow([5, 3, 8, 2, 6, 3, 7], even), { ...blunt, seed: 3 });
    const rim = [[0.9, 0.1], [1.08, 0.36], [1.13, 0.6], [1.17, 0.84], [1.2, 1.07]];
    const nape = flow(shape, 1, flipped(rim), rim).panel(cutRow([7, 3, 6, 2, 8, 4, 6, 3, 7, 2, 6, 8, 3, 6, 2, 7], even), blunt);
    return {
      hidesEars: true,
      back: [shape(NAPE), ...nape.locks],
      backLines: nape.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines, l.line(0.36, 0.34, 0.8), l.line(0.7, 0.24, 0.7), r.line(0.5, 0.3, 0.78), r.line(0.82, 0.22, 0.64)],
      fly: [strand(-1.27, 0.8, -1.37, 1.12, -0.06)],
    };
  },
  // 허쉬컷. 볼을 감싸는 둥근 윗층의 끝이 밖으로 가볍게 뻗치고, 목에서 잘록해졌다가 숱을 친 가는 끝이 어깨 아래로 떨어진다.
  hush: ({ shape, strand }) => {
    const capIn = [[0.74, 0.1], [0.88, 0.25], [0.94, 0.4], [0.95, 0.54], [0.92, 0.68], [0.86, 0.82], [0.82, 0.93]];
    const capOut = [[0.94, 0.08], [1.1, 0.22], [1.22, 0.37], [1.29, 0.51], [1.3, 0.65], [1.25, 0.79], [1.2, 0.9]];
    const tailIn = [[0.7, 0.1], [0.85, 0.25], [0.91, 0.43], [0.87, 0.62], [0.8, 0.8], [0.72, 0.97], [0.67, 1.14], [0.66, 1.34]];
    const tailOut = [[0.9, 0.1], [1.06, 0.26], [1.12, 0.45], [1.13, 0.64], [1.08, 0.82], [1.01, 0.98], [1.0, 1.15], [1.08, 1.34]];
    const build = (sx, cap, tail, seed) => {
      const [top, low] = [flow(shape, sx, capIn, capOut), flow(shape, sx, tailIn, tailOut)];
      const thin = low.panel(tail, { frays: FEATHERS, hold: 0.74, from: 0.68, fray: 1.3, run: [0.16, 0.34], seed, keep: 1 });
      const round = top.panel(cap, { frays: FEATHERS, hold: 0.62, from: 0.64, seed: seed + 2, keep: 0, rim: 0.36 });
      return { locks: [...thin.locks, ...round.locks], lines: [...thin.lines, ...round.lines, top.line(0.45, 0.25, 0.62), top.line(0.8, 0.2, 0.5)], rims: round.rims };
    };
    const left = build(
      -1,
      [[0.93, 0.34, -0.02, 0.26, -0.04], [0.55, 0.36, 0.04, 0.16, -0.01], [0.16, 0.3, 0.03, 0.03, 0]],
      [[0.12, 0.34, 0, -0.06, 0], [0.48, 0.4, 0.08, 0.06, 0], [0.84, 0.36, -0.02, 0.2, -0.03]],
      0,
    );
    const right = build(
      1,
      [[0.93, 0.34, 0.01, 0.28, -0.05], [0.55, 0.36, 0.01, 0.15, 0], [0.16, 0.3, 0.06, 0.02, 0]],
      [[0.12, 0.34, 0.03, -0.07, 0], [0.46, 0.4, 0.05, 0.05, 0], [0.84, 0.36, 0, 0.19, -0.03]],
      2,
    );
    const rim = [[0.9, 0.1], [1.06, 0.4], [1.02, 0.66], [0.9, 0.9], [0.9, 1.1], [0.98, 1.27]];
    const nape = flow(shape, 1, flipped(rim), rim);
    const tails = nape.panel(steps(0.05, 0.95, 8).map((u, i) => [u, 0.2, [0, 0.07, 0.03, 0.09][i % 4], (u - 0.5) * 0.26, -0.01]), { hold: 0.6, from: 0.7, keep: 1 });
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...tails.locks],
      backLines: tails.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines],
      rims: [...left.rims, ...right.rims],
      fly: [strand(1.28, 0.7, 1.5, 0.83, 0.18), strand(-1.02, 1.06, -1.28, 1.22, -0.14)],
    };
  },
  // 레이어드. 턱, 어깨, 가슴에서 층마다 C자로 휜 끝이 바깥선과 얼굴 쪽에 나온다.
  layered: ({ shape, strand }) => {
    const inner = [[0.7, 0.1], [0.86, 0.26], [0.92, 0.44], [0.88, 0.66], [0.8, 0.86], [0.69, 1.06], [0.6, 1.28], [0.56, 1.48], [0.56, 1.66]];
    const outer = [[0.94, 0.08], [1.09, 0.22], [1.19, 0.42], [1.24, 0.64], [1.22, 0.86], [1.13, 1.07], [1.04, 1.28], [0.98, 1.48], [0.96, 1.66]];
    const build = (sx, ends, outs, ins, seed) => {
      const f = flow(shape, sx, inner, outer);
      const parts = [
        f.panel(ends, { hold: 0.77, from: 0.62, run: [0.08, 0.28], fray: 1.1, seed, keep: 1 }),
        f.panel(outs, { frays: FEATHERS, hold: 0.58, from: 0.56, seed, keep: 0, rim: 0.4 }),
        f.panel(ins, { frays: FEATHERS, hold: 0.58, from: 0.56, seed: seed + 1, keep: 0, rim: 0.42, rimSide: 1 }),
      ];
      return { locks: parts.flatMap(p => p.locks), lines: [...parts.flatMap(p => p.lines), f.line(0.5, 0.2, 0.44), f.line(0.78, 0.16, 0.36)], rims: parts.flatMap(p => p.rims) };
    };
    const left = build(
      -1,
      [[0.1, 0.34, 0, -0.16, -0.01], [0.38, 0.4, 0.08, 0.08, 0], [0.68, 0.4, 0.04, 0.2, -0.02], [0.94, 0.3, -0.05, 0.34, -0.06]],
      [[0.84, 0.42, -0.3, 0.42, -0.05], [0.86, 0.42, -0.64, 0.36, -0.04]],
      [[0.14, 0.38, -0.28, -0.3, -0.01], [0.1, 0.38, -0.6, -0.22, 0]],
      0,
    );
    const right = build(
      1,
      [[0.1, 0.34, 0.04, -0.14, -0.01], [0.38, 0.4, 0.02, 0.1, 0], [0.68, 0.4, 0.07, 0.2, -0.02], [0.94, 0.3, -0.02, 0.34, -0.07]],
      [[0.84, 0.42, -0.24, 0.42, -0.05], [0.86, 0.42, -0.57, 0.36, -0.05]],
      [[0.14, 0.38, -0.2, -0.3, -0.01], [0.1, 0.38, -0.55, -0.21, 0]],
      2,
    );
    const rim = [[0.9, 0.1], [1.06, 0.4], [1.12, 0.72], [1.12, 1.04], [1.12, 1.34], [1.15, 1.56]];
    const nape = flow(shape, 1, flipped(rim), rim).panel(FINE_ENDS.map((u, i) => [u, 0.17, [0, 0.06, 0.02, 0.09][i % 4], (u - 0.5) * 0.3, -0.02]), { hold: 0.68, from: 0.66, run: [0.1, 0.4], keep: 1, count: 5 });
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...nape.locks],
      backLines: nape.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines],
      rims: [...left.rims, ...right.rims],
      fly: [strand(1.22, 0.9, 1.5, 1.08, 0.16), strand(-1.12, 1.16, -1.42, 1.36, -0.16)],
    };
  },
  // 긴 머리. 곧게 내려와 어깨 앞과 뒤로 나뉜다.
  long: ({ shape, strand }) => {
    const inner = [[0.7, 0.1], [0.86, 0.27], [0.92, 0.46], [0.86, 0.67], [0.77, 0.87], [0.65, 1.08], [0.56, 1.29], [0.53, 1.5], [0.53, 1.71], [0.56, 1.9]];
    const outer = [[0.94, 0.08], [1.09, 0.22], [1.18, 0.43], [1.21, 0.65], [1.17, 0.87], [1.05, 1.08], [0.96, 1.29], [0.92, 1.5], [0.92, 1.71], [0.9, 1.9]];
    const [l, r] = [flow(shape, -1, inner, outer), flow(shape, 1, inner, outer)];
    const sleek = { hold: 0.72, run: [0.14, 0.46] };
    const left = l.panel([[0.15, 0.44, -0.02, 0.03, 0], [0.42, 0.48, 0.07, -0.03, 0], [0.7, 0.46, 0.02, -0.06, 0], [0.91, 0.32, -0.09, -0.06, 0]], sleek);
    const right = r.panel([[0.15, 0.44, 0.01, 0.02, 0], [0.42, 0.48, 0.03, -0.03, 0], [0.69, 0.46, 0.08, -0.06, 0], [0.91, 0.32, -0.06, -0.07, 0]], { ...sleek, seed: 2 });
    const rim = [[0.9, 0.1], [1.04, 0.4], [1.12, 0.7], [1.19, 1.0], [1.22, 1.3], [1.21, 1.6], [1.15, 1.9]];
    const nape = flow(shape, 1, flipped(rim), rim).panel(FINE_ENDS.map((u, i) => [u, 0.16, [-0.04, 0.07, 0.01, 0.1, -0.01][i % 5], (0.5 - u) * 0.14, 0]), { hold: 0.7, run: [0.12, 0.5], fray: 1.1, keep: 2, count: 5 });
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...nape.locks],
      backLines: nape.lines,
      drape: [...left.locks, ...right.locks],
      strands: [...left.lines, ...right.lines, l.line(0.4, 0.2, 0.5), l.line(0.75, 0.16, 0.6), r.line(0.3, 0.22, 0.56), r.line(0.66, 0.16, 0.48)],
      fly: [strand(-1.22, 0.9, -1.38, 1.5, -0.05), strand(1.24, 1.2, 1.36, 1.7, 0.06)],
    };
  },
};
