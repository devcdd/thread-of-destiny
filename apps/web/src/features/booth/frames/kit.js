// 프레임을 그리는 공용 도구. DOM을 쓰지 않고 문자열만 만든다.

export const LAYOUTS = {
  s4: { label: "4컷 세로", w: 600, h: 1800, cols: 1, rows: 4 },
  q4: { label: "4컷", w: 1200, h: 1800, cols: 2, rows: 2 },
  g6: { label: "6컷", w: 1200, h: 1800, cols: 2, rows: 3 },
  g9: { label: "9컷", w: 1200, h: 1800, cols: 3, rows: 3 },
};

export const n = v => +v.toFixed(1);

/** 받침이 있으면 a, 없으면 b를 붙인다. 한글이 아닌 글자로 끝나면 받침이 없는 쪽을 쓴다 */
export const josa = (word, a, b) => {
  const code = String(word).charCodeAt(String(word).length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 ? a : b);
};
export const times = (k, fn) => Array.from({ length: k }, (_, i) => fn(i));
export const esc = s => String(s).replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);

/** 같은 씨앗이면 늘 같은 순서로 나오는 난수. 다시 그려도 무늬가 바뀌지 않는다 */
export const rng = seed => {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.to = (lo, hi) => lo + next() * (hi - lo);
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
};

export const P = (d, fill, more = "") => '<path d="' + d + '" fill="' + fill + '" ' + more + "/>";
export const L = (d, stroke, w, more = "") => '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" ' + more + "/>";
export const C = (x, y, r, fill, more = "") => '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '" fill="' + fill + '" ' + more + "/>";
export const E = (x, y, rx, ry, fill, more = "") => '<ellipse cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(rx) + '" ry="' + n(ry) + '" fill="' + fill + '" ' + more + "/>";
export const B = (x, y, w, h, fill, more = "") => '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" fill="' + fill + '" ' + more + "/>";
export const G = (inner, more = "") => "<g " + more + ">" + inner + "</g>";
export const at = (x, y, s, r, inner, more = "") => '<g transform="translate(' + n(x) + " " + n(y) + ") rotate(" + n(r) + ") scale(" + s + ')" ' + more + ">" + inner + "</g>";
export const use = (id, x, y, s = 1, r = 0, more = "") => '<use href="#' + id + '" transform="translate(' + n(x) + " " + n(y) + ") rotate(" + n(r) + ") scale(" + s + ')" ' + more + "/>";
export const tile = (id, w, h, inner, more = "") => '<pattern id="' + id + '" width="' + w + '" height="' + h + '" patternUnits="userSpaceOnUse" ' + more + ">" + inner + "</pattern>";
export const lin = (id, stops, more = 'x1="0" y1="0" x2="0" y2="1"') => '<linearGradient id="' + id + '" ' + more + ">" + stops.map(([o, c, a]) => '<stop offset="' + o + '" stop-color="' + c + '"' + (a === undefined ? "" : ' stop-opacity="' + a + '"') + "/>").join("") + "</linearGradient>";
export const rad = (id, stops, more = "") => '<radialGradient id="' + id + '" ' + more + ">" + stops.map(([o, c, a]) => '<stop offset="' + o + '" stop-color="' + c + '"' + (a === undefined ? "" : ' stop-opacity="' + a + '"') + "/>").join("") + "</radialGradient>";

/** 가진 굵기 가운데 CSS가 고르는 순서대로 하나를 고른다. 저장본에 넣는 굵기를 화면이 그린 굵기와 맞추려고 쓴다 */
export const matchWeight = (weights, want) => {
  if (!weights.length || weights.includes(want)) return want;
  const up = weights.filter(w => w > want).sort((a, b) => a - b), down = weights.filter(w => w < want).sort((a, b) => b - a);
  if (want >= 400 && want <= 500) return up.find(w => w <= 500) ?? down[0] ?? up[0];
  return want < 400 ? down[0] ?? up[0] : up[0] ?? down[0];
};

const LATIN = /[\x20-\x7e]/;

/** 같은 크기에서 보이는 글자 크기. 고운바탕을 1로 둔다. 글꼴을 바꾸면 프레임 글꼴과의 비율만큼 크기를 바꿔서, 작게 그려지는 손글씨를 골라도 줄 크기가 비슷하다 */
const FACE_SCALE = {
  "Nanum Pen Script": 1.4, Gaegu: 1.2, "Hi Melody": 1.2, "Pinyon Script": 1.3, "Great Vibes": 1.3, Caveat: 1.15, "Instrument Serif": 1.1, "Cormorant Garamond": 1.12, Italiana: 1.05,
  "Gasoek One": 0.9, Shrikhand: 0.9, "Bagel Fat One": 0.92, "Black Han Sans": 0.95, "Do Hyeon": 1.05, "Pretendard Variable": 0.94, Gabarito: 0.95,
};
/** 영문 한 글자의 폭(글자 크기 대비). 고른 글꼴로 줄 길이를 어림할 때만 쓴다 */
const FACE_LATIN = {
  "Courier Prime": 0.6, Shrikhand: 0.62, "Playfair Display": 0.55, "DM Serif Display": 0.55, "Bodoni Moda": 0.56, "Cormorant Garamond": 0.48, "Instrument Serif": 0.46, Italiana: 0.52,
  "Great Vibes": 0.42, "Pinyon Script": 0.5, Caveat: 0.46, Gabarito: 0.58, "Pretendard Variable": 0.58, "Gasoek One": 0.62, Galmuri11: 0.6,
};
const scaleOf = family => FACE_SCALE[family] ?? 1;

/**
 * 글자 한 줄. max를 주면 넘칠 때 글자를 줄인다.
 * font에 c.font()가 준 것을 넘기면 사용자 글로 표시해 두고, 고른 글꼴이 있으면 영문과 숫자는 en, 한글은 ko로 그리며 없는 굵기를 흉내 내 두껍게 칠하지 않는다
 */
export const T = (x, y, s, { size = 40, font = "Gowun Batang", fill = "#222", anchor = "middle", weight = 400, ls = 0, rot = 0, max = 0, more = "" } = {}) => {
  if (s === "" || s === undefined || s === null) return "";
  const chars = [...String(s)], picked = typeof font === "object" ? font : null, custom = picked?.custom;
  const latin = chars.filter(ch => LATIN.test(ch)).length;
  // 글꼴마다 같은 크기에서 보이는 글자 크기가 달라서, 그 줄의 글자를 대부분 그리는 글꼴의 보정을 따른다.
  const lead = custom && (picked.en && latin * 2 >= chars.length ? picked.en : picked.ko);
  const em = custom ? (size * scaleOf(lead.family)) / scaleOf(picked.base) : size, latinWide = custom ? FACE_LATIN[(picked.en ?? picked.ko).family] ?? 0.56 : 0.56;
  const wide = chars.reduce((sum, ch) => sum + (LATIN.test(ch) ? latinWide : 0.98), 0) * em + ls * chars.length;
  const fit = max && wide > max ? (em * max) / wide : em;
  const families = custom ? [picked.en?.family, picked.ko.family].filter(Boolean) : [picked ? picked.base : font];
  const w = custom && picked.ko.weights ? matchWeight(picked.ko.weights, weight) : weight;
  return '<text x="' + n(x) + '" y="' + n(y) + '" font-family="' + families.map(f => "'" + f + "'").join(", ") + ', sans-serif" font-size="' + n(fit) + '" font-weight="' + w + '"' + (custom ? ' style="font-synthesis:none"' : "") + (picked ? ' data-text="user"' : "") + ' fill="' + fill + '" text-anchor="' + anchor + '"' + (ls ? ' letter-spacing="' + ls + '"' : "") + (rot ? ' transform="rotate(' + rot + " " + n(x) + " " + n(y) + ')"' : "") + " " + more + ">" + esc(s) + "</text>";
};

export const rr = (x, y, w, h, r = 0) => {
  if (!r) return "M" + n(x) + " " + n(y) + "h" + n(w) + "v" + n(h) + "h" + n(-w) + "z";
  const k = Math.min(r, w / 2, h / 2), a = "a" + n(k) + " " + n(k) + " 0 0 1 ";
  return "M" + n(x + k) + " " + n(y) + "h" + n(w - 2 * k) + a + n(k) + " " + n(k) + "v" + n(h - 2 * k) + a + n(-k) + " " + n(k) + "h" + n(-(w - 2 * k)) + a + n(-k) + " " + n(-k) + "v" + n(-(h - 2 * k)) + a + n(k) + " " + n(-k) + "z";
};
export const grow = (c, k, b = k) => ({ ...c, x: c.x - k, y: c.y - k, w: c.w + 2 * k, h: c.h + k + b });
export const box = (c, r = 0) => rr(c.x, c.y, c.w, c.h, r);

/** 네모 둘레를 일정한 간격으로 돈다. 모서리는 빼고 변마다 가운데 점과 바깥 방향(도)을 준다 */
export const around = (c, step, fn) => {
  const out = [];
  const nx = Math.max(1, Math.round(c.w / step)), ny = Math.max(1, Math.round(c.h / step));
  for (let i = 0; i < nx; i++) out.push(fn(c.x + ((i + 0.5) * c.w) / nx, c.y, 0, out.length));
  for (let i = 0; i < ny; i++) out.push(fn(c.x + c.w, c.y + ((i + 0.5) * c.h) / ny, 90, out.length));
  for (let i = nx - 1; i >= 0; i--) out.push(fn(c.x + ((i + 0.5) * c.w) / nx, c.y + c.h, 180, out.length));
  for (let i = ny - 1; i >= 0; i--) out.push(fn(c.x, c.y + ((i + 0.5) * c.h) / ny, 270, out.length));
  return out.join("");
};

/** 둘레가 조개 모양으로 볼록한 네모 */
export const scallop = (c, step, out = true) => {
  const nx = Math.max(1, Math.round(c.w / step)), ny = Math.max(1, Math.round(c.h / step)), dx = c.w / nx, dy = c.h / ny, f = out ? 1 : 0;
  const a = (r, x, y) => "a" + n(r) + " " + n(r) + " 0 0 " + f + " " + n(x) + " " + n(y);
  return "M" + n(c.x) + " " + n(c.y) + times(nx, () => a(dx / 1.9, dx, 0)).join("") + times(ny, () => a(dy / 1.9, 0, dy)).join("") + times(nx, () => a(dx / 1.9, -dx, 0)).join("") + times(ny, () => a(dy / 1.9, 0, -dy)).join("") + "z";
};

/** 우표처럼 둘레를 반원으로 뜯은 네모 */
export const perf = (c, step, r) => {
  const nx = Math.round(c.w / step), ny = Math.round(c.h / step), dx = c.w / nx, dy = c.h / ny, a = "a" + r + " " + r + " 0 0 0 ";
  const side = (k, ux, uy, d) => times(k, () => "l" + n(ux * (d / 2 - r)) + " " + n(uy * (d / 2 - r)) + a + n(ux * 2 * r) + " " + n(uy * 2 * r) + "l" + n(ux * (d / 2 - r)) + " " + n(uy * (d / 2 - r))).join("");
  return "M" + n(c.x) + " " + n(c.y) + side(nx, 1, 0, dx) + side(ny, 0, 1, dy) + side(nx, -1, 0, dx) + side(ny, 0, -1, dy) + "z";
};

/** 점들을 부드럽게 잇는 곡선 */
export const spline = (pts, k = 6) => {
  let d = "M" + n(pts[0][0]) + " " + n(pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    d += "C" + n(b[0] + (c[0] - a[0]) / k) + " " + n(b[1] + (c[1] - a[1]) / k) + " " + n(c[0] - (e[0] - b[0]) / k) + " " + n(c[1] - (e[1] - b[1]) / k) + " " + n(c[0]) + " " + n(c[1]);
  }
  return d;
};

export const heart = (x, y, s = 1) => "M" + n(x) + " " + n(y + 30 * s) + "C" + n(x - 48 * s) + " " + n(y - 2 * s) + " " + n(x - 30 * s) + " " + n(y - 36 * s) + " " + n(x) + " " + n(y - 12 * s) + "C" + n(x + 30 * s) + " " + n(y - 36 * s) + " " + n(x + 48 * s) + " " + n(y - 2 * s) + " " + n(x) + " " + n(y + 30 * s) + "z";
export const star = (x, y, r, k = 5, inner = 0.45, turn = -90) => times(k * 2, i => { const a = ((turn + (i * 180) / k) * Math.PI) / 180, q = i % 2 ? r * inner : r; return (i ? "L" : "M") + n(x + q * Math.cos(a)) + " " + n(y + q * Math.sin(a)); }).join("") + "z";

/** 줄 수에 맞춰 사진 사이를 지그재그로 지나는 길. 바깥 여백과 가로 틈만 쓴다. foot은 아래 여백에서 지나갈 높이 */
export const weave = (c, { foot, loop = 0, wob = 7, inset = 0.5 }) => {
  const { W, cells, L: lay, grid } = c;
  const xl = cells[0].x * inset, xr = W - (W - cells.at(-1).x - cells.at(-1).w) * inset;
  const ys = [cells[0].y * 0.5];
  for (let r = 1; r < lay.rows; r++) ys.push(cells[r * lay.cols].y - grid.gy / 2);
  const pts = [], marks = [];
  ys.push(foot);
  ys.forEach((y, i) => {
    const right = i % 2 === 0, [a, b] = right ? [xl, xr] : [xr, xl], dir = right ? 1 : -1;
    const x = t => a + (b - a) * t;
    pts.push([a, y + (i ? -26 : 0)], [x(0.05), y - 2], [x(0.2), y + wob], [x(0.36), y - wob]);
    if (loop && i < ys.length - 1) for (let k = 0; k <= 8; k++) { const q = (k / 8) * Math.PI * 2; pts.push([W / 2 + dir * (-34 + 68 * (k / 8)) + dir * loop * Math.sin(q), y + loop * 0.7 - loop * (1 - Math.cos(q))]); }
    else pts.push([x(0.5), y + (i < ys.length - 1 ? wob : 0)]);
    pts.push([x(0.64), y - wob], [x(0.8), y + wob], [x(0.95), y + 2]);
    if (i < ys.length - 1) {
      pts.push([b, y + 26]);
      const mid = Math.max(1, Math.round((ys[i + 1] - y) / 260));
      for (let k = 1; k <= mid; k++) pts.push([b + (k % 2 ? 1 : -1) * wob * 0.7, y + ((ys[i + 1] - y) * k) / (mid + 1)]);
    } else pts.push([b, y]);
    marks.push({ x: W / 2, y, dir });
  });
  return { pts, marks, end: pts.at(-1), start: pts[0], xl, xr };
};

/** 아래로 흘러내린 액체. 위쪽 y에서 시작해 폭 w만큼 흐른다 */
export const drip = (x, y, w, R, { base = 24, min = 10, max = 90, dw = 34, gw = 26, top = 0, r = 0 } = {}) => {
  const k = Math.max(2, Math.round((w - dw) / (dw + gw))), g = (w - dw * (k + 1)) / k;
  let d = "M" + n(x) + " " + n(y + r) + (r ? "a" + r + " " + r + " 0 0 1 " + r + " " + -r : "") + "H" + n(x + w - r) + (r ? "a" + r + " " + r + " 0 0 1 " + r + " " + r : "");
  let was = false;
  for (let i = 0; i <= k; i++) {
    const long = !was && R() > 0.42; was = long;
    d += "V" + n(y + base + (long ? R.to(max * 0.55, max) : R.to(min, max * 0.3))) + "a" + n(dw / 2) + " " + n(dw / 2) + " 0 0 1 " + n(-dw) + " 0";
    if (i < k) d += "V" + n(y + base) + "a" + n(g / 2) + " " + n(g / 2) + " 0 0 0 " + n(-g) + " 0";
  }
  return d + "z";
};

const cellsOf = (lay, g) => {
  const { top = 54, side = 54, left = side, right = side, bottom = 200, gx = 26, gy = 26 } = g;
  const w = (lay.w - left - right - gx * (lay.cols - 1)) / lay.cols, h = (lay.h - top - bottom - gy * (lay.rows - 1)) / lay.rows;
  return times(lay.cols * lay.rows, i => ({ i, col: i % lay.cols, row: Math.floor(i / lay.cols), x: left + (i % lay.cols) * (w + gx), y: top + Math.floor(i / lay.cols) * (h + gy), w, h, rot: 0 }));
};

export const contextOf = (frame, layoutId, { tone = 0, text, uid = "f" }) => {
  const lay = LAYOUTS[layoutId];
  const grid = { gx: 26, gy: 26, r: 0, ...(typeof frame.grid === "function" ? frame.grid(lay) : frame.grid) };
  const c = { L: lay, W: lay.w, H: lay.h, strip: lay.cols === 1, grid, t: frame.tones[tone] ?? frame.tones[0], text, id: k => uid + "-" + k, ref: k => "url(#" + uid + "-" + k + ")", R: rng(frame.seed ?? 7) };
  c.cells = cellsOf(lay, grid);
  frame.adjust?.(c);
  const last = c.cells.at(-1), y = last.y + last.h;
  c.foot = { y, h: lay.h - y, cx: lay.w / 2, cy: y + (lay.h - y) / 2 };
  // 하단 멘트: text.line이 null이면 프레임마다 정한 기본 글(대개 두 사람 이름), 빈 문자열이면 뺀다. text.sub는 그 아래 날짜 줄이다.
  c.say = fallback => (text.line === null || text.line === undefined ? fallback : text.line);
  c.sub = text.sub ?? text.date;
  c.blank = text.line === "" && !c.sub;
  c.names = c.say(text.a + " ♥ " + text.b);
  // 이름과 멘트, 날짜 줄에 쓸 글꼴. 사용자가 고른 것이 없으면 프레임이 정한 글꼴을 그대로 쓴다.
  c.font = base => ({ base, ko: text.font?.ko ?? { family: base }, en: text.font?.en, custom: Boolean(text.font?.ko || text.font?.en) });
  return c;
};

/** 프레임 한 장. back과 front 사이에 사진을 끼우면 완성이다. slots는 사진 자리와 자르는 모양이다 */
export const drawFrame = (frame, layoutId, opts) => {
  const c = contextOf(frame, layoutId, opts);
  const d = frame.draw(c);
  const slots = c.cells.map(cell => ({ x: n(cell.x), y: n(cell.y), w: n(cell.w), h: n(cell.h), rot: cell.rot, clip: cell.shape ?? box(cell, c.grid.r) }));
  return { w: c.W, h: c.H, defs: d.defs ?? "", back: d.back, front: d.front ?? "", slots, photo: d.photo };
};

export const turn = (cell, inner) => (cell.rot ? '<g transform="rotate(' + cell.rot + " " + n(cell.x + cell.w / 2) + " " + n(cell.y + cell.h / 2) + ')">' + inner + "</g>" : inner);
