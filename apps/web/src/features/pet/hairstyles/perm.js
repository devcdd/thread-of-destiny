// 펌 머리. 앞머리 asperm(애즈펌), curly(곱슬)와 뒷머리 wavy(웨이브), glam(글램펌). 도구와 좌표는 ../hairTools.js를 본다.

// x의 1과 y의 RATIO가 같은 길이다. 휘는 모양은 y를 RATIO로 나눠 눌리지 않은 좌표에서 셈한다
const RATIO = 0.45;
const STEP = 0.04;
const r3 = v => Math.round(v * 1000) / 1000;
const put = ([x, y]) => `${r3(x)} ${r3(y * RATIO)}`;
const clamp = (v, lo = 0, hi = 1) => Math.min(Math.max(v, lo), hi);
const lerp = (p, q, k) => p + (q - p) * k;
const ease = k => k * k * (3 - 2 * k);

/** 같은 간격으로 적은 값을 부드럽게 이은 것에서 t 자리의 값 */
const blend = (values, t) => {
  if (values.length === 1) return values[0];
  const s = clamp(t) * (values.length - 1);
  const i = Math.min(Math.floor(s), values.length - 2);
  return lerp(values[i], values[i + 1], ease(s - i));
};

const curveThrough = pts =>
  pts
    .slice(1)
    .map((p2, i) => {
      const p1 = pts[i];
      const p0 = pts[i - 1] ?? p1;
      const p3 = pts[i + 2] ?? p2;
      return `C${put([0, 1].map(k => p1[k] + (p2[k] - p0[k]) / 6))} ${put([0, 1].map(k => p2[k] - (p3[k] - p1[k]) / 6))} ${put(p2)}`;
    })
    .join(" ");
/** 촘촘한 점에서 every에 하나꼴로 고르게 남긴다. 양 끝은 지킨다. 점이 많으면 canvas 2D가 느려진다 */
const thin = (pts, every = 4) => {
  const count = Math.max(1, Math.round((pts.length - 1) / every));
  return Array.from({ length: count + 1 }, (_, i) => pts[Math.round((i * (pts.length - 1)) / count)]);
};
const openPath = pts => {
  const few = thin(pts);
  return `M${put(few[0])} ${curveThrough(few)}`;
};

/** 적은 점을 차례로 지나는 등뼈. 점은 머리 좌표로 적는다 */
const through = points => {
  const p = points.map(([x, y]) => [x, y / RATIO]);
  const out = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [b, c] = [p[i], p[i + 1]];
    const a = p[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const d = p[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / STEP));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return out;
};
/** 시작점에서 방향을 바꿔 가며 나아가는 등뼈. headingAt은 지나온 비율을 받아 방향을 도로 돌려준다. 0이 오른쪽, 90이 아래다 */
const march = ([x, y], length, headingAt) => {
  const n = Math.ceil(length / STEP);
  const out = [[x, y / RATIO]];
  for (let i = 0; i < n; i++) {
    const rad = (headingAt((i + 0.5) / n) * Math.PI) / 180;
    const [px, py] = out[i];
    out.push([px + (Math.cos(rad) * length) / n, py + (Math.sin(rad) * length) / n]);
  }
  return out;
};
/** 한 방향으로 말리거나 S자로 휘는 다발의 등뼈 */
const curl = (from, length, headings) => march(from, length, t => blend(headings, t));
/**
 * 물결치며 내려가다 끝이 말리는 다발의 등뼈. mean은 흘러가는 방향, sway는 좌우로 흔들리는 각도를 뿌리에서 끝까지 적은 것이다.
 * hook은 끝에서 더 도는 각도고 hookFrom부터 돈다
 */
const wave = (from, length, { mean, sway, period, phase = 0, hook = 0, hookFrom = 0.8 }) =>
  march(from, length, t => blend(mean, t) + blend(sway, t) * Math.sin(((t * length) / period + phase) * Math.PI * 2) * (1 - ease(clamp((t - hookFrom) / (1 - hookFrom)))) + hook * clamp((t - hookFrom) / (1 - hookFrom)) ** 1.15);

/** 등뼈의 자리마다 지나온 비율과 직각 방향. normal은 가는 방향의 왼쪽이라 내려가는 다발에서는 화면 오른쪽이다 */
const measure = spine => {
  let run = 0;
  const out = spine.map((p, i) => {
    const [q, r] = [spine[Math.max(i - 1, 0)], spine[Math.min(i + 1, spine.length - 1)]];
    const len = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
    if (i) run += Math.hypot(p[0] - spine[i - 1][0], p[1] - spine[i - 1][1]);
    return { p, normal: [(r[1] - q[1]) / len, -(r[0] - q[0]) / len], run };
  });
  return out.map(o => ({ ...o, t: o.run / run }));
};
/** 적은 점을 지나는 길을 따라 물결치는 등뼈. amp는 머리 반폭 단위고 뿌리에서 끝으로 갈수록 커진다 */
const ripple = (points, amp, turns, phase = 0) =>
  measure(through(points)).map(o => aside(o, amp * (0.4 + 0.6 * o.t) * (1 - clamp((o.t - 0.9) / 0.1) * 0.5) * Math.sin((turns * o.t + phase) * Math.PI * 2)));
const aside = (o, off) => [o.p[0] + o.normal[0] * off, o.p[1] + o.normal[1] * off];

/**
 * 리본 같은 다발 하나. 폭이 root에서 불어나 belly부터 끝까지 가늘게 모인다.
 * forks는 끝에서 갈라지는 가는 갈래로 [벌어지는 쪽과 거리, 끝나는 자리, 폭]이고, 갈래는 다발 아래에 깔린다.
 * lines는 안에 긋는 결로 [가운데에서 벌어진 정도(-1에서 1), 시작, 끝]이고, shine은 마루에 놓는 윤기로 [시작, 끝, 굵기]다.
 * rim은 윤곽을 긋기 시작하는 자리다
 */
const ribbon = (spine, width, { root = 0.5, belly = 0.45, sharp = 1.5, forks = [], lines = [], shine = [], rim = 0.12 } = {}) => {
  const walk = measure(spine);
  const half = t => (width / 2) * (t < belly ? lerp(root, 1, Math.sin((t / belly) * (Math.PI / 2))) : 1 - ((t - belly) / (1 - belly)) ** sharp);
  const piece = (path, halfAt, from, inner = [], glints = []) => {
    const left = path.map(o => aside(o, halfAt(o.t)));
    const right = path.map(o => aside(o, -halfAt(o.t)));
    const poly = [...left, ...[...right].reverse()];
    return { path, halfAt, left, right, poly, from, inner, glints, box: [0, 1].flatMap(k => [Math.min(...poly.map(p => p[k])), Math.max(...poly.map(p => p[k]))]) };
  };
  const split = forks.map(([off, end, thick = 0.42]) => {
    const start = Math.max(0.2, end - 0.5);
    const part = walk.filter(o => o.t >= start && o.t <= end);
    const moved = measure(part.map(o => aside(o, off * ((o.t - start) / (end - start)) ** 1.6)));
    return piece(moved, t => ((width * thick) / 2) * (1 - clamp((t - 0.3) / 0.7) ** 1.4), 0.1);
  });
  return [...split, piece(walk, half, rim, lines, shine)];
};
/** 점으로 적은 둥근 덩어리. 다발의 뿌리와 틈을 메운다 */
const mass = points => {
  const closed = [...points, points[0], points[1]];
  const poly = through([points.at(-1), ...closed]).slice(1);
  return { poly, solid: true, box: [0, 1].flatMap(k => [Math.min(...poly.map(p => p[k])), Math.max(...poly.map(p => p[k]))]) };
};

const inside = ([x, y], { poly, box }) => {
  if (x < box[0] || x > box[1] || y < box[2] || y > box[3]) return false;
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i], poly[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
/**
 * 아래에서 위로 쌓은 다발을 path로 바꾼다. 다발의 윤곽은 다른 머리와 겹친 데에서만 긋고, 위에 놓인 다발에 가리는 데는 지운다.
 * 그래서 다발이 겹치는 곳의 윤곽이 그대로 결이 된다. skip은 선을 긋지 않을 자리를 고르는 함수다
 */
const stack = (shape, pieces, { skip = () => false } = {}) => {
  const runs = (pts, level, keep) => {
    const above = pieces.slice(level + 1);
    const out = [[]];
    pts.forEach((p, i) => {
      if (keep(p, i) && !skip([p[0], p[1] * RATIO]) && !above.some(piece => inside(p, piece))) out.at(-1).push(p);
      else if (out.at(-1).length) out.push([]);
    });
    // 좁은 틈으로 보이는 토막은 얼룩처럼 보여서 뺀다
    return out.filter(run => run.length > 7).map(run => shape(openPath(run)));
  };
  const bodies = pieces.map(({ poly, solid, left, right }) =>
    shape(solid ? `${openPath(poly)} Z` : `M${put(left[0])} ${curveThrough(thin(left))} ${curveThrough([left.at(-1), ...thin([...right].reverse()).slice(1)])} Z`),
  );
  const rims = pieces.flatMap((piece, level) =>
    piece.solid
      ? []
      : [1, -1].flatMap(side =>
          runs(side > 0 ? piece.left : piece.right, level, (_, i) => {
            const o = piece.path[i];
            // 바깥 윤곽은 이미 그려지니, 살짝 밖이 다른 머리일 때만 긋는다
            return o.t >= piece.from && pieces.some((other, n) => n !== level && inside(aside(o, side * (piece.halfAt(o.t) + 0.015)), other));
          }),
        ),
  );
  const strands = pieces.flatMap((piece, level) =>
    (piece.inner ?? []).flatMap(([off, from, to]) =>
      runs(piece.path.map(o => aside(o, piece.halfAt(o.t) * off)), level, (_, i) => piece.path[i].t >= from && piece.path[i].t <= to),
    ),
  );
  // 붓자국은 짧은 토막을 이어 양 끝을 가늘게 한다
  const shine = pieces.flatMap((piece, level) =>
    (piece.glints ?? []).flatMap(([from, to, width]) => {
      const part = piece.path.filter(o => o.t >= from && o.t <= to);
      return part.slice(1).flatMap((o, i) => {
        if (pieces.slice(level + 1).some(other => inside(o.p, other))) return [];
        const [p, q, t] = [part[i].p, o.p, (i + 0.5) / (part.length - 1)];
        return [[r3(p[0]), r3(p[1] * RATIO), r3(q[0]), r3(q[1] * RATIO), r3(width * Math.sin(Math.PI * clamp(t, 0.03, 0.97)) ** 0.7)]];
      });
    }),
  );
  return { bodies, rims, strands, shine };
};

const line = (shape, spine) => shape(openPath(spine));
const flip = sx => spine => spine.map(([x, y]) => [x * sx, y]);

const NAPE = "M-1.06 0.30 C-1.18 0.02 -0.62 -0.13 0 -0.13 C0.62 -0.13 1.18 0.02 1.06 0.30 C1.1 0.45 1.08 0.6 1.0 0.72 L-1.0 0.72 C-1.08 0.6 -1.1 0.45 -1.06 0.30 Z";
// 옷깃 안쪽으로 등 뒤 다발의 틈이 비치지 않게 목 뒤를 채운다
const NECK = "M-0.62 0.6 L0.62 0.6 C0.64 0.9 0.6 1.1 0.5 1.3 L-0.5 1.3 C-0.6 1.1 -0.64 0.9 -0.62 0.6 Z";

/** 앞머리가 덮는 자리. 뒷머리 다발의 윤곽을 여기까지 올리면 앞머리의 결과 엇갈린다 */
const underBangs = ([x, y]) => y < 0.36 + Math.max(0, 1.02 - Math.abs(x)) * 0.5;

const fronts = {
  // 애즈펌. 오른쪽으로 비낀 가르마에서 굵은 다발이 부풀어 올랐다가 S자로 휘며 내려와 끝이 밖으로 말린다.
  asperm: ({ shape }) => {
    const s = {
      // 귀 앞
      burnL: ripple([[-0.86, 0.2], [-1.03, 0.36], [-1.03, 0.5], [-1.06, 0.68]], 0.07, 1, 0.5),
      burnR: ripple([[0.86, 0.2], [1.02, 0.36], [1.02, 0.5], [1.04, 0.65]], 0.07, 1),
      // 정수리에서 옆으로 넘어가는 다발
      topR: ripple([[0.1, -0.18], [0.56, -0.2], [0.94, -0.08], [1.13, 0.08], [1.18, 0.2], [1.32, 0.32]], 0.085, 1.9, 0.35),
      topL: ripple([[0.66, -0.13], [0.26, -0.215], [-0.26, -0.225], [-0.74, -0.18], [-1.08, -0.04], [-1.2, 0.12], [-1.35, 0.25]], 0.08, 2.3, 0.2),
      backL: ripple([[-0.5, -0.1], [-0.86, -0.04], [-1.08, 0.12], [-1.15, 0.27], [-1.29, 0.42]], 0.08, 1.4, 0.3),
      sideL: ripple([[0.34, -0.13], [-0.1, -0.15], [-0.58, -0.07], [-0.96, 0.1], [-1.08, 0.29], [-1.07, 0.43], [-1.19, 0.57]], 0.1, 2.1, 0.45),
      sideR: ripple([[0.24, -0.12], [0.62, -0.08], [0.96, 0.08], [1.09, 0.27], [1.07, 0.42], [1.17, 0.55]], 0.1, 1.9, 0.05),
      // 이마로 내려오는 다발
      farL: ripple([[0.26, -0.11], [-0.24, -0.05], [-0.66, 0.1], [-0.83, 0.28], [-0.8, 0.43], [-0.88, 0.57]], 0.08, 1.7, 0.1),
      midL: ripple([[0.26, -0.1], [-0.1, -0.02], [-0.42, 0.13], [-0.54, 0.29], [-0.5, 0.42], [-0.56, 0.53]], 0.085, 1.6, 0.5),
      nearL: ripple([[0.26, -0.1], [0.06, 0.0], [-0.14, 0.14], [-0.2, 0.29], [-0.12, 0.43], [-0.16, 0.57]], 0.085, 1.5, 0.05),
      farR: ripple([[0.26, -0.1], [0.56, 0.0], [0.78, 0.15], [0.84, 0.31], [0.78, 0.44], [0.88, 0.57]], 0.08, 1.5, 0.45),
      nearR: ripple([[0.26, -0.1], [0.44, 0.02], [0.57, 0.16], [0.58, 0.29], [0.48, 0.4], [0.53, 0.52]], 0.08, 1.5, 0.95),
      wisp: ripple([[0.2, 0.02], [0.16, 0.18], [0.2, 0.3], [0.13, 0.43]], 0.06, 1.1, 0.2),
    };
    const cap = mass([[-1.08, 0.38], [-1.14, 0.18], [-1.0, -0.03], [-0.68, -0.19], [-0.1, -0.25], [0.4, -0.235], [0.86, -0.11], [1.1, 0.1], [1.1, 0.36], [0.96, 0.4], [0.76, 0.24], [0.24, 0.06], [-0.4, 0.18], [-0.94, 0.4]]);
    const art = stack(shape, [
      cap,
      ...ribbon(s.burnL, 0.3, { forks: [[0.12, 0.92]] }),
      ...ribbon(s.burnR, 0.3, { forks: [[-0.12, 0.9]] }),
      ...ribbon(s.backL, 0.4, { belly: 0.5, forks: [[0.15, 0.93, 0.34]], lines: [[0.2, 0.3, 0.8]] }),
      ...ribbon(s.topR, 0.42, { belly: 0.5, forks: [[-0.15, 0.94, 0.34], [0.14, 0.86, 0.3]], lines: [[-0.3, 0.3, 0.8]] }),
      ...ribbon(s.topL, 0.44, { belly: 0.5, forks: [[0.16, 0.95, 0.34], [-0.15, 0.88, 0.3]], lines: [[0.3, 0.3, 0.82], [-0.35, 0.2, 0.6]] }),
      ...ribbon(s.sideR, 0.4, { forks: [[-0.15, 0.95, 0.34], [0.14, 0.89, 0.3]], lines: [[-0.2, 0.3, 0.8]], shine: [[0.34, 0.54, 0.036]] }),
      ...ribbon(s.sideL, 0.42, { forks: [[0.15, 0.94, 0.34], [-0.15, 0.89, 0.3]], lines: [[0.2, 0.28, 0.8]], shine: [[0.34, 0.52, 0.042]] }),
      ...ribbon(s.farR, 0.36, { forks: [[-0.14, 0.93, 0.36]], lines: [[-0.05, 0.3, 0.78]], shine: [[0.34, 0.52, 0.036]] }),
      ...ribbon(s.farL, 0.38, { forks: [[0.14, 0.93, 0.36], [-0.13, 0.88, 0.3]], lines: [[0.05, 0.34, 0.84]], shine: [[0.3, 0.5, 0.038]] }),
      ...ribbon(s.wisp, 0.1, { rim: 0.4 }),
      ...ribbon(s.nearR, 0.34, { forks: [[-0.13, 0.92, 0.36], [0.13, 0.88, 0.3]], lines: [[0, 0.3, 0.8]] }),
      ...ribbon(s.midL, 0.36, { forks: [[0.13, 0.92, 0.36], [-0.12, 0.87, 0.3]], lines: [[0.1, 0.3, 0.72]], shine: [[0.32, 0.54, 0.032]] }),
      ...ribbon(s.nearL, 0.34, { forks: [[-0.13, 0.9, 0.36], [0.12, 0.86, 0.3]], lines: [[0.1, 0.34, 0.8]] }),
    ]);
    return {
      front: art.bodies,
      rims: art.rims,
      strands: art.strands,
      fly: [line(shape, through([[-0.12, -0.28], [-0.3, -0.35], [-0.48, -0.325]])), line(shape, through([[0.66, -0.2], [0.82, -0.255], [0.96, -0.215]]))],
      shine: art.shine,
    };
  },
  // 곱슬. 짧게 말린 C자 다발이 정수리에서 아래로 기와처럼 층층이 겹친다.
  curly: ({ shape }) => {
    const lock = (x, y, headings, length, width) => ({ spine: curl([x, y], length, headings), width });
    const outer = [
      lock(-1.02, 0.3, [120, 105, 60, -50], 0.78, 0.3),
      lock(1.0, 0.3, [70, 95, 60, -70], 0.95, 0.3),
      lock(-0.98, 0.16, [140, 95, 130, 265], 1.2, 0.34),
      lock(0.98, 0.14, [20, 60, 110, 225], 1.05, 0.36),
      lock(-0.86, 0.04, [180, 125, 50, -50], 1.2, 0.4),
      lock(0.86, 0.02, [5, 50, 125, 235], 1.05, 0.38),
      lock(-0.66, -0.07, [205, 150, 80, -30], 1.1, 0.4),
      lock(0.66, -0.09, [-25, 30, 110, 225], 1.2, 0.4),
      lock(0.3, -0.14, [-60, 0, 85, 200], 1.05, 0.4),
      lock(-0.24, -0.13, [220, 170, 100, -10], 1.1, 0.4),
      lock(0.16, -0.15, [235, 190, 120, 20], 1.0, 0.4),
    ];
    const brow = [
      lock(0.74, 0.12, [60, 90, 150, 245], 0.95, 0.34),
      lock(-0.74, 0.14, [110, 80, 20, -80], 1.05, 0.34),
      lock(0.42, 0.1, [95, 75, 20, -80], 1.2, 0.36),
      lock(-0.4, 0.08, [70, 105, 165, 265], 1.15, 0.36),
      lock(-0.16, 0.1, [110, 90, 30, -80], 1.3, 0.34),
      lock(0.1, 0.06, [80, 100, 165, 260], 0.95, 0.32),
    ];
    const middle = [
      lock(0.5, -0.03, [5, 55, 125, 225], 1.0, 0.36),
      lock(-0.44, -0.03, [175, 125, 60, -40], 1.0, 0.36),
      lock(0.14, -0.06, [60, 90, 150, 245], 0.95, 0.34),
      lock(0.04, -0.1, [190, 140, 65, -40], 0.95, 0.34),
    ];
    const all = [...outer, ...brow, ...middle];
    // 정수리 둘레에 놓인 다발에만 윤기를 준다
    const glints = [4, 7, 8, 9, 17, 18, 19, 20];
    const cap = mass([[-1.06, 0.36], [-1.16, 0.16], [-1.0, -0.06], [-0.6, -0.2], [0, -0.25], [0.6, -0.21], [1.02, -0.06], [1.16, 0.16], [1.06, 0.36], [0.84, 0.32], [0.4, 0.3], [0, 0.32], [-0.4, 0.3], [-0.84, 0.32]]);
    const art = stack(shape, [cap, ...all.flatMap(({ spine, width }, i) => ribbon(spine, width, { root: 0.3, belly: 0.42, sharp: 1.7, rim: 0.1, lines: [[i % 2 ? 0.2 : -0.2, 0.28, 0.62]], shine: glints.includes(i) ? [[0.18, 0.5, 0.036]] : [] }))]);
    return {
      front: art.bodies,
      rims: art.rims,
      strands: art.strands,
      fly: [line(shape, curl([-0.74, -0.18], 0.42, [215, 250, 360, 470])), line(shape, curl([0.92, -0.14], 0.44, [-50, -10, 90, 200]))],
      shine: art.shine,
    };
  },
};

const backs = {
  // 웨이브. 굵기와 물결이 다른 리본 다발이 서로 엇갈리며 길게 내려오고 끝이 안팎으로 말린다.
  wavy: ({ shape }) => {
    const side = (sx, d) => {
      const at = flip(sx);
      const s = {
        // 다발 사이 틈으로 옷이 비치지 않게 아래에 까는 덩어리. 다발의 바깥 윤곽보다 안쪽에 두어 실루엣은 그대로다
        under: at([[0.84, 0.3], [1.18, 0.34], [1.3, 0.62], [1.22, 0.95], [1.3, 1.25], [1.27, 1.5], [1.08, 1.66], [0.9, 1.69], [0.74, 1.62], [0.78, 1.46], [0.74, 1.2], [0.78, 0.9], [0.9, 0.6]]),
        outer: at(wave([0.74, 0.06], 4.15 + d * 2, { mean: [60, 78, 84, 94, 98], sway: [0, 20, 44, 46, 44], period: 1.35, phase: 0.5 + d, hook: -100, hookFrom: 0.82 })),
        mid: at(wave([0.84, 0.14], 4.2 - d, { mean: [76, 86, 92, 96, 94], sway: [0, 20, 44, 46, 42], period: 1.28, phase: 0.18 + d, hook: 110, hookFrom: 0.84 })),
        inner: at(wave([0.98, 0.24], 3.75 + d, { mean: [90, 97, 99, 92], sway: [0, 28, 44, 42], period: 1.22, phase: 0.62 - d, hook: -95, hookFrom: 0.82 })),
        cross: at(wave([0.96, 0.3], 3.35 + d * 2, { mean: [82, 86, 92, 90], sway: [0, 38, 48, 44], period: 1.18, phase: 0.95, hook: 85, hookFrom: 0.82 })),
      };
      return {
        s,
        pieces: [
          mass(s.under),
          ...ribbon(s.outer, 0.46, { root: 0.6, belly: 0.5, sharp: 1.7, rim: 0.2, forks: [[sx * 0.17, 0.95, 0.34], [sx * -0.16, 0.9, 0.3]], lines: [[sx * 0.3, 0.3, 0.72], [sx * -0.3, 0.5, 0.86]], shine: [[0.3, 0.44, 0.032]] }),
          ...ribbon(s.inner, 0.36, { root: 0.3, belly: 0.5, sharp: 1.7, rim: 0.16, forks: [[sx * -0.16, 0.92, 0.36]], lines: [[sx * 0.1, 0.36, 0.8]], shine: [[0.5, 0.64, 0.03]] }),
          ...ribbon(s.mid, 0.44, { root: 0.6, belly: 0.5, sharp: 1.7, rim: 0.2, forks: [[sx * -0.16, 0.94, 0.34]], lines: [[sx * 0.3, 0.26, 0.6], [sx * -0.25, 0.45, 0.84]], shine: [[0.3, 0.42, 0.03], [0.58, 0.7, 0.034]] }),
          ...ribbon(s.cross, 0.2, { root: 0.3, belly: 0.5, sharp: 1.5, rim: 0.2 }),
        ],
      };
    };
    const [l, r] = [side(-1, 0.13), side(1, 0)];
    const nape = [-1, 1].flatMap(sx =>
      [
        [1.0, 0.4, 3.45, 84, 0.3, -110],
        [0.78, 0.45, 3.4, 88, 0.7, 95],
        [0.5, 0.5, 2.9, 86, 0.1, -80],
        [0.2, 0.5, 2.5, 88, 0.55, 80],
      ].flatMap(([x, y, len, mean, phase, hook], i) =>
        ribbon(flip(sx)(wave([x, y], len + (sx > 0 ? 0.08 : 0) * (i % 2 ? -1 : 1), { mean: [mean], sway: [10, 42, 42], period: 1.25, phase, hook, hookFrom: 0.8 })), 0.5, { root: 0.8, belly: 0.5, sharp: 1.7, forks: [[sx * 0.16, 0.93, 0.34], [sx * -0.16, 0.89, 0.34]], lines: [[0.1, 0.3, 0.8]] }),
      ),
    );
    const [front, back] = [stack(shape, [...l.pieces, ...r.pieces], { skip: underBangs }), stack(shape, nape)];
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...back.bodies],
      backLines: [...back.rims, ...back.strands],
      drape: front.bodies,
      rims: front.rims,
      strands: front.strands,
      shine: front.shine,
    };
  },
  // 글램펌. 볼까지는 곧게 내려오다가 굵은 컬이 져서 옆으로 부풀고 끝이 동그랗게 말린다.
  glam: ({ shape }) => {
    const side = (sx, d, { midTurn, innerTurn, innerLength }) => {
      const at = flip(sx);
      const s = {
        under: at([[0.86, 0.34], [1.2, 0.36], [1.34, 0.65], [1.26, 0.9], [1.32, 1.2], [1.22, 1.44], [1.0, 1.44], [0.86, 1.47], [0.66, 1.43], [0.68, 1.26], [0.8, 1.05], [0.86, 0.8], [0.9, 0.6]]),
        outer: at(wave([0.74, 0.06], 3.95 + d, { mean: [60, 76, 76, 92, 98], sway: [0, 0, 44, 66, 64], period: 1.5, phase: 0.42 + d, hook: 200, hookFrom: 0.76 })),
        mid: at(wave([0.84, 0.14], 4.6 - d, { mean: [76, 84, 88, 97, 97], sway: [0, 0, 46, 62, 52], period: 1.42, phase: 0.2 + d, hook: midTurn, hookFrom: 0.79 })),
        inner: at(wave([0.98, 0.24], innerLength, { mean: [90, 98, 96, 90], sway: [0, 8, 56, 56], period: 1.36, phase: 0.6 - d, hook: innerTurn, hookFrom: 0.71 })),
        cross: at(wave([0.98, 0.34], 2.7 - d, { mean: [78, 78, 84, 88], sway: [0, 16, 60, 60], period: 1.4, phase: 0.85, hook: 60, hookFrom: 0.78 })),
      };
      return {
        s,
        pieces: [
          mass(s.under),
          ...ribbon(s.outer, 0.48, { root: 0.6, belly: 0.55, sharp: 1.8, rim: 0.2, forks: [[sx * 0.15, 0.95, 0.34], [sx * -0.14, 0.88, 0.3]], lines: [[sx * 0.3, 0.3, 0.76], [sx * -0.3, 0.5, 0.88]], shine: [[0.4, 0.56, 0.038]] }),
          ...ribbon(s.inner, 0.36, { root: 0.3, belly: 0.55, sharp: 1.8, rim: 0.16, forks: [[sx * 0.19, 0.9, 0.36], [sx * 0.1, 0.95, 0.3]], lines: [[sx * 0.1, 0.36, 0.82]], shine: [[0.56, 0.7, 0.03]] }),
          ...ribbon(s.cross, 0.24, { root: 0.3, belly: 0.5, sharp: 1.6, rim: 0.25 }),
          ...ribbon(s.mid, 0.44, { root: 0.6, belly: 0.5, sharp: 1.6, rim: 0.2, forks: [[sx * -0.2, 0.9, 0.36], [sx * -0.1, 0.95, 0.3]], lines: [[sx * 0.3, 0.26, 0.66], [sx * -0.25, 0.45, 0.86]], shine: [[0.56, 0.7, 0.038]] }),
        ],
      };
    };
    const [l, r] = [side(-1, 0.06, { midTurn: -205, innerTurn: 250, innerLength: 3.95 }), side(1, 0, { midTurn: -250, innerTurn: 215, innerLength: 3.6 })];
    const nape = [-1, 1].flatMap(sx =>
      [
        [1.04, 0.4, 3.95, 82, 0.35, -200],
        [0.78, 0.45, 3.7, 88, 0.7, 190],
        [0.46, 0.5, 2.7, 86, 0.1, 160],
        [0.18, 0.5, 2.2, 88, 0.55, -150],
      ].flatMap(([x, y, len, mean, phase, hook], i) =>
        ribbon(flip(sx)(wave([x, y], len + (sx > 0 ? 0.08 : 0) * (i % 2 ? -1 : 1), { mean: [mean], sway: [10, 52, 56], period: 1.35, phase, hook, hookFrom: 0.76 })), 0.6, { root: 0.8, belly: 0.5, sharp: 1.8, forks: [[sx * 0.15, 0.93, 0.34]], lines: [[0.1, 0.3, 0.8]] }),
      ),
    );
    const [front, back] = [stack(shape, [...l.pieces, ...r.pieces], { skip: underBangs }), stack(shape, nape)];
    return {
      hidesEars: true,
      back: [shape(NAPE), shape(NECK), ...back.bodies],
      backLines: [...back.rims, ...back.strands],
      drape: front.bodies,
      rims: front.rims,
      strands: front.strands,
      shine: front.shine,
    };
  },
};

export default { fronts, backs };
