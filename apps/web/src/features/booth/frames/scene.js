// 분위기와 계절
import { B, C, E, G, L, P, T, around, at, box, drip, grow, heart, lin, n, rad, rr, scallop, spline, star, tile, times, turn, use } from "./kit.js";

const ribbon = {
  id: "ribbon", name: "리본과 진주", group: "scene", fonts: ["Pinyon Script", "Gowun Batang"],
  about: "공단 리본을 크게 묶고 진주를 둘렀어요. 잔잔한 꽃무늬 천 위에 사진을 얹은 로맨틱한 느낌이에요.",
  over: "리본 매듭과 꼬리가 사진 위쪽을 덮어요",
  tones: [
    { name: "연분홍", bg: "#fdeef0", dot: "#f3b9c4", a: "#f6b3c1", b: "#dd8299", hi: "#ffe1e7", ink: "#a84f66", pearl: "#fffaf6" },
    { name: "하늘", bg: "#edf4fb", dot: "#aecbe6", a: "#a9c9ea", b: "#7199c4", hi: "#e0eefb", ink: "#3f6491", pearl: "#fbfdff" },
    { name: "검정", bg: "#f8f4ef", dot: "#cbbfb2", a: "#33302f", b: "#0f0e0e", hi: "#7d7876", ink: "#2a2726", pearl: "#fffdf8" },
  ],
  grid: { top: 122, side: 80, bottom: 256, gx: 64, gy: 88, r: 4 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip;
    const bow = (x, y, k, r = 0) => at(x, y, k, r, P("M-8 6C-26 40 -44 78 -70 128l32 -8l16 28C-6 100 6 48 8 8z", c.ref("s2")) + P("M8 6C26 40 44 78 70 128l-32 -8l-16 28C6 100 -6 48 -8 8z", c.ref("s2")) + [1, -1].map(m => '<g transform="scale(' + m + ' 1)">' + P("M0 -4C28 -50 92 -70 112 -46C124 -18 112 26 88 38C54 44 20 20 0 6z", c.ref("s1")) + P("M4 0C30 -14 60 -20 88 -14C70 2 34 10 6 4z", t.b, 'opacity=".55"') + L("M12 -10C40 -34 72 -44 98 -40M20 14C46 26 66 30 84 28", t.hi, 3.4, 'opacity=".8"') + "</g>").join("") + P(rr(-19, -21, 38, 42, 15), c.ref("s1")) + L("M-7 -14C-10 -4 -10 4 -7 14M7 -14C10 -4 10 4 7 14", t.b, 3, 'opacity=".7"'));
    const pearls = q => around(grow(q, 15), 23, (x, y) => use(c.id("p"), x, y)) + [[-15, -15], [q.w + 15, -15], [-15, q.h + 15], [q.w + 15, q.h + 15]].map(([a, b]) => use(c.id("p"), q.x + a, q.y + b, 1.25)).join("");
    const rose = (x, y, k) => at(x, y, k, 0, C(0, 0, 8, t.dot) + L("M-4 0a4 4 0 1 1 4 4M-1 0a2 2 0 1 1 2 2", t.bg, 1.8) + P("M7 6q10 0 12 9q-10 1 -12 -9M-7 6q-10 0 -12 9q10 1 12 -9", t.dot, 'opacity=".6"'));
    const lw = s ? 440 : 640, y = foot.y + 130;
    return {
      defs: lin(c.id("s1"), [[0, t.hi], [0.35, t.a], [0.75, t.b], [1, t.a]]) + lin(c.id("s2"), [[0, t.b], [0.4, t.a], [1, t.b]]) + rad(c.id("pg"), [[0, "#fff"], [0.55, t.pearl], [1, "#cdbfb4"]], 'cx=".36" cy=".32" r=".75"') + '<g id="' + c.id("p") + '">' + C(1, 3, 10.4, "#000", 'opacity=".14"') + C(0, 0, 10.4, c.ref("pg")) + "</g>" + tile(c.id("f"), 84, 84, B(0, 0, 84, 84, t.bg) + rose(21, 21, 1) + rose(63, 63, 1) + C(63, 21, 2.6, t.dot) + C(21, 63, 2.6, t.dot)),
      back: B(0, 0, W, H, c.ref("f")) + cells.map(q => P(box(grow({ ...q, y: q.y + 7 }, 8)), "#000", 'opacity=".1"') + P(box(grow(q, 8)), "#fffdfb")).join(""),
      front: cells.map(pearls).join("") + cells.map(q => bow(q.x + q.w / 2, q.y - 18, s ? 0.56 : c.L.cols === 3 ? 0.62 : 0.8, q.i % 2 ? 3 : -3)).join("")
        + P(scallop({ x: W / 2 - lw / 2, y: y - 74, w: lw, h: 150 }, 25), "#000", 'opacity=".1" transform="translate(0 7)"') + P(scallop({ x: W / 2 - lw / 2, y: y - 74, w: lw, h: 150 }, 25), "#fffdfb") + P(rr(W / 2 - lw / 2 + 12, y - 62, lw - 24, 126, 6), "none", 'stroke="' + t.a + '" stroke-width="2.6"') + T(W / 2, y - 14, "With love", { size: s ? 52 : 60, font: "Pinyon Script", fill: t.ink }) + T(W / 2, y + 24, c.say(text.a + " ♥ " + text.b), { size: s ? 32 : 38, font: c.font("Gowun Batang"), weight: 700, fill: t.ink, max: lw - 70 }) + T(W / 2, y + 52, c.sub, { size: 21, font: c.font("Gowun Batang"), fill: t.ink, ls: 2 }),
    };
  },
};

const cake = {
  id: "cake", name: "빈티지 케이크", group: "scene", fonts: ["Nanum Pen Script"],
  about: "짤주머니로 겹겹이 짠 레트로 케이크. 사진마다 조개 모양 크림을 두르고 귀퉁이에 체리를 올렸어요. 기념일과 생일에 어울려요.",
  over: "크림과 체리가 사진 가장자리를 덮어요",
  tones: [
    { name: "딸기 크림", bg: "#f9c6d0", bg2: "#f3b0be", a: "#fffaf5", a2: "#ecd6d2", b: "#f08aa2", b2: "#cf5f7c", ink: "#c03f5f", cherry: "#d5202f" },
    { name: "박하 크림", bg: "#c4e8dc", bg2: "#aedccc", a: "#fffdf6", a2: "#d8e6dc", b: "#7cc7b0", b2: "#4c9e86", ink: "#2f7f69", cherry: "#d5202f" },
    { name: "버터 크림", bg: "#fdf1cf", bg2: "#f6e3af", a: "#fffdf5", a2: "#eadfc4", b: "#d8343f", b2: "#a21d29", ink: "#a21d29", cherry: "#d5202f" },
  ],
  grid: { top: 144, side: 92, bottom: 300, gx: 84, gy: 84, r: 14 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip;
    const shell = (id, a, b) => '<g id="' + c.id(id) + '">' + P("M-24 2C-30 -18 -10 -27 8 -19C21 -13 27 -6 32 1C27 8 21 15 8 21C-10 28 -30 20 -24 2z", b) + P("M-24 -1C-29 -19 -10 -27 8 -20C20 -15 26 -8 31 -1C24 4 18 9 6 14C-10 20 -27 14 -24 -1z", a) + L("M-17 -9C-6 -19 10 -15 24 -4M-20 0C-8 -7 10 -6 27 -1M-16 9C-4 6 12 5 24 2", b, 2.6) + E(-10, -14, 7, 3, "#fff", 'opacity=".8" transform="rotate(-24 -10 -14)"') + "</g>";
    const rosette = (x, y, k, a = "a") => use(c.id("r" + a), x, y, k);
    const rosetteDef = (id, a, b) => '<g id="' + c.id(id) + '">' + C(2, 6, 40, "#000", 'opacity=".12"') + times(9, i => at(0, 0, 1, i * 40, E(24, 0, 17, 14, b) + E(23, -3, 15, 11, a))).join("") + C(0, 0, 25, b) + C(0, -2, 23, a) + L("M-14 4a15 15 0 1 1 17 9M-6 2a7 7 0 1 1 7 5", b, 3.4) + "</g>";
    const cherry = (x, y, k) => at(x, y, k, 0, L("M2 -16C6 -44 20 -58 36 -64", "#6a7f35", 4.5) + C(0, 0, 23, t.cherry) + P("M-23 0a23 23 0 0 0 46 0a30 24 0 0 1 -46 0", "#7e0d18", 'opacity=".5"') + E(-8, -9, 6.4, 4, "#fff", 'opacity=".9" transform="rotate(-35 -8 -9)"'));
    const ring = q => { const o = grow(q, 14); return around(o, 40, (x, y, r) => use(c.id("sa"), x, y, 0.94, r)); };
    const hem = (y, up, k) => { const m = Math.round(W / 100), w = W / m; return times(m, i => { const x = i * w; return times(7, j => { const u = (j + 0.5) / 7, px = x + w * u, py = y + up * 52 * Math.sin(Math.PI * u); return use(c.id(k), px, py, 0.62, up * (62 - 124 * u) * 0.72); }).join(""); }).join("") + times(m + 1, i => rosette(i * w, y, 0.62, "b")).join(""); };
    const cols = cells.map(q => rosette(q.x - 14, q.y - 14, 0.74) + rosette(q.x + q.w + 14, q.y - 14, 0.74) + rosette(q.x - 14, q.y + q.h + 14, 0.74) + rosette(q.x + q.w + 14, q.y + q.h + 14, 0.74)).join("");
    const y = foot.y + (s ? 138 : 152), word = { size: s ? 92 : 124, font: c.font("Nanum Pen Script"), max: W - 90 };
    return {
      defs: shell("sa", t.a, t.a2) + shell("sb", t.b, t.b2) + rosetteDef("ra", t.a, t.a2) + rosetteDef("rb", t.b, t.b2) + lin(c.id("bg"), [[0, t.bg], [0.5, t.bg2], [1, t.bg]], 'x1="0" y1="0" x2="1" y2="1"'),
      back: B(0, 0, W, H, c.ref("bg")) + times(10, i => L("M-20 " + (i * 190 + 40) + "q" + W * 0.3 + " " + (i % 2 ? 40 : -34) + " " + W * 0.55 + " 0t" + W * 0.6 + " 10", "#fff", 26, 'opacity=".16"')).join(""),
      front: hem(20, 1, "sb") + hem(H - 18, -1, "sb") + cells.map(ring).join("") + cols + cells.filter(q => s || (q.row + q.col) % 2 === 0).map((q, i) => cherry((s && i % 2) ? q.x + q.w + 14 : q.x - 14, q.y - 24, 0.96)).join("")
        + T(W / 2 + 2, y + 5, c.say(text.a + " ♥ " + text.b), { ...word, fill: t.b2, more: 'stroke="' + t.b2 + '" stroke-width="13" stroke-linejoin="round" opacity=".35"' }) + T(W / 2, y, c.say(text.a + " ♥ " + text.b), { ...word, fill: "#fff", more: 'stroke="' + t.ink + '" stroke-width="10" stroke-linejoin="round" paint-order="stroke"' }) + T(W / 2, y + 48, c.sub, { size: 40, font: c.font("Nanum Pen Script"), fill: t.ink }),
    };
  },
};

const night = {
  id: "night", name: "별이 빛나는 밤", group: "scene", fonts: ["Gowun Batang"], seed: 31,
  about: "별자리가 사진과 사진을 잇고 초승달이 걸려요. 언덕 위에는 나란히 앉아 하늘을 보는 두 사람의 그림자가 있어요.",
  over: "초승달과 별자리가 사진 모서리에 걸쳐요",
  tones: [
    { name: "깊은 밤", s: ["#0e1638", "#28306b", "#6d4f8e", "#e59a8a"], hill: "#0b1029", star: "#fff3c9", ink: "#fff3df" },
    { name: "초저녁", s: ["#33306f", "#7a4f92", "#e0848c", "#ffcf96"], hill: "#2a2350", star: "#fff6d6", ink: "#fff6e6" },
    { name: "새벽 바다", s: ["#0a2a3c", "#17566b", "#4f9a9c", "#d8e3b4"], hill: "#082030", star: "#f4ffe9", ink: "#f4ffe9" },
  ],
  grid: { top: 104, side: 66, bottom: 342, gx: 48, gy: 54, r: 14 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c, s = c.strip;
    const spark = (x, y, r) => P("M" + n(x) + " " + n(y - r) + "Q" + n(x) + " " + n(y) + " " + n(x + r) + " " + n(y) + "Q" + n(x) + " " + n(y) + " " + n(x) + " " + n(y + r) + "Q" + n(x) + " " + n(y) + " " + n(x - r) + " " + n(y) + "Q" + n(x) + " " + n(y) + " " + n(x) + " " + n(y - r) + "z", t.star);
    const dust = times(s ? 110 : 220, () => C(R.to(0, W), R.to(0, H - 330) , R.to(0.8, 3.2), t.star, 'opacity="' + n(R.to(0.3, 1)) + '"')).join("");
    const nodes = cells.map((q, i) => [q.x + (s ? (i % 2 ? q.w - 26 : 26) : q.w * [0.2, 0.75, 0.5][i % 3]), q.y - (q.row ? 26 : 34)]).concat([[W * 0.72, foot.y + 34], [W * 0.9, foot.y + 70]]);
    const order = s ? nodes : [...nodes].sort((a, b) => Math.round(a[1] / 90) - Math.round(b[1] / 90) || a[0] - b[0]);
    const con = '<path d="M' + order.map(p => n(p[0]) + " " + n(p[1])).join("L") + '" fill="none" stroke="' + t.star + '" stroke-width="2.4" stroke-dasharray="2 9" stroke-linecap="round" opacity=".85"/>', sparks = order.map(([x, y], i) => C(x, y, 15, c.ref("g")) + spark(x, y, i % 3 ? 15 : 22)).join("");
    const hill = "M-10 " + (H + 10) + "V" + (H - 112) + "C" + W * 0.22 + " " + (H - 190) + " " + W * 0.5 + " " + (H - 178) + " " + W * 0.66 + " " + (H - 130) + "S" + W * 0.92 + " " + (H - 96) + " " + (W + 10) + " " + (H - 120) + "V" + (H + 10) + "z";
    const two = at(W * 0.3, H - 176, s ? 1.05 : 1.3, 0, P("M-52 30C-54 4 -44 -14 -30 -16C-14 -16 -6 0 -4 30zM2 30C2 2 10 -14 26 -14C42 -12 50 6 50 30z", t.hill) + C(-29, -33, 18, t.hill) + C(23, -31, 18, t.hill) + P("M5 -38C4 -56 42 -58 42 -34C46 -20 46 -8 40 0L30 -8L8 -22z", t.hill) + L("M-14 4C-4 10 2 10 12 4", t.hill, 10));
    const a = cells[s ? 0 : c.L.cols - 1], mx = a.x + a.w - 12, my = a.y + 12;
    return {
      defs: lin(c.id("sky"), t.s.map((k, i) => [[0, 0.42, 0.76, 1][i], k])) + rad(c.id("g"), [[0, t.star, 0.75], [1, t.star, 0]]) + rad(c.id("mg"), [[0, t.star, 0.5], [1, t.star, 0]]),
      back: B(0, 0, W, H, c.ref("sky")) + dust + con + cells.map(q => P(box(grow(q, 8), 20), t.star, 'opacity=".95"')).join("") + P("M-10 " + (H + 10) + "V" + (H - 76) + "C" + W * 0.3 + " " + (H - 120) + " " + W * 0.6 + " " + (H - 230) + " " + (W + 10) + " " + (H - 170) + "V" + (H + 10) + "z", t.hill, 'opacity=".45"') + P(hill, t.hill) + two,
      front: sparks + C(mx, my, 110, c.ref("mg")) + '<path d="M' + n(mx - 14) + " " + n(my - 54) + "a56 56 0 1 0 54 78a46 46 0 1 1 -54 -78z" + '" fill="#ffe9a8"/>' + L("M" + n(mx - 34) + " " + n(my - 30) + "a46 46 0 0 0 0 58", "#fff8dc", 5, 'opacity=".7"')
        + T(W * (s ? 0.5 : 0.7), H - (s ? 62 : 74), c.say(text.a + " · " + text.b), { size: s ? 46 : 64, font: c.font("Gowun Batang"), weight: 700, fill: t.ink, max: W - 120 }) + T(W * (s ? 0.5 : 0.7), H - (s ? 26 : 32), c.sub, { size: s ? 24 : 28, font: c.font("Gowun Batang"), fill: t.ink, ls: 3 }),
    };
  },
};

const aqua = {
  id: "aqua", name: "수족관", group: "scene", fonts: ["Jua"], seed: 17,
  about: "둥근 수조 창 앞을 물고기 떼와 해파리가 지나가요. 아래에는 산호와 물풀이 자라요.",
  over: "물고기와 물방울이 사진 앞을 지나가요",
  tones: [
    { name: "한낮 바다", s: ["#8fe0ea", "#3fa9d2", "#1d6ba8"], sand: "#f3dfae", ink: "#ffffff", rim: "#e9fbff" },
    { name: "깊은 바다", s: ["#1f6fa0", "#123f77", "#0a1f47"], sand: "#3d5a86", ink: "#e6f6ff", rim: "#a7dcf0" },
    { name: "산호 바다", s: ["#ffd9c2", "#ff9f97", "#d9678c"], sand: "#fff0d2", ink: "#ffffff", rim: "#fff6ee" },
  ],
  grid: { top: 88, side: 66, bottom: 306, gx: 48, gy: 52, r: 74 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c, s = c.strip;
    const fish = (x, y, k, f, a, b) => '<g transform="translate(' + n(x) + " " + n(y) + ") scale(" + (f ? -k : k) + " " + k + ')">' + P("M-44 0C-66 -26 -76 -26 -78 -24C-70 -8 -70 8 -78 24C-76 26 -66 26 -44 0z", b) + P("M-14 -26C-6 -46 20 -46 26 -24zM-6 26C0 40 16 40 20 24z", b) + P("M-50 0C-30 -36 24 -40 50 0C24 40 -30 36 -50 0z", a) + P("M-10 -29C0 -10 0 10 -10 29C-2 31 6 31 12 29C22 12 22 -12 12 -30C6 -32 -2 -31 -10 -29z", "#fff", 'opacity=".85"') + C(32, -6, 7, "#fff") + C(34, -6, 3.8, "#1d2433") + L("M44 8q-6 4 -10 2", "#1d2433", 2.6) + "</g>";
    const jelly = (x, y, k, a) => at(x, y, k, -8, times(5, i => L("M" + (-28 + i * 14) + " 6q" + (i % 2 ? 12 : -12) + " 26 0 50t0 " + (34 + (i % 3) * 14), a, 5, 'opacity=".7"')).join("") + P("M-46 8C-48 -50 48 -50 46 8C38 16 30 2 23 8S8 16 0 8S-15 2 -23 8S-38 16 -46 8z", a, 'opacity=".92"') + E(-14, -20, 12, 7, "#fff", 'opacity=".6" transform="rotate(-28 -14 -20)"') + C(-12, -4, 3.6, "#1d2433") + C(12, -4, 3.6, "#1d2433") + L("M-5 2q5 5 10 0", "#1d2433", 2.6));
    const bub = (x, y, r) => C(x, y, r, "#fff", 'fill-opacity=".18" stroke="#fff" stroke-width="3" stroke-opacity=".85"') + L("M" + n(x - r * 0.55) + " " + n(y - r * 0.1) + "a" + n(r * 0.6) + " " + n(r * 0.6) + " 0 0 1 " + n(r * 0.45) + " " + n(-r * 0.45), "#fff", 3);
    const weed = (x, h, a, k) => P("M" + x + " " + (H + 10) + spline(times(8, i => [x + (i % 2 ? 1 : -1) * (13 - i) * k, H - 20 - (h * i) / 7])).replace("M", "L") + spline(times(8, i => { const j = 7 - i; return [x + 20 - j * 1.6 + (j % 2 ? 1 : -1) * (13 - j) * k, H - 20 - (h * j) / 7]; })).replace("M", "L") + "V" + (H + 10) + "z", a);
    const coral = (x, k, a) => at(x, H - 34, k, 0, L("M0 20V-60M0 -14C-24 -20 -34 -40 -34 -70M0 -30C22 -34 34 -56 32 -92M-34 -46C-50 -50 -56 -62 -56 -76M32 -62C48 -62 56 -78 56 -92M0 -56C-4 -76 2 -92 -4 -112", a, 17) + times(9, i => C([0, -30, 26, -52, 52, 0, -34, 32, -2][i], [0, -40, -50, -66, -82, -40, -62, -84, -100][i], 2.6, "#fff", 'opacity=".6"')).join(""));
    const a = cells[0], z = cells.at(-1), m = cells[s ? 1 : c.L.cols], y = foot.y + (s ? 128 : 138);
    return {
      defs: lin(c.id("sea"), t.s.map((k, i) => [i / 2, k])) + lin(c.id("ray"), [[0, "#fff", 0.34], [1, "#fff", 0]]),
      back: B(0, 0, W, H, c.ref("sea")) + times(5, i => P("M" + (W * (0.02 + i * 0.22)) + " -10h" + (40 + (i % 3) * 34) + "L" + (W * (0.02 + i * 0.22) - 130 + i * 30) + " " + H * 0.72 + "h-" + (120 + i * 20) + "z", c.ref("ray"))).join("") + cells.map(q => P(box(grow({ ...q, y: q.y + 8 }, 13), 86), "#000", 'opacity=".2"') + P(box(grow(q, 13), 86), t.rim) + P(box(grow(q, 6), 80), t.s[1], 'opacity=".55"')).join("") + P("M-10 " + (H + 10) + "V" + (H - 58) + "C" + W * 0.2 + " " + (H - 92) + " " + W * 0.4 + " " + (H - 34) + " " + W * 0.62 + " " + (H - 60) + "S" + W * 0.9 + " " + (H - 92) + " " + (W + 10) + " " + (H - 56) + "V" + (H + 10) + "z", t.sand),
      front: weed(24, 330, "#2f9a78", 1) + weed(s ? 66 : 76, 230, "#4dbb86", 0.8) + weed(W - 46, 290, "#2f9a78", 1) + coral(s ? 146 : 178, s ? 0.8 : 1.1, "#ff7d6e") + coral(W - (s ? 116 : 150), s ? 1 : 1.35, "#ffb14d") + (s ? "" : coral(W - 290, 0.8, "#f78fb6"))
        + fish(a.x + a.w - 24, a.y + a.h - 6, 1, true, "#ff9b3d", "#e66d1e") + fish(a.x + a.w - 108, a.y + a.h + 32, 0.56, true, "#ffd34a", "#e8a516") + jelly(m.x + 26, m.y + 38, 1, "#ffb7d2") + fish(z.x + 30, z.y + 26, 0.86, false, "#ff6f8d", "#d8436a") + (s ? fish(cells[2].x + cells[2].w - 10, cells[2].y + 40, 0.7, true, "#ffd34a", "#e8a516") : fish(z.x + z.w - 60, z.y - 26, 0.7, true, "#ffd34a", "#e8a516") + fish(z.x + z.w - 150, z.y - 40, 0.5, true, "#ffd34a", "#e8a516"))
        + cells.map(q => bub(q.x + q.w * 0.9, q.y + 26, 17) + bub(q.x + q.w * 0.9 + 24, q.y - 6, 10) + bub(q.x + q.w * 0.9 + 6, q.y - 30, 7)).join("")
        + T(W / 2, y, c.say(text.a + " ♥ " + text.b), { size: s ? 58 : 80, font: c.font("Jua"), fill: t.ink, max: W - 200, more: 'stroke="' + t.s[2] + '" stroke-width="12" stroke-linejoin="round" paint-order="stroke"' }) + T(W / 2, y + 44, c.sub, { size: s ? 28 : 34, font: c.font("Jua"), fill: t.ink, more: 'stroke="' + t.s[2] + '" stroke-width="9" stroke-linejoin="round" paint-order="stroke"' }),
    };
  },
};

const milk = {
  id: "milk", name: "딸기우유", group: "scene", fonts: ["Bagel Fat One"], seed: 8,
  about: "사진 위로 우유가 주르륵 흘러요. 딸기가 귀퉁이마다 콕 박혀 있고 아래에는 컵 안의 우유가 찰랑여요.",
  over: "흐르는 우유와 딸기가 사진 위쪽을 덮어요",
  tones: [
    { name: "딸기우유", bg: "#fff1f2", dot: "#ffd9de", a: "#ffb3c2", b: "#f58ca3", hi: "#ffe3e9", ink: "#d3466a" },
    { name: "초코우유", bg: "#fbf0e4", dot: "#f0dbc4", a: "#7a4a35", b: "#5a3323", hi: "#b98467", ink: "#5a3323" },
    { name: "말차우유", bg: "#f6f8e8", dot: "#e2eac4", a: "#a9c37a", b: "#86a556", hi: "#dbe8bb", ink: "#54702c" },
  ],
  grid: { top: 138, side: 64, bottom: 270, gx: 46, gy: 66, r: 30 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c, s = c.strip;
    const berry = (x, y, k, r) => at(x, y, k, r, P("M0 52C-46 28 -56 -8 -38 -26C-24 -38 -10 -32 0 -28C10 -32 24 -38 38 -26C56 -8 46 28 0 52z", "#ef3e54") + P("M0 52C-30 36 -46 14 -47 -6C-34 22 -10 34 20 38C14 44 8 48 0 52z", "#b81f3a", 'opacity=".55"') + [[-22, -8], [0, -12], [22, -8], [-30, 8], [-10, 6], [12, 6], [31, 8], [-18, 22], [2, 24], [20, 22], [0, 40]].map(([a, b]) => E(a, b, 2.5, 4, "#ffe08a")).join("") + P("M0 -26C-14 -20 -30 -22 -38 -34C-26 -38 -18 -36 -12 -38C-14 -46 -8 -52 0 -54C8 -52 14 -46 12 -38C18 -36 26 -38 38 -34C30 -22 14 -20 0 -26z", "#5fae4e") + E(-24, -18, 9, 5, "#fff", 'opacity=".6" transform="rotate(-35 -24 -18)"'));
    const pour = (q, k) => { const o = { x: q.x - 13, y: q.y - 13, w: q.w + 26 }, d = drip(o.x, o.y, o.w, R, { base: 36, min: 6, max: s ? 44 : Math.min(112, q.h * 0.26), dw: 36, gw: 30, r: 40 }); return P(d, "#000", 'opacity=".12" transform="translate(3 8)"') + P(d, t.a) + L("M" + n(o.x + 26) + " " + n(o.y + 24) + "Q" + n(o.x + 30) + " " + n(o.y + 11) + " " + n(o.x + 52) + " " + n(o.y + 11) + "H" + n(o.x + o.w * 0.5) + "M" + n(o.x + o.w * 0.56) + " " + n(o.y + 11) + "h26", t.hi, 7); };
    const top = drip(-20, -40, W + 40, c.R, { base: 86, min: 4, max: 44, dw: 46, gw: 34 });
    const wave = (y, f, o) => P("M-10 " + (H + 10) + "V" + y + times(Math.ceil(W / 150) + 1, i => "q37 " + (i % 2 ? 30 : -30) + " 75 0t75 0").join("") + "V" + (H + 10) + "z", f, o);
    const y = foot.y + (s ? 148 : 156), w = { size: s ? 80 : 110, font: c.font("Bagel Fat One"), max: W - 150 };
    return {
      defs: tile(c.id("d"), 70, 70, B(0, 0, 70, 70, t.bg) + C(17, 17, 11, t.dot) + C(52, 52, 11, t.dot)),
      back: B(0, 0, W, H, c.ref("d")) + P(top, t.a) + L("M30 18H" + W * 0.44 + "M" + W * 0.5 + " 18h34", t.hi, 8) + cells.map(q => P(box(grow({ ...q, y: q.y + 8 }, 13), 42), "#000", 'opacity=".1"') + P(box(grow(q, 13), 42), "#fff")).join("") + wave(foot.y + 66, t.b, 'opacity=".55"') + wave(foot.y + 88, t.a),
      front: cells.map(pour).join("") + cells.filter(q => s || (q.row + q.col) % 2 === 0).map((q, i) => { const r = s && i % 2; return berry(r ? q.x + q.w - 20 : q.x + 20, q.y + q.h - 14, 0.86, r ? 14 : -16); }).join("") + berry(s ? 64 : 110, H - 58, 1.1, -18) + berry(W - (s ? 62 : 108), H - 62, 1.15, 16)
        + T(W / 2, y + 28, c.say(text.a + "♥" + text.b), { ...w, fill: "#fff", more: 'stroke="' + t.ink + '" stroke-width="16" stroke-linejoin="round" paint-order="stroke"' }) + T(W / 2, y + 78, c.sub, { size: 32, font: c.font("Bagel Fat One"), fill: "#fff", more: 'stroke="' + t.ink + '" stroke-width="9" stroke-linejoin="round" paint-order="stroke"' }),
    };
  },
};

const spring = {
  id: "spring", name: "벚꽃 창가", group: "season", fonts: ["Gowun Batang"], seed: 14,
  about: "봄날 창 너머로 벚나무 가지가 들어와요. 꽃잎이 사진 앞으로 흩날려요.",
  over: "가지와 꽃잎이 사진 귀퉁이를 덮어요",
  tones: [
    { name: "맑은 날", s: ["#cfe6f5", "#f4eef4"], a: "#ffd3df", b: "#f7a9c0", c: "#d9617f", wood: "#6b4a42", ink: "#9a4560" },
    { name: "밤 벚꽃", s: ["#1f2547", "#4a3566"], a: "#ffe0ea", b: "#f9b6cd", c: "#e0708f", wood: "#2c1f2b", ink: "#ffe6ee" },
  ],
  grid: { top: 92, side: 64, bottom: 250, gx: 40, gy: 40, r: 10 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c, s = c.strip;
    const petal = "M0 0C-17 -9 -19 -30 -7 -39L0 -33L7 -39C19 -30 17 -9 0 0z";
    const branch = (x, y, k, r, m = 1) => {
      const spots = [[60, 34], [118, 66], [170, 58], [214, 104], [262, 92], [150, 122], [96, 8], [232, 48], [40, 74], [306, 122]];
      return '<g transform="translate(' + n(x) + " " + n(y) + ") scale(" + k * m + " " + k + ") rotate(" + r + ')">' + L("M-30 -6C60 20 130 40 200 84C236 104 280 108 330 128", t.wood, 13) + L("M70 28C100 4 130 -2 160 0M140 52C150 86 150 104 156 132M196 82C226 62 240 48 252 32", t.wood, 7) + spots.map(([a, b], i) => use(c.id(i % 4 === 3 ? "bud" : "fl"), a, b, [1, 0.86, 1.08, 0.8][i % 4], i * 43)).join("") + "</g>";
    };
    const fall = times(s ? 60 : 110, () => [R.to(10, W - 10), R.to(60, H - 30)]).filter(([x, y]) => !cells.some(q => x > q.x + q.w * 0.12 && x < q.x + q.w * 0.88 && y > q.y + q.h * 0.14 && y < q.y + q.h * 0.86)).map(([x, y]) => at(x, y, R.to(0.4, 0.78), R.to(0, 360), P(petal, R.pick([t.a, t.b])), 'opacity="' + n(R.to(0.75, 1)) + '"')).join("");
    return {
      defs: lin(c.id("sky"), [[0, t.s[0]], [1, t.s[1]]]) + '<g id="' + c.id("fl") + '">' + times(5, i => at(0, 0, 1, i * 72, P(petal, t.a, 'stroke="' + t.b + '" stroke-width="1.6"') + P("M0 0C-6 -8 -5 -18 0 -22C5 -18 6 -8 0 0z", t.b))).join("") + times(7, i => at(0, 0, 1, i * 51, L("M0 -4V-15", t.c, 1.8) + C(0, -17, 2.4, "#f6cf5f"))).join("") + C(0, 0, 5, t.c) + '</g><g id="' + c.id("bud") + '">' + L("M0 18V4", "#7a9a52", 4) + E(0, -6, 12, 15, t.b) + P("M-10 4C-6 -2 6 -2 10 4C6 12 -6 12 -10 4z", "#7a9a52") + "</g>",
      back: B(0, 0, W, H, c.ref("sky")) + times(5, i => E(W * [0.1, 0.8, 0.4, 0.95, 0.2][i], H * [0.12, 0.3, 0.52, 0.7, 0.88][i], 190, 46, "#fff", 'opacity=".3"')).join("") + cells.map(q => P(box(grow({ ...q, y: q.y + 8 }, 12), 14), "#000", 'opacity=".13"') + P(box(grow(q, 12), 14), "#fffdfb")).join(""),
      front: branch(-14, -10, s ? 0.86 : 1.2, 4) + branch(W + 14, foot.y - (s ? 210 : 250), s ? 0.8 : 1.12, 10, -1) + (s ? branch(-16, cells[2].y - 30, 0.6, -4) : "") + fall
        + T(W / 2, foot.y + 142, c.say(text.a + " · " + text.b), { size: s ? 56 : 78, font: c.font("Gowun Batang"), weight: 700, fill: t.ink, max: W - 160 }) + T(W / 2, foot.y + 188, c.sub, { size: s ? 26 : 32, font: c.font("Gowun Batang"), fill: t.ink, ls: 3 }),
    };
  },
};

const winter = {
  id: "winter", name: "첫눈과 전구", group: "season", fonts: ["Do Hyeon"], seed: 6,
  about: "사진 위에 눈이 소복이 쌓이고 색 전구가 줄마다 늘어져요. 아래에는 눈사람 둘이 목도리를 하나씩 둘렀어요.",
  over: "쌓인 눈과 전구 줄이 사진 위쪽을 덮어요",
  tones: [
    { name: "초록 밤", s: ["#123d33", "#1f5a49"], line: "#0b2620", snow: "#ffffff", snow2: "#cfe2ea", bulbs: ["#ff5a4d", "#ffd24a", "#7ed0ff", "#ff9ecb"], ink: "#1f5a49" },
    { name: "빨간 밤", s: ["#8d1a24", "#b32a33"], line: "#4e0c13", snow: "#ffffff", snow2: "#f0d2d2", bulbs: ["#ffd24a", "#ffffff", "#8fe0b0", "#ffb37a"], ink: "#9a1f29" },
    { name: "남색 밤", s: ["#141d40", "#2d3f78"], line: "#0a1029", snow: "#ffffff", snow2: "#c9d8f2", bulbs: ["#ffd24a", "#ff8da6", "#8fd8ff", "#c5a6ff"], ink: "#2d3f78" },
  ],
  grid: { top: 122, side: 66, bottom: 336, gx: 48, gy: 78, r: 14 },
  draw(c) {
    const { W, H, t, R, cells, foot, text, L: lay } = c, s = c.strip;
    const cap = q => { const x = q.x - 16, w = q.w + 32, y = q.y - 6, m = Math.max(4, Math.round(w / 74)), d = w / m; let u = "M" + n(x) + " " + n(y + 12) + "C" + n(x - 6) + " " + n(y - 14) + " " + n(x + 14) + " " + n(y - 26) + " " + n(x + 36) + " " + n(y - 22), k = x + 36; const seg = (w - 72) / m; for (let i = 0; i < m; i++) { u += "q" + n(seg / 2) + " " + n(i % 2 ? -9 : -20) + " " + n(seg) + " 0"; } u += "C" + n(x + w - 14) + " " + n(y - 26) + " " + n(x + w + 6) + " " + n(y - 14) + " " + n(x + w) + " " + n(y + 12); let v = ""; for (let i = 0; i < m; i++) v += "c" + n(-d * 0.1) + " " + n(8 + R() * 20) + " " + n(-d * 0.9) + " " + n(8 + R() * 20) + " " + n(-d) + " 0"; return P(u + v + "z", t.snow2, 'transform="translate(0 7)"') + P(u + v + "z", t.snow); };
    const rows = times(lay.rows, r => cells[r * lay.cols]);
    const lights = (y, r) => { const m = s ? 2 : 4, w = W / m; let out = L("M-10 " + n(y) + times(m, i => "Q" + n((i + 0.5) * w) + " " + n(y + 58) + " " + n((i + 1) * w) + " " + n(y)).join(""), t.line, 5); for (let i = 0; i < m; i++) for (let j = 0; j < 5; j++) { const u = (j + 0.5) / 5, x = (i + u) * w, yy = y + 116 * u * (1 - u), col = t.bulbs[(i * 5 + j + r) % 4]; out += C(x, yy + 22, 32, col, 'opacity=".25"') + B(x - 5, yy, 10, 10, t.line) + P("M" + n(x - 7) + " " + n(yy + 9) + "h14c9 12 6 26 -7 32c-13 -6 -16 -20 -7 -32z", col) + E(x - 3, yy + 20, 2.6, 6, "#fff", 'opacity=".8"'); } return out; };
    const flakes = times(s ? 70 : 140, () => C(R.to(0, W), R.to(0, H - 200), R.to(2, 6.5), "#fff", 'opacity="' + n(R.to(0.45, 0.95)) + '"')).join("");
    const man = (x, k, sc, hat, m) => '<g transform="translate(' + n(x) + " " + (H - 118) + ") scale(" + k * m + " " + k + ')">' + E(4, 60, 72, 12, t.snow2) + C(0, 8, 58, "#fff") + P("M-58 8a58 58 0 0 0 116 0a70 56 0 0 1 -116 0", t.snow2) + C(0, -72, 42, "#fff") + P("M-42 -72a42 42 0 0 0 84 0a52 40 0 0 1 -84 0", t.snow2, 'opacity=".8"') + C(-13, -78, 4.6, "#2b2b2b") + C(15, -78, 4.6, "#2b2b2b") + P("M2 -72l28 7l-28 6z", "#ff9138") + E(-22, -64, 7, 4, "#ffb3b8") + L("M-8 -56q8 6 16 1", "#2b2b2b", 3) + C(0, -6, 4.6, "#2b2b2b") + C(0, 14, 4.6, "#2b2b2b") + P("M-40 -46C-20 -30 22 -30 41 -46L44 -30C22 -14 -20 -14 -43 -30z", sc) + (hat === "top" ? P("M-34 -104h68v-8h-14v-38h-40v38h-14z", "#2b2b2b") + B(-20, -122, 40, 9, sc) : P("M-40 -96C-40 -132 40 -132 40 -96C16 -106 -16 -106 -40 -96z", sc) + C(0, -130, 12, "#fff")) + "</g>";
    const mx = s ? 78 : 170;
    return {
      defs: lin(c.id("bg"), [[0, t.s[0]], [1, t.s[1]]]),
      back: B(0, 0, W, H, c.ref("bg")) + flakes + cells.map(q => P(box(grow({ ...q, y: q.y + 8 }, 11), 18), "#000", 'opacity=".25"') + P(box(grow(q, 11), 18), "#fff")).join("") + P("M-10 " + (H + 10) + "V" + (H - 150) + "C" + W * 0.2 + " " + (H - 200) + " " + W * 0.42 + " " + (H - 118) + " " + W * 0.6 + " " + (H - 140) + "S" + W * 0.88 + " " + (H - 196) + " " + (W + 10) + " " + (H - 150) + "V" + (H + 10) + "z", t.snow2) + P("M-10 " + (H + 10) + "V" + (H - 116) + "C" + W * 0.24 + " " + (H - 172) + " " + W * 0.4 + " " + (H - 100) + " " + W * 0.62 + " " + (H - 118) + "S" + W * 0.9 + " " + (H - 160) + " " + (W + 10) + " " + (H - 110) + "V" + (H + 10) + "z", t.snow),
      front: cells.map(cap).join("") + rows.map((q, r) => lights(q.y - (r ? 66 : 92), r)).join("") + man(mx, s ? 0.86 : 1.2, "#e0483e", "top", 1) + man(W - mx, s ? 0.8 : 1.1, "#4a90c4", "beanie", -1)
        + T(W / 2, H - (s ? 58 : 62), c.say(text.a + " ♥ " + text.b), { size: s ? 44 : 78, font: c.font("Do Hyeon"), fill: t.ink, max: W - mx * 2 - (s ? 110 : 150) }) + T(W / 2, H - (s ? 24 : 24), c.sub, { size: s ? 24 : 32, font: c.font("Do Hyeon"), fill: t.ink }),
    };
  },
};

const autumn = {
  id: "autumn", name: "낙엽 산책", group: "season", fonts: ["Yeon Sung"], seed: 21,
  about: "모직 체크 위로 은행잎과 단풍잎이 내려앉았어요. 아래쪽에는 낙엽이 수북이 쌓여 있어요.",
  over: "낙엽이 사진 귀퉁이에 얹혀요",
  tones: [
    { name: "은행잎", bg: "#c98b3c", l1: "#a8682a", l2: "#f0cf8a", l3: "#7a3b22", g: ["#ffd23f", "#f7b52c", "#ffe07a"], m: ["#e2683a", "#c9402f"], ink: "#5a2c16", tag: "#fff5dd" },
    { name: "단풍잎", bg: "#8e2f2a", l1: "#6b1d1d", l2: "#d9a05a", l3: "#2f3b34", g: ["#ffb52e", "#f28d2a", "#ffd05e"], m: ["#ff7a3d", "#f0523a"], ink: "#7a2420", tag: "#fff2e0" },
    { name: "숲길", bg: "#4d5b43", l1: "#38442f", l2: "#c6bd8b", l3: "#a5552f", g: ["#f4c93f", "#d9a82e", "#ffe080"], m: ["#d9683a", "#b5452c"], ink: "#3a4630", tag: "#fbf6e2" },
  ],
  grid: { top: 88, side: 68, bottom: 306, gx: 48, gy: 50, r: 8 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c, s = c.strip;
    const ginkgo = (f, id) => '<g id="' + c.id(id) + '">' + L("M0 0q3 20 -6 38", "#b9862a", 5) + P("M0 2C-8 -18 -44 -30 -56 -58C-48 -78 -22 -88 -4 -78L0 -58L4 -78C22 -88 48 -78 56 -58C44 -30 8 -18 0 2z", f) + L("M0 -4C-8 -24 -24 -44 -40 -62M0 -4C-4 -28 -12 -52 -20 -72M0 -4C8 -24 24 -44 40 -62M0 -4C4 -28 12 -52 20 -72", "#a8741c", 1.6, 'opacity=".5"') + "</g>";
    const maple = (f, id) => '<g id="' + c.id(id) + '">' + L("M0 20q-3 20 4 36", "#7a3b22", 4.6) + P("M0 -58L10 -36L24 -44L20 -18L40 -30L43 -16L60 -14L43 5L50 15L17 24L19 33L0 28L-19 33L-17 24L-50 15L-43 5L-60 -14L-43 -16L-40 -30L-20 -18L-24 -44L-10 -36z", f, 'stroke="' + f + '" stroke-width="5" stroke-linejoin="round"') + L("M0 26V-40M0 22L36 -16M0 22L-36 -16M0 24L38 12M0 24L-38 12", "#5a1a12", 1.8, 'opacity=".5"') + "</g>";
    const ids = ["g0", "g1", "g2", "m0", "m1"], leaf = (x, y, k, r, i) => use(c.id(ids[i % 5]), x, y, k, r);
    const pile = times(s ? 26 : 50, i => { const x = R.to(-10, W + 10), e = Math.abs(x / W - 0.5) * 2; return leaf(x, H - R.to(-10, 40 + e * (s ? 70 : 110)), R.to(0.7, 1.06), R.to(-170, 170), Math.floor(R() * 5)); }).join("");
    const corners = cells.flatMap((q, i) => { const r = i % 2 === 0; return [[r ? q.x + 4 : q.x + q.w - 4, q.y + q.h - 6, 0.86, r ? -40 : 46], [r ? q.x + 48 : q.x + q.w - 46, q.y + q.h + 18, 0.6, r ? 60 : -70]].map((p, k) => leaf(...p, i * 2 + k * 3)); }).join("");
    const lw = s ? 330 : 520, y = foot.y + (s ? 118 : 112);
    return {
      defs: tile(c.id("pl"), 160, 160, B(0, 0, 160, 160, t.bg) + B(0, 0, 58, 160, t.l1, 'opacity=".55"') + B(0, 0, 160, 58, t.l1, 'opacity=".55"') + B(104, 0, 7, 160, t.l2, 'opacity=".75"') + B(0, 104, 160, 7, t.l2, 'opacity=".75"') + B(26, 0, 5, 160, t.l3, 'opacity=".7"') + B(0, 26, 160, 5, t.l3, 'opacity=".7"')) + tile(c.id("tw"), 7, 7, L("M-1 8L8 -1", "#000", 1.4, 'opacity=".12"') + L("M-1 4.5L4.5 -1", "#fff", 1, 'opacity=".12"')) + t.g.map((f, i) => ginkgo(f, "g" + i)).join("") + t.m.map((f, i) => maple(f, "m" + i)).join(""),
      back: B(0, 0, W, H, c.ref("pl")) + B(0, 0, W, H, c.ref("tw")) + cells.map(q => P(box(grow({ ...q, x: q.x + 3, y: q.y + 8 }, 13), 14), "#000", 'opacity=".25"') + P(box(grow(q, 13), 14), t.tag)).join(""),
      front: corners + (c.blank ? "" : P(rr(W / 2 - lw / 2 + 4, y - 62, lw, 124, 12), "#000", 'opacity=".25"') + P(rr(W / 2 - lw / 2, y - 70, lw, 124, 12), t.tag) + P(rr(W / 2 - lw / 2 + 9, y - 61, lw - 18, 106, 7), "none", 'stroke="' + t.l1 + '" stroke-width="2.6" stroke-dasharray="9 7"')) + T(W / 2, y + 2, c.say(text.a + " ♥ " + text.b), { size: s ? 48 : 64, font: c.font("Yeon Sung"), fill: t.ink, max: lw - 60 }) + T(W / 2, y + 34, c.sub, { size: 26, font: c.font("Yeon Sung"), fill: t.ink }) + pile,
    };
  },
};

export default [ribbon, cake, night, aqua, milk, spring, autumn, winter];
