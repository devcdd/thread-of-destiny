// 운명의 실에만 있는 프레임: 앱의 실, 캐릭터, 찾아가기 수단, 공책, 실타래에서 가져왔다.
import { ART } from "./art.js";
import { B, C, E, G, L, P, T, around, at, box, grow, heart, josa, lin, n, rr, spline, star, tile, times, turn, use, weave } from "./kit.js";

const INK = "#2d2b28";
const pen = 'stroke="' + INK + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
const shade = (c, k, dx = 5, dy = 9, o = 0.16, r = 0) => c.cells.map(q => turn(q, P(box(grow({ ...q, x: q.x + dx, y: q.y + dy }, k), r), "#000", 'opacity="' + o + '"'))).join("");

const button = (x, y, r, fill) => C(x + 2, y + 5, r, "#000", 'opacity=".2"') + C(x, y, r, fill) + C(x, y, r * 0.72, "none", 'stroke="#fff" stroke-opacity=".45" stroke-width="' + n(r * 0.12) + '"') + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => C(x + a * r * 0.26, y + b * r * 0.26, r * 0.13, "#000", 'fill-opacity=".55"')).join("");

const thread = {
  id: "thread", name: "붉은 실", group: "app", fonts: ["Nanum Pen Script"],
  about: "실 한 가닥이 단추에서 나와 사진 사이를 돌고, 아래에서 하트를 그린 뒤 상대의 단추에 닿아요.",
  over: "실이 사진 모서리를 살짝 덮어요",
  tones: [
    { name: "붉은 실", paper: "#f8f2e6", weft: "#e9dfcb", yarn: "#b8433a", twist: "#e88a7c", ink: "#4a3a30", a: "#5b7fa6", b: "#c4697c" },
    { name: "두 사람의 색", paper: "#fbfaf7", weft: "#ebe8e1", yarn: "mix", twist: "#ffffff", ink: "#3f3c38", a: "#5b7fa6", b: "#c4697c" },
    { name: "밤", paper: "#232a41", weft: "#2f3854", yarn: "#d9574c", twist: "#ffb0a4", ink: "#f3ead9", a: "#8fb0d6", b: "#e79bab" },
  ],
  grid: { top: 96, side: 66, bottom: 270, gx: 44, gy: 62, r: 6 },
  draw(c) {
    const { W, H, t, foot, text } = c, y = foot.y + 166;
    const w = weave(c, { foot: y, loop: 25 });
    const k = w.pts.findIndex((p, i) => i > w.pts.length - 9 && Math.abs(p[0] - W / 2) < 1), dir = w.marks.at(-1).dir;
    const hp = times(17, i => { const q = Math.PI + dir * -1 * (i / 16) * Math.PI * 2; return [W / 2 + 4.4 * 16 * Math.sin(q) ** 3 * 1, y - 4.4 * (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) - 74]; });
    w.pts.splice(k, 1, ...hp);
    const d = spline(w.pts), yarn = t.yarn === "mix" ? c.ref("mix") : t.yarn;
    const [s, e] = [w.start, w.end], nx = c.strip ? 158 : 230, [ln, rn] = dir > 0 ? [text.a, text.b] : [text.b, text.a];
    return {
      defs: tile(c.id("linen"), 12, 12, B(0, 0, 12, 12, t.paper) + L("M0 3H12M0 9H12", t.weft, 1.6) + L("M3 0V12M9 0V12", t.weft, 1, 'opacity=".7"')) + lin(c.id("mix"), [[0, t.a], [0.35, t.a], [0.75, t.b], [1, t.b]], 'gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="' + H + '"'),
      back: B(0, 0, W, H, c.ref("linen")) + shade(c, 10, 3, 7, 0.13, 8) + c.cells.map(q => P(box(grow(q, 10), 9), "#fffdf8")).join(""),
      front: L(d, "#000", 10, 'opacity=".16" transform="translate(2 6)"') + L(d, yarn, 9) + '<path d="' + d + '" fill="none" stroke="' + t.twist + '" stroke-width="7" stroke-dasharray="2.4 6.5" opacity=".6"/>' + button(s[0] + 4, s[1], 25, t.a) + button(e[0], e[1], 25, t.b)
        + (c.say(null) === null ? T(W / 2 - nx, y - 34, ln, { size: 78, font: c.font("Nanum Pen Script"), fill: t.ink, max: 190 }) + T(W / 2 + nx, y - 34, rn, { size: 78, font: c.font("Nanum Pen Script"), fill: t.ink, max: 190 }) : T(W / 2, y + 52, c.say(""), { size: 60, font: c.font("Nanum Pen Script"), fill: t.ink, max: W - 140 })) + T(W / 2, y + (c.say(null) === null ? 62 : 94), c.sub, { size: 38, font: c.font("Nanum Pen Script"), fill: t.ink, ls: 2 }),
    };
  },
};

const trip = {
  id: "trip", name: "찾아가기", group: "app", fonts: ["Jua"],
  about: "지도 위 점선을 따라 거북이부터 빛까지 달려가요. 줄이 바뀌면 달리는 방향도 바뀌고, 끝에서 두 집이 만나요.",
  over: "수단 스티커가 사진 가장자리에 걸쳐요",
  tones: [
    { name: "낮", land: "#f1eedd", park: "#cfe3b4", water: "#a9d3e8", road: "#ffffff", edge: "#ddd6c0", ink: INK, line: "#d2453b" },
    { name: "밤", land: "#2c3450", park: "#34504f", water: "#1d4668", road: "#46507a", edge: "#232a43", ink: "#f4efe2", line: "#ff8374" },
  ],
  grid: { top: 104, side: 62, bottom: 300, gx: 52, gy: 104, r: 20 },
  draw(c) {
    const { W, H, t, text, foot, R } = c, y = foot.y + 116;
    const w = weave(c, { foot: y, wob: 12 }), endX = c.strip ? 96 : 210, last = w.marks.at(-1), goal = last.dir > 0 ? W - endX : endX;
    const cutAt = w.pts.findIndex((p, i) => i > w.pts.length - 9 && (last.dir > 0 ? p[0] > goal - 20 : p[0] < goal + 20)), d = spline([...w.pts.slice(0, cutAt), [goal, y]]);
    const roads = [...times(Math.round(W / 190), i => "M" + (i * 190 + 34) + " -20L" + (i * 190 + 34 + R.to(-60, 60)) + " " + (H + 20)), ...times(11, i => "M-20 " + (i * 176 + 52) + "L" + (W + 20) + " " + (i * 176 + 52 + R.to(-50, 50))), "M-20 " + H * 0.34 + "L" + (W + 20) + " " + H * 0.86].join("");
    const kinds = ["turtle", "rabbit", "train", "plane", "rocket", "light"];
    const badge = (k, x, yy, dir, s = 1) => C(x + 3, yy + 6, 50 * s, "#000", 'opacity=".16"') + C(x, yy, 50 * s, "#fffdf8", 'stroke="' + INK + '" stroke-width="4.5"') + '<g transform="translate(' + n(x) + " " + n(yy) + ") scale(" + 1.72 * s * dir + " " + 1.72 * s + ') translate(-24 -24)" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + ART.trav[k] + "</g>";
    const house = (svg, x) => '<g transform="translate(' + (x - 57) + " " + (y - 84) + ') scale(2.4)" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + svg + "</g>";
    const flip = w.marks.at(-1).dir < 0, spots = w.marks.slice(0, -1).map((m, i) => ({ ...m, k: kinds[i] })), hx = c.strip ? 96 : 210;
    const extra = c.strip ? [] : w.marks.slice(0, -1).map((m, i) => ({ x: W / 2 + m.dir * W * 0.31, y: m.y, dir: m.dir, k: ["bolt", "pigeon", "eagle"][i] }));
    const [lh, rh] = flip ? [ART.homeB, ART.homeA] : [ART.homeA, ART.homeB], [ln, rn] = flip ? [text.b, text.a] : [text.a, text.b];
    return {
      back: B(0, 0, W, H, t.land) + times(9, i => { const x = R.to(0, W), yy = (i / 9) * H + R.to(0, 100); return P(rr(x - 100, yy - 60, R.to(140, 260), R.to(110, 200), 40), t.park); }).join("") + L("M" + W * 0.72 + " -40C" + W * 0.5 + " " + H * 0.2 + " " + W * 1.12 + " " + H * 0.34 + " " + W * 0.86 + " " + H * 0.55 + "S" + W * 0.1 + " " + H * 0.76 + " " + W * 0.2 + " " + (H + 40), t.water, 84) + L(roads, t.edge, 24) + L(roads, t.road, 17) + c.cells.map(q => P(box(grow({ ...q, x: q.x + 4, y: q.y + 9 }, 10), 28), "#000", 'opacity=".16"') + P(box(grow(q, 10), 28), "#fffdf8", 'stroke="' + INK + '" stroke-width="4"')).join(""),
      front: L(d, "#fffdf8", 15, 'opacity=".9"') + L(d, t.line, 8, 'stroke-dasharray=".1 19"') + extra.map(m => badge(m.k, m.x, m.y, m.dir, 0.84)).join("") + spots.map(m => badge(m.k, m.x, m.y, m.dir)).join("")
        + house(lh, hx) + house(rh, W - hx) + badge(kinds[5], W / 2, y - 10, flip ? -1 : 1, 0.96)
        + [[hx, ln], [W - hx, rn]].map(([x, s]) => T(x, y + 76, s, { size: 42, font: c.font("Jua"), fill: t.ink, max: 170, more: 'stroke="' + t.land + '" stroke-width="10" paint-order="stroke" stroke-linejoin="round"' })).join("")
        + T(W / 2, y + 112, c.say("우리 사이 0km"), { size: c.strip ? 42 : 56, font: c.font("Jua"), fill: t.line, more: 'stroke="' + t.land + '" stroke-width="10" paint-order="stroke" stroke-linejoin="round"' }) + T(W / 2, y + 156, c.sub, { size: 28, font: c.font("Jua"), fill: t.ink, more: 'stroke="' + t.land + '" stroke-width="8" paint-order="stroke"' }),
    };
  },
};

const diary = {
  id: "diary", name: "끄적끄적", group: "app", fonts: ["Gaegu"],
  about: "공책에 사진을 붙이고 옆에 끄적인 하루. 마스킹 테이프와 낙서가 칸마다 다르게 놓이고 사진도 조금씩 삐뚤어요.",
  over: "테이프와 낙서가 사진을 덮어요",
  tones: [
    { name: "줄 공책", paper: "#fffdf5", rule: "#bcd4e6", margin: "#e79a96", ink: "#3b4a6b", pop: "#e0574b", d1: "#e0574b", d2: "#3b4a6b", kind: "line" },
    { name: "모눈종이", paper: "#fbfcf8", rule: "#c5dccb", margin: "#c5dccb", ink: "#2f5d4c", pop: "#ef8a3c", d1: "#ef8a3c", d2: "#2f5d4c", kind: "grid" },
    { name: "크라프트지", paper: "#c69c6d", rule: "#b98d5e", margin: "#b98d5e", ink: "#fffaf0", pop: "#fff2a8", d1: "#d8503f", d2: "#6b4426", kind: "none" },
  ],
  grid: l => ({ top: 142, left: 104, right: 52, bottom: 268, gx: 50, gy: l.cols === 1 ? 88 : 104, r: 2 }),
  adjust(c) { c.cells.forEach((q, i) => (q.rot = [-1.3, 1.1, 0.8, -1.2, 1.4, -0.7, -1, 1.2, -1.4][i])); },
  draw(c) {
    const { W, H, t, cells, foot, text } = c;
    const tapes = [["#f6b8b0", "#f9d2cc"], ["#a9cfe0", "#d3e8f0"], ["#f5d77f", "#faebb8"], ["#b9d8a4", "#dcedcf"]];
    const tape = (x, y, r, i, w = 128) => at(x, y, 1, r, P("M" + -w / 2 + " -19l5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 3H" + w / 2 + "l-5-5 5-5-5-5 5-5-5-5 5-5-5-5 5-3z", c.ref("tp" + (i % 4)), 'opacity=".9"'));
    const pop = (d, w = 6) => L(d, t.d1, w), ink = (d, w = 5) => L(d, t.d2, w);
    const doodles = [
      (x, y) => at(x, y, 1, 8, pop("M0 20C-34 -4 -22 -34 0 -14C24 -36 36 -2 0 20M5 12C-20 -8 -12 -24 1 -8")),
      (x, y) => at(x, y, 1, -8, L("M-24 20L-14 -14L0 6L14 -16L26 18Q0 26 -24 20M-14 -20v-6M0 -4v-8M15 -22v-6", t.d1, 6)),
      (x, y) => at(x, y, 1, 0, ink(star(0, 0, 27, 5, 0.42)) + ink("M34 -22l8 -7M36 -4l10 1")),
      (x, y) => at(x, y, 1, 0, pop("M-26 0q6 -20 14 0t14 0t14 0t14 0")),
      (x, y) => at(x, y, 1, 10, ink("M0 4a5 5 0 1 0 6 6a12 12 0 1 0 -16 4a20 20 0 1 0 26 -20")),
      (x, y) => at(x, y, 1, -14, pop("M-22 14L18 -12M18 -12l-16 0M18 -12l-6 15")),
    ];
    const says = ["귀여워!", "또 가자", "푸하하", "이 표정!", "좋아", "한 번 더", "최고", "찰칵", "히히"];
    const ruled = t.kind === "none" ? "" : B(0, 0, W, H, c.ref("rule"));
    return {
      defs: tile(c.id("rule"), t.kind === "grid" ? 34 : 60, t.kind === "grid" ? 34 : 48, t.kind === "grid" ? L("M0 .8H34M.8 0V34", t.rule, 1.6) : L("M0 47H60", t.rule, 2.2)) + tapes.map(([a, b], i) => tile(c.id("tp" + i), 18, 18, B(0, 0, 18, 18, a) + (i % 2 ? C(9, 9, 4, b) : B(0, 0, 9, 18, b)), i % 2 ? "" : 'patternTransform="rotate(35)"')).join(""),
      back: B(0, 0, W, H, t.paper) + ruled + (t.kind === "line" ? L("M82 0V" + H + "M88 0V" + H, t.margin, 2) : "") + times(15, i => C(38, 62 + i * 120, 15, "#8d8578", 'opacity=".55"') + C(39.5, 64.5 + i * 120, 13.5, t.kind === "none" ? "#8a6440" : "#e9e4d8")).join("") + cells.map(q => turn(q, P(box(grow({ ...q, x: q.x + 5, y: q.y + 9 }, 13, 58)), "#000", 'opacity=".15"') + P(box(grow(q, 13, 58)), "#fff") + T(q.x + q.w * (q.i % 2 ? 0.62 : 0.4), q.y + q.h + 45, says[q.i], { size: 44, font: "Gaegu", weight: 700, fill: "#3b4a6b", rot: q.i % 2 ? -2 : 2 }))).join("")
        + T(108, 96, "오늘의 우리", { size: 66, font: "Gaegu", weight: 700, fill: t.ink, anchor: "start" }) + L("M108 114q70 -12 150 -3t150 -4", t.pop, 7, 'opacity=".75"') + (c.strip ? "" : T(W - 60, 92, text.date, { size: 44, font: "Gaegu", weight: 700, fill: t.ink, anchor: "end" })),
      front: cells.map((q, i) => turn(q, tape(q.x + q.w * (i % 2 ? 0.7 : 0.3), q.y - 10, i % 2 ? 5 : -6, i) + (i % 3 === 0 ? tape(q.x + q.w - 2, q.y + q.h + 44, -42, i + 1, 104) : ""))).join("")
        + cells.map((q, i) => doodles[i % 6](q.x + (i % 2 ? 34 : q.w - 44), q.y + q.h + 12)).join("")
        + T(foot.cx + 26, foot.y + 172, c.say(josa(text.a, "이랑", "랑") + " " + text.b), { size: c.strip ? 78 : 96, font: c.font("Gaegu"), weight: 700, fill: t.ink, max: W - 190 }) + (c.say("x") ? at(foot.cx + 26, foot.y + 194, 1, 0, L("M-150 0q38 -14 74 0t74 0t74 0t74 -2", t.pop, 7)) : "") + (c.strip ? T(foot.cx + 26, H - 16, c.sub, { size: 30, font: c.font("Gaegu"), weight: 700, fill: t.ink }) : ""),
    };
  },
};

const BITS = {
  zig: ["#...........", ".#.........#", "..#.......#.", "...#.....#..", "....#...#...", ".....#.#....", "......#....."],
  dash: ["##..##..##.."],
  heart: [".##...##....", "####.####...", "#########...", "#########...", ".#######....", "..#####.....", "...###......", "....#......."],
  flake: [".....#......", "..#..#..#...", "...#.#.#....", ".#..###..#..", "..#######...", ".#..###..#..", "...#.#.#....", "..#..#..#...", ".....#......"],
};
const knit = {
  id: "knit", name: "실타래 니트", group: "app", fonts: ["Gaegu"],
  about: "한 코씩 짠 겨울 스웨터. 사진 둘레는 고무뜨기로 마감하고 아래에 실타래와 이름표를 달았어요.",
  over: "실타래와 풀린 실이 마지막 사진에 걸쳐요",
  tones: [
    { name: "빨강", base: "#b93a35", stitch: "#d2504a", a: "#fff6e6", b: "#7fae8a", rib: "#fff1dc", rib2: "#e6cfae", ball: "#7fae8a", ball2: "#5c8a68", tag: "#fbf3e2", ink: "#7a2a26" },
    { name: "남색", base: "#27355c", stitch: "#374877", a: "#f4efe3", b: "#e79bab", rib: "#e8e1d0", rib2: "#c5bca6", ball: "#e07a86", ball2: "#b95665", tag: "#fbf6ea", ink: "#27355c" },
    { name: "오트밀", base: "#dccbb0", stitch: "#ebdec8", a: "#a8563f", b: "#5f7f6b", rib: "#a8563f", rib2: "#87402d", ball: "#c4463c", ball2: "#94322a", tag: "#fffaf0", ink: "#5d4632" },
  ],
  grid: { top: 122, side: 78, bottom: 320, gx: 74, gy: 74, r: 8 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, sw = 20, sh = 15;
    const V = (x, y) => "M" + x + " " + y + "l10 11v11.4l-10 -11zM" + (x + 20) + " " + y + "l-10 11v11.4l10 -11z";
    const rows = (bits, y0) => { let d = ""; bits.forEach((row, r) => { for (let x = 0; x * sw < W; x++) if (row[x % 12] === "#") d += V(x * sw, y0 + r * sh); }); return d; };
    const y1 = Math.ceil((foot.y + 34) / sh) * sh, dots = [];
    for (let y = 8; y * sh < H; y += 4) for (let x = (y / 4) % 2 ? 1 : 3; x * sw < W; x += 4) dots.push(V(x * sw, y * sh));
    const band = P(rows(BITS.zig, 0) + rows(BITS.dash, 7 * sh), t.a), foots = P(rows(BITS.dash, y1), t.b) + P(rows(c.t.name === "남색" ? BITS.flake : BITS.heart, y1 + 2 * sh), t.a) + P(rows(BITS.dash, y1 + 12 * sh), t.b) + P(rows(BITS.zig, y1 + 13 * sh), t.a);
    const bx = 82, by = H - 86, tw = c.strip ? 300 : 420, tx = W / 2 - tw / 2 + (c.strip ? 56 : 0), ty = y1 + 40;
    return {
      defs: tile(c.id("st"), sw, sh, B(0, 0, sw, sh, t.base) + P(V(0, 0) + V(0, -sh), t.stitch)) + tile(c.id("rib"), 14, 14, B(0, 0, 14, 14, t.rib2) + B(1.5, 0, 10, 14, t.rib, 'rx="3"')) + tile(c.id("ribv"), 14, 14, B(0, 0, 14, 14, t.rib2) + B(0, 1.5, 14, 10, t.rib, 'rx="3"')),
      back: B(0, 0, W, H, c.ref("st")) + P(dots.join(""), t.a, 'opacity=".55"') + B(0, 0, W, 8 * sh, c.ref("st")) + band + B(0, y1 - sh, W, H - y1 + sh, c.ref("st")) + foots
        + cells.map(q => { const o = grow(q, 24); return P(box({ ...o, x: o.x + 3, y: o.y + 8 }, 16), "#000", 'opacity=".22"') + B(o.x, o.y, o.w, 26, c.ref("rib"), 'rx="10"') + B(o.x, o.y + o.h - 26, o.w, 26, c.ref("rib"), 'rx="10"') + B(o.x, o.y + 20, 26, o.h - 40, c.ref("ribv")) + B(o.x + o.w - 26, o.y + 20, 26, o.h - 40, c.ref("ribv")) + P(box(grow(q, 3), 9), "#000", 'opacity=".25"'); }).join(""),
      front: (c.blank ? "" : P(rr(tx + 3, ty + 7, tw, 128, 10), "#000", 'opacity=".22"') + P(rr(tx, ty, tw, 128, 10), t.tag) + '<path d="' + rr(tx + 10, ty + 10, tw - 20, 108, 5) + '" fill="none" stroke="' + t.ink + '" stroke-width="3" stroke-dasharray="11 8" opacity=".55"/>') + T(tx + tw / 2, ty + 68, c.names, { size: 48, font: c.font("Gaegu"), weight: 700, fill: t.ink, max: tw - 60 }) + T(tx + tw / 2, ty + 102, c.sub, { size: 28, font: c.font("Gaegu"), weight: 700, fill: t.ink })
        + L("M" + (bx + 50) + " " + (by + 44) + "C" + (bx + 130) + " " + (H + 6) + " " + (W * 0.55) + " " + (H - 60) + " " + (W * 0.7) + " " + (H - 30) + "S" + (W - 30) + " " + (H - 70) + " " + (W + 20) + " " + (H - 34), "#000", 10, 'opacity=".18" transform="translate(1 6)"') + L("M" + (bx + 50) + " " + (by + 44) + "C" + (bx + 130) + " " + (H + 6) + " " + (W * 0.55) + " " + (H - 60) + " " + (W * 0.7) + " " + (H - 30) + "S" + (W - 30) + " " + (H - 70) + " " + (W + 20) + " " + (H - 34), t.ball, 9)
        + at(bx, by, 1, 0, L("M-20 40L70 -128M34 42L-44 -118", "#8a6440", 9) + C(70, -128, 9, "#f6cf5f") + C(-44, -118, 9, "#f6cf5f") + E(4, 66, 66, 12, "#000", 'opacity=".2"') + C(0, 0, 66, t.ball) + '<clipPath id="' + c.id("ball") + '">' + C(0, 0, 66, "#000") + "</clipPath>" + G(times(7, i => L("M-80 " + (-50 + i * 15) + "Q0 " + (-96 + i * 15) + " 80 " + (-26 + i * 15), t.ball2, 4, 'opacity=".75"')).join("") + times(6, i => L("M" + (-66 + i * 15) + " 80Q" + (-10 + i * 15) + " 20 " + (-6 + i * 12) + " -10", t.ball2, 4, 'opacity=".6"')).join("") + E(-22, -28, 24, 14, "#fff", 'opacity=".25" transform="rotate(-35 -22 -28)"'), 'clip-path="' + c.ref("ball") + '"')),
    };
  },
};

export default [thread, trip, diary, knit];
