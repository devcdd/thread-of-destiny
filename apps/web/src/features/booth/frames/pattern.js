// 무늬가 주인공인 프레임
import { B, C, E, G, L, P, T, around, at, box, grow, heart, lin, n, perf, rad, rr, scallop, spline, star, tile, times, use } from "./kit.js";

const gingham = {
  id: "gingham", name: "과일 깅엄", group: "pattern", fonts: ["Yeon Sung"],
  about: "소풍 돗자리 체크에 레이스를 두르고 리본 묶은 과일을 달았어요. 색을 바꾸면 과일도 바뀌어요.",
  over: "과일과 리본이 사진 모서리를 덮어요",
  tones: [
    { name: "체리", bg: "#fffaf5", line: "#e0505a", fruit: "cherry", bow: "#d2333f", bow2: "#a8232e", ink: "#b02733" },
    { name: "블루베리", bg: "#f8fbff", line: "#6d93cf", fruit: "blue", bow: "#f2b7c6", bow2: "#d98ba0", ink: "#3f5f9c" },
    { name: "레몬", bg: "#fffef2", line: "#f3cb3f", fruit: "lemon", bow: "#6fae8a", bow2: "#4c8566", ink: "#a37a0a" },
  ],
  grid: { top: 92, side: 76, bottom: 262, gx: 66, gy: 66, r: 16 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = 64;
    const bow = (x, y, k, r = 0) => at(x, y, k, r, P("M-6 8C-22 30 -34 52 -44 74L-26 66L-16 80C-8 54 0 30 4 10zM6 8C22 30 34 52 44 74L26 66L16 80C8 54 0 30 -4 10z", t.bow2) + P("M0 0C-22 -34 -62 -40 -66 -16C-70 14 -30 26 0 6zM0 0C22 -34 62 -40 66 -16C70 14 30 26 0 6z", t.bow) + L("M-12 0C-30 -10 -42 -14 -54 -12M12 0C30 -10 42 -14 54 -12M-12 6C-28 8 -38 8 -48 4M12 6C28 8 38 8 48 4", t.bow2, 3) + P(rr(-13, -13, 26, 28, 10), t.bow) + L("M-5 -8v18M5 -8v18", t.bow2, 2.4));
    const leaf = (x, y, r, k = 1) => at(x, y, k, r, P("M0 0C14 -26 44 -30 66 -14C50 10 22 14 0 0z", "#5f9e5a") + L("M4 0C24 -6 40 -10 58 -13", "#3f7a41", 3));
    const ball = (x, y, r, a, b) => C(x, y, r, a) + P("M" + (x - r) + " " + y + "a" + r + " " + r + " 0 0 0 " + 2 * r + " 0a" + r * 1.3 + " " + r * 1.1 + " 0 0 1 " + -2 * r + " 0", b, 'opacity=".5"') + E(x - r * 0.36, y - r * 0.4, r * 0.26, r * 0.16, "#fff", 'opacity=".85" transform="rotate(-35 ' + (x - r * 0.36) + " " + (y - r * 0.4) + ')"');
    const fruit = {
      cherry: L("M0 -40C-10 0 -26 20 -32 44M0 -40C10 -4 30 10 36 34", "#5a7a3a", 5) + leaf(2, -40, 8, 0.9) + ball(-34, 66, 28, "#d8313d", "#8f1622") + ball(38, 58, 28, "#e23c48", "#8f1622"),
      blue: leaf(-4, -6, -24) + leaf(-2, -4, 196, 0.9) + [[-26, 26], [26, 22], [0, 58]].map(([x, y]) => ball(x, y, 27, "#5a78b8", "#2c4077") + P(star(x + 3, y - 4, 11, 5, 0.5), "#2c4077")).join(""),
      lemon: leaf(6, -26, -16) + leaf(0, -24, 188, 0.86) + at(0, 24, 1, -24, P("M-56 0C-50 -8 -46 -14 -38 -22C-16 -42 20 -40 38 -20C46 -12 50 -6 58 0C50 6 46 12 38 20C20 40 -16 42 -38 22C-46 14 -50 8 -56 0z", "#f8d64a") + P("M-44 14C-20 30 20 28 44 12C24 42 -18 44 -38 22z", "#e0ab1f", 'opacity=".6"') + E(-10, -18, 16, 7, "#fff", 'opacity=".7" transform="rotate(-12 -10 -18)"')),
    }[t.fruit];
    const lace = q => { const o = grow(q, 22), m = grow(q, 13); return P(scallop({ ...o, x: o.x + 3, y: o.y + 7 }, 31), "#000", 'opacity=".14"') + P(scallop(o, 31), "#fff") + around(grow(q, 27), 31, (x, y) => C(x, y, 4.4, t.line, 'opacity=".55"')) + '<path d="' + box(m, 20) + '" fill="none" stroke="' + t.line + '" stroke-width="2.6" stroke-dasharray="7 7" opacity=".6"/>'; };
    const spots = cells.filter(q => (c.strip ? true : (q.row + q.col) % 2 === 1));
    const lw = c.strip ? 400 : 560, ly = foot.y + 142;
    return {
      defs: tile(c.id("g"), s, s, B(0, 0, s, s, t.bg) + B(0, 0, s / 2, s, t.line, 'opacity=".42"') + B(0, 0, s, s / 2, t.line, 'opacity=".42"') + L("M0 6H64M0 14H64M0 22H64", "#fff", 1.4, 'opacity=".25"')) + '<g id="' + c.id("f") + '">' + fruit + "</g>",
      back: B(0, 0, W, H, c.ref("g")) + cells.map(lace).join(""),
      front: spots.map((q, i) => { const right = c.strip ? i % 2 === 0 : q.col === c.L.cols - 1 || i % 2 === 0, x = right ? q.x + q.w - 12 : q.x + 12; return use(c.id("f"), x, q.y + q.h - 52, 0.92, right ? 8 : -8) + bow(x, q.y + q.h - 90, 0.62, right ? 8 : -8); }).join("")
        + (c.blank ? "" : G(P(scallop({ x: W / 2 - lw / 2 + 4, y: ly - 58, w: lw, h: 132 }, 33), "#000", 'opacity=".14"') + P(scallop({ x: W / 2 - lw / 2, y: ly - 66, w: lw, h: 132 }, 33), "#fff") + '<path d="' + rr(W / 2 - lw / 2 + 12, ly - 54, lw - 24, 108, 14) + '" fill="none" stroke="' + t.line + '" stroke-width="3" stroke-dasharray="8 8" opacity=".7"/>') + bow(W / 2 - lw / 2, ly - 48, 0.72, -14) + bow(W / 2 + lw / 2, ly - 48, 0.72, 14))
        + T(W / 2, ly + 6, c.names, { size: 58, font: c.font("Yeon Sung"), fill: t.ink, max: lw - 80 }) + T(W / 2, ly + 42, c.sub, { size: 28, font: c.font("Yeon Sung"), fill: t.ink }),
    };
  },
};

const jogakbo = {
  id: "jogakbo", name: "조각보", group: "pattern", fonts: ["Song Myung"], seed: 23,
  about: "모시 조각을 이어 붙인 보자기. 조각마다 올이 비치고 쌈솔 바느질 자국이 남아 있어요. 옆에 노리개를 늘어뜨렸어요.",
  over: "노리개 술이 사진 끝을 살짝 스쳐요",
  tones: [
    { name: "봄 모시", list: ["#f0e6cf", "#e9d3b0", "#f2c9b8", "#e7a59b", "#cfdcc0", "#a9c5a8", "#f3dd9b", "#dfe4e2", "#c7d5dd"], seam: "#fbf5e6", dark: "#8a6f50", ink: "#5a4030", tassel: "#c4463c", jade: "#8fbf9f" },
    { name: "쪽빛", list: ["#dfe8ec", "#b5cbd8", "#7fa3bd", "#4d7597", "#2f5478", "#1f3c5c", "#e9ecdf", "#a6bcc0", "#93b3c9"], seam: "#f3f6f3", dark: "#1b3048", ink: "#1f3c5c", tassel: "#e0b64a", jade: "#e8efe6" },
    { name: "색동", list: ["#d8443c", "#f2b632", "#2d6aa8", "#3f9468", "#f4ede0", "#e88aa0", "#7a4a92", "#f0d9b0", "#e96f3a"], seam: "#fff8ea", dark: "#3a2a24", ink: "#3a2a24", tassel: "#2d6aa8", jade: "#f4ede0" },
  ],
  grid: { top: 78, side: 78, bottom: 250, gx: 44, gy: 44, r: 0 },
  draw(c) {
    const { W, H, t, R, foot, text } = c, bits = [];
    const cut = (x, y, w, h, d) => {
      if ((w < 170 && h < 170) || (d > 2 && w < 260 && h < 260 && R() < 0.28)) return bits.push([x, y, w, h]);
      const k = R.to(0.32, 0.68);
      if (w > h * (0.8 + R() * 0.5)) { cut(x, y, w * k, h, d + 1); cut(x + w * k, y, w * (1 - k), h, d + 1); } else { cut(x, y, w, h * k, d + 1); cut(x, y + h * k, w, h * (1 - k), d + 1); }
    };
    cut(0, 0, W, H, 0);
    let last = "";
    const hue = () => { let k = R.pick(t.list); while (k === last) k = R.pick(t.list); return (last = k); };
    const patch = ([x, y, w, h]) => {
      const f = B(x, y, w, h, hue()), q = R();
      const tri = q < 0.2 && w > 60 && h > 60 ? P("M" + n(x) + " " + n(y) + "h" + n(w) + "L" + n(x) + " " + n(y + h) + "z", hue()) + L("M" + n(x + w) + " " + n(y) + "L" + n(x) + " " + n(y + h), t.seam, 6) + L("M" + n(x + w) + " " + n(y) + "L" + n(x) + " " + n(y + h), t.dark, 1.6, 'stroke-dasharray="7 6" opacity=".55"') : "";
      return f + tri;
    };
    const lines = bits.map(([x, y, w, h]) => "M" + n(x) + " " + n(y) + "h" + n(w) + "M" + n(x) + " " + n(y) + "v" + n(h)).join("");
    const cord = W - 40, nor = (x, y) => at(x, y, 1, 0, L("M0 -300V-60", t.tassel, 6) + L("M0 -60C-34 -92 -46 -40 0 -44C46 -40 34 -92 0 -60C-26 -30 -52 -6 -20 4C0 8 0 -20 0 -30C0 -20 0 8 20 4C52 -6 26 -30 0 -60", t.tassel, 7) + C(0, 30, 21, "none", 'stroke="' + t.jade + '" stroke-width="13"') + C(0, 30, 27, "none", 'stroke="#000" stroke-opacity=".15" stroke-width="2"') + L("M0 4V20M0 40V62", t.tassel, 6) + P("M-13 60h26l3 22h-32z", "#e2b04a") + P("M-16 82h32l5 150q-21 8 -42 0z", t.tassel) + times(7, i => L("M" + (-12 + i * 4) + " 86L" + (-17 + i * 5.6) + " 232", "#000", 1.4, 'opacity=".22"')).join(""));
    return {
      defs: tile(c.id("w"), 6, 6, L("M0 1.5H6M0 4.5H6", "#fff", 0.9, 'opacity=".34"') + L("M1.5 0V6M4.5 0V6", "#000", 0.8, 'opacity=".1"')),
      back: bits.map(patch).join("") + L(lines, t.dark, 13, 'opacity=".16"') + L(lines, t.seam, 9) + '<path d="' + lines + '" fill="none" stroke="' + t.dark + '" stroke-width="1.6" stroke-dasharray="7 6" opacity=".5"/>' + B(0, 0, W, H, c.ref("w"))
        + c.cells.map(q => P(box(grow({ ...q, x: q.x + 3, y: q.y + 6 }, 15)), "#000", 'opacity=".18"') + P(box(grow(q, 15)), t.seam) + '<path d="' + box(grow(q, 8)) + '" fill="none" stroke="' + t.dark + '" stroke-width="2" stroke-dasharray="9 7" opacity=".7"/>').join("")
        + (c.blank ? "" : P(rr(W / 2 - 190, foot.y + 62, 380, 136), "#000", 'opacity=".16" transform="translate(3 6)"') + P(rr(W / 2 - 190, foot.y + 62, 380, 136), t.seam) + '<path d="' + rr(W / 2 - 180, foot.y + 72, 360, 116) + '" fill="none" stroke="' + t.dark + '" stroke-width="2" stroke-dasharray="9 7" opacity=".7"/>')
        + T(W / 2, foot.y + 136, c.say(text.a + " · " + text.b), { size: 56, font: c.font("Song Myung"), fill: t.ink, max: 320 }) + T(W / 2, foot.y + 174, c.sub, { size: 26, font: c.font("Song Myung"), fill: t.ink, ls: 2 }),
      front: G(nor(cord + 3, 306), 'opacity=".18"') + nor(cord, 300),
    };
  },
};

const najeon = {
  id: "najeon", name: "자개", group: "pattern", fonts: ["Song Myung"], seed: 5,
  about: "옻칠한 자개장. 조개껍데기 빛이 보라, 분홍, 청록으로 바뀌는 모란과 넝쿨, 나비를 박아 넣었어요.",
  over: "모란과 나비가 사진 귀퉁이에 앉아요",
  tones: [
    { name: "흑칠", a: "#1d1715", b: "#0c0908", glow: "#5a4238" },
    { name: "주칠", a: "#7d1f19", b: "#4c0f0c", glow: "#c25a48" },
    { name: "청칠", a: "#123a3c", b: "#081f22", glow: "#3f8280" },
  ],
  grid: { top: 108, side: 92, bottom: 286, gx: 60, gy: 60, r: 6 },
  draw(c) {
    const { W, H, t, R, cells, foot, text } = c;
    const sheen = [["#f7e9f3", "#c9b6ee", "#9fe0dc", "#f6d5e4"], ["#d6f4ec", "#8fcfe0", "#d9b8ec", "#fdf1dc"], ["#fdf0e2", "#f3b9cf", "#b9c8f4", "#c6f0e0"], ["#e9f3ff", "#a9dcd0", "#f0c4e0", "#dfe3ff"]];
    const pearl = i => c.ref("s" + (i % 4)), dark = t.b;
    const petal = "M0 0C-26 -14 -34 -48 -14 -62L0 -54L14 -62C34 -48 26 -14 0 0z";
    const peony = (x, y, s, r = 0) => at(x, y, s, r, times(8, i => at(0, 0, 1.18, i * 45, P(petal, pearl(i), 'stroke="' + dark + '" stroke-width="2.4"') + L("M0 -12V-48M-8 -16C-14 -28 -16 -38 -13 -50M8 -16C14 -28 16 -38 13 -50", dark, 1.3, 'opacity=".6"'))).join("") + times(6, i => at(0, 0, 0.72, i * 60 + 20, P(petal, pearl(i + 1), 'stroke="' + dark + '" stroke-width="3"'))).join("") + C(0, 0, 15, pearl(2), 'stroke="' + dark + '" stroke-width="2.4"') + times(7, i => C(8.4 * Math.cos(i * 0.9), 8.4 * Math.sin(i * 0.9), 2, dark)).join(""));
    const leaf = (x, y, s, r, i) => at(x, y, s, r, P("M0 0C10 -20 34 -24 54 -8C36 12 12 14 0 0z", pearl(i)) + L("M4 -1C20 -6 34 -8 48 -8M16 -5l6 -9M28 -7l6 -8M18 -4l8 7M30 -6l8 6", dark, 1.5));
    const bloom = (x, y, s, i) => at(x, y, s, i * 31, times(5, k => at(0, 0, 1, k * 72, E(0, -13, 8.6, 12, pearl(k + i), 'stroke="' + dark + '" stroke-width="1.6"'))).join("") + C(0, 0, 5, dark) + C(0, 0, 3, pearl(1)));
    const butterfly = (x, y, s, r) => at(x, y, s, r, [1, -1].map(m => '<g transform="scale(' + m + ' 1)">' + P("M4 -4C20 -52 72 -58 76 -30C78 -6 40 6 6 4z", pearl(1), 'stroke="' + dark + '" stroke-width="2"') + P("M4 4C30 4 58 18 50 40C40 58 12 40 4 10z", pearl(2), 'stroke="' + dark + '" stroke-width="2"') + L("M14 -8C30 -26 48 -36 64 -36M14 -4C34 -14 50 -18 66 -20M12 10C24 16 34 24 40 36", dark, 1.8) + C(58, -32, 6, dark) + C(58, -32, 3.4, pearl(3)) + "</g>").join("") + E(0, 4, 4.6, 24, pearl(0), 'stroke="' + dark + '" stroke-width="1.6"') + L("M-2 -18C-8 -34 -16 -42 -24 -44M2 -18C8 -34 16 -42 24 -44", pearl(3), 2.4));
    const vine = (x0, y0, x1, y1, amp, k) => {
      const len = Math.hypot(x1 - x0, y1 - y0), m = Math.round(len / 62), ux = (x1 - x0) / len, uy = (y1 - y0) / len, pts = times(m + 1, i => { const q = (i / m) * len, a = amp * Math.sin(i * 1.57); return [x0 + ux * q - uy * a, y0 + uy * q + ux * a]; });
      const deg = (Math.atan2(uy, ux) * 180) / Math.PI;
      return '<path d="' + spline(pts) + '" fill="none" stroke="' + pearl(k) + '" stroke-width="5" stroke-dasharray="17 1.8"/>' + pts.map(([x, y], i) => (i % 4 === 2 ? bloom(x, y, 1, i) : leaf(x, y, 0.62, deg + (i % 2 ? -52 : 46), i))).join("");
    };
    const s = 28, a = cells[0], z = cells.at(-1), inlay = q => { const o = grow(q, 12), i = grow(q, 5); return '<path d="' + box(o, 5) + '" fill="none" stroke="' + pearl(q.i) + '" stroke-width="7" stroke-dasharray="25 2.4"/><path d="' + box(i, 5) + '" fill="none" stroke="' + pearl(q.i + 2) + '" stroke-width="1.6"/>'; };
    const fy = foot.y + 156, px = c.strip ? 92 : 170;
    return {
      defs: sheen.map((k, i) => lin(c.id("s" + i), k.map((h, j) => [j / 3, h]), 'x1="' + (i % 2) + '" y1="0" x2="' + (1 - (i % 2)) + '" y2="1"')).join("") + lin(c.id("bg"), [[0, t.a], [0.5, t.b], [1, t.a]], 'x1="0" y1="0" x2="1" y2="1"') + rad(c.id("gl"), [[0, t.glow, 0.55], [1, t.glow, 0]]),
      back: B(0, 0, W, H, c.ref("bg")) + E(W * 0.2, H * 0.08, W * 0.7, 300, c.ref("gl")) + E(W * 0.9, H * 0.92, W * 0.7, 340, c.ref("gl")) + times(c.strip ? 60 : 130, () => B(R.to(0, W), R.to(0, H), R.to(2, 5), R.to(2, 5), pearl(Math.floor(R() * 4)), 'opacity=".5"')).join("") + '<path d="' + rr(s, s, W - 2 * s, H - 2 * s, 4) + '" fill="none" stroke="' + pearl(0) + '" stroke-width="5" stroke-dasharray="33 2.4"/>'
        + vine(60, 100, 60, foot.y + 20, 11, 1) + vine(W - 60, 100, W - 60, foot.y + 20, 11, 3) + vine(90, 66, W - 90, 66, 9, 2) + cells.map(inlay).join(""),
      front: peony(px, fy, 1.16) + peony(W - px, fy, 1.16, 20) + leaf(px + 66, fy + 48, 1.1, 24, 1) + leaf(px + 74, fy - 34, 0.9, -30, 2) + leaf(W - px - 66, fy + 48, 1.1, 156, 0) + leaf(W - px - 74, fy - 34, 0.9, 210, 3) + leaf(px - 12, fy - 70, 1, -70, 3) + leaf(W - px + 12, fy - 70, 1, -110, 1)
        + butterfly(z.x + z.w - 34, z.y + 6, 0.82, 24) + (c.strip ? "" : butterfly(a.x + 20, a.y + a.h - 4, 0.72, -28))
        + T(W / 2, fy + 14, c.say(text.a + " · " + text.b), { size: c.strip ? 50 : 76, font: c.font("Song Myung"), fill: pearl(1), max: W - px * 2 - 160 }) + T(W / 2, fy + 60, c.sub, { size: c.strip ? 25 : 34, font: c.font("Song Myung"), fill: pearl(3), ls: 2 }),
    };
  },
};

const azulejo = {
  id: "azulejo", name: "파란 타일", group: "pattern", fonts: ["Gowun Batang"],
  about: "햇볕 드는 골목의 채색 타일. 유약 광택과 줄눈까지 그렸고, 이름은 거리 표지판처럼 아래 타일에 적어요.",
  over: "레몬 가지가 사진 두 귀퉁이에 걸려요",
  tones: [
    { name: "코발트", bg: "#f8fafb", a: "#1f4e9e", b: "#6d9bd6", c: "#f0b93a", grout: "#cbd5db" },
    { name: "올리브", bg: "#fcfaf0", a: "#4d6b35", b: "#a3b973", c: "#dc7b3e", grout: "#d8d5c2" },
    { name: "벽돌", bg: "#fdf7ef", a: "#a8432e", b: "#e59a72", c: "#2f7a86", grout: "#dfd1c2" },
  ],
  grid: { top: 92, side: 78, bottom: 262, gx: 60, gy: 60, r: 0 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = 100;
    const quarter = P("M50 50C42 34 42 20 50 8C58 20 58 34 50 50z", t.a) + P("M50 50C52 38 60 28 74 26C72 40 62 48 50 50z", t.b) + P("M0 0h30A30 30 0 0 1 0 30z", t.a) + P("M0 0h19A19 19 0 0 1 0 19z", t.c) + P("M0 0h9A9 9 0 0 1 0 9z", t.bg) + L("M36 0A36 36 0 0 1 0 36", t.b, 3) + C(50, 3, 4, t.c) + L("M38 14q6 8 2 18M62 14q-6 8 -2 18", t.b, 2.6);
    const rope = q => { const o = grow(q, 25), f = grow(q, 12.5); return P(box(o), t.bg) + '<path d="' + box(grow(q, 23)) + '" fill="none" stroke="' + t.a + '" stroke-width="4"/>' + around(f, 27, (x, y, r) => at(x, y, 1, r, P("M-13 6C-8 -8 4 -9 13 -6C8 8 -4 9 -13 6z", t.b) + L("M-11 5C-4 1 4 -2 11 -5", t.a, 2))) + '<path d="' + box(grow(q, 3)) + '" fill="none" stroke="' + t.a + '" stroke-width="6"/>' + [[o.x, o.y], [o.x + o.w - 25, o.y], [o.x, o.y + o.h - 25], [o.x + o.w - 25, o.y + o.h - 25]].map(([x, y]) => B(x, y, 25, 25, t.a) + C(x + 12.5, y + 12.5, 6, t.c)).join(""); };
    const leaf = (x, y, k, r) => at(x, y, k, r, P("M0 0C18 -26 54 -28 82 -8C56 16 22 18 0 0z", "#4f7d45") + P("M0 0C26 -6 54 -10 82 -8C56 16 22 18 0 0z", "#38602f") + L("M4 0C28 -4 52 -8 76 -8", "#a9c890", 2));
    const lemon = (x, y, r, k = 1) => at(x, y, k, r, P("M-62 0C-54 -8 -50 -16 -42 -26C-18 -48 22 -46 42 -24C50 -14 54 -8 64 0C54 8 50 14 42 24C22 46 -18 48 -42 26C-50 16 -54 8 -62 0z", "#f7cf3d") + P("M-46 20C-20 32 22 30 50 12C28 46 -16 48 -42 26z", "#dd9f1c", 'opacity=".65"') + E(-12, -20, 18, 8, "#fff", 'opacity=".65" transform="rotate(-12 -12 -20)"'));
    const branch = (x, y, k, r) => at(x, y, k, r, L("M-20 -60C10 -30 30 0 40 40M10 -30C40 -40 70 -30 90 -10", "#6b5a35", 6) + leaf(-10, -46, 0.9, 150) + leaf(4, -40, 0.9, -60) + leaf(36, -34, 0.9, -34) + leaf(40, 30, 0.9, 60) + leaf(80, -14, 0.8, 10) + lemon(-4, 24, 64, 0.84) + lemon(78, 26, 20, 0.84) + C(30, -4, 7, "#fff") + times(5, i => at(34, -10, 0.8, i * 72, E(0, -13, 7, 12, "#fffdf6", 'stroke="#e3dcc4" stroke-width="1.4"'))).join("") + C(34, -10, 4.4, "#f0b93a"));
    const pw = c.strip ? 440 : 640, px = W / 2 - pw / 2, py = foot.y + 66, a = cells[0], z = cells.at(-1);
    return {
      defs: '<g id="' + c.id("q") + '">' + quarter + "</g>" + lin(c.id("gz"), [[0, "#fff", 0.55], [0.35, "#fff", 0], [1, "#000", 0.06]], 'x1="0" y1="0" x2="1" y2="1"') + tile(c.id("t"), s, s, B(0, 0, s, s, t.bg) + times(4, i => '<use href="#' + c.id("q") + '" transform="rotate(' + i * 90 + ' 50 50)"/>').join("") + C(50, 50, 9, t.c) + C(50, 50, 4, t.bg) + B(0, 0, s, s, c.ref("gz")) + '<path d="M0 0H100V100H0z" fill="none" stroke="' + t.grout + '" stroke-width="4"/>'),
      back: B(0, 0, W, H, c.ref("t")) + cells.map(q => P(box(grow({ ...q, x: q.x + 2, y: q.y + 6 }, 26)), "#000", 'opacity=".16"') + rope(q)).join("")
        + (c.blank ? "" : P(rr(px + 3, py + 7, pw, 140), "#000", 'opacity=".16"') + B(px, py, pw, 140, t.bg) + '<path d="' + rr(px + 9, py + 9, pw - 18, 122) + '" fill="none" stroke="' + t.a + '" stroke-width="6"/><path d="' + rr(px + 19, py + 19, pw - 38, 102) + '" fill="none" stroke="' + t.b + '" stroke-width="2.4"/>' + [[px + 19, py + 19, 0], [px + pw - 19, py + 19, 90], [px + pw - 19, py + 121, 180], [px + 19, py + 121, 270]].map(([x, y, r]) => at(x, y, 1, r, P("M0 0h26A26 26 0 0 1 0 26z", t.a) + P("M0 0h12A12 12 0 0 1 0 12z", t.c))).join("") + L("M" + (px + pw / 2) + " " + (py + 8) + "v124", t.grout, 2) + B(px, py, pw, 140, c.ref("gz")))
        + T(W / 2, py + 76, c.say(text.a + " & " + text.b), { size: 54, font: c.font("Gowun Batang"), weight: 700, fill: t.a, max: pw - 120 }) + T(W / 2, py + 109, c.sub, { size: 24, font: c.font("Gowun Batang"), weight: 700, fill: t.a, ls: 2 }),
      front: branch(a.x + 14, a.y + 24, 0.86, -8) + branch(z.x + z.w - 16, z.y + z.h - 26, 0.9, 172),
    };
  },
};

const warp = {
  id: "warp", name: "울렁 체커", group: "pattern", fonts: ["Bagel Fat One"],
  about: "체커보드를 물결처럼 휘었어요. 통통한 스티커와 부푼 글자로 2000년대 초 스티커 사진 느낌을 내요.",
  over: "스티커가 사진 모서리마다 붙어요",
  tones: [
    { name: "딸기우유", a: "#ff9fb8", b: "#fff3ee", line: "#e2456f", s: ["#ffd84f", "#8fd3f4", "#ff6f91", "#b8e986"] },
    { name: "라임소다", a: "#a78bea", b: "#e3f87d", line: "#5a3fb0", s: ["#ff8ad0", "#fff27a", "#7ae0c8", "#ffa64d"] },
    { name: "초코바나나", a: "#5b3a2b", b: "#ffeab0", line: "#5b3a2b", s: ["#ff9a6b", "#ffd447", "#f7a6b8", "#9fd0a4"] },
  ],
  grid: { top: 86, side: 70, bottom: 252, gx: 52, gy: 56, r: 40 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = 75;
    const w = (x, y) => [n(x + 27 * Math.sin(y / 128 + 0.6) + 8 * Math.sin(x / 90)), n(y + 24 * Math.sin(x / 118) + 8 * Math.sin(y / 70))];
    let d = "";
    for (let i = -1; i < W / s + 1; i++) for (let j = -1; j < H / s + 1; j++) if ((i + j) % 2 === 0) {
      const x = i * s, y = j * s, h = s / 2, q = [[x, y], [x + h, y], [x + s, y], [x + s, y + h], [x + s, y + s], [x + h, y + s], [x, y + s], [x, y + h]].map(p => w(...p));
      const m = (a, b, e) => "Q" + n(2 * b[0] - (a[0] + e[0]) / 2) + " " + n(2 * b[1] - (a[1] + e[1]) / 2) + " " + e[0] + " " + e[1];
      d += "M" + q[0].join(" ") + m(q[0], q[1], q[2]) + m(q[2], q[3], q[4]) + m(q[4], q[5], q[6]) + m(q[6], q[7], q[0]) + "z";
    }
    const st = (inner, x, y, k, r) => at(x, y, k, r, G(inner("#fff", 'stroke="#fff" stroke-width="16" stroke-linejoin="round"'), "") + inner(null, ""));
    const eye = L("M-12 -10v8M12 -10v8M-15 8q15 16 30 0", "#3a2a28", 5), gloss = (x, y) => E(x, y, 9, 5, "#fff", 'opacity=".8" transform="rotate(-30 ' + x + " " + y + ')"');
    const flower = col => (f, m) => times(6, i => at(0, 0, 1, i * 60, C(0, -31, 20, f ?? col, m))).join("") + C(0, 0, 25, f ?? "#fff6d8", m) + (f ? "" : eye);
    const hrt = col => (f, m) => P(heart(0, 0, 1.45), f ?? col, m) + (f ? "" : gloss(-26, -22) + L("M-10 -2v6M10 -2v6M-9 12q9 8 18 0", "#3a2a28", 4.5));
    const str = col => (f, m) => P(star(0, 0, 50, 5, 0.56), f ?? col, (f ? m : 'stroke="' + col + '" stroke-width="12" stroke-linejoin="round"')) + (f ? "" : at(0, 2, 0.9, 0, eye));
    const cloud = col => (f, m) => P("M-46 24a24 24 0 0 1 2 -47a32 32 0 0 1 58 -10a27 27 0 0 1 32 57z", f ?? col, m) + (f ? "" : at(0, 2, 0.8, 0, eye));
    const kinds = [flower(t.s[0]), hrt(t.s[2]), str(t.s[0]), cloud(t.s[1]), flower(t.s[3]), hrt(t.s[1])];
    const y = foot.y + 144, span = c.strip ? 240 : 380;
    const word = { size: c.strip ? 88 : 118, font: c.font("Bagel Fat One"), max: W - 110 };
    return {
      back: B(0, 0, W, H, t.b) + P(d, t.a) + cells.map(q => P(box(grow({ ...q, x: q.x + 4, y: q.y + 9 }, 16), 54), "#000", 'opacity=".16"') + P(box(grow(q, 18), 57), t.line) + P(box(grow(q, 13), 52), "#fff")).join(""),
      front: cells.map((q, i) => { const right = c.strip ? i % 2 === 0 : (q.row + q.col) % 2 === 0; return st(kinds[i % 6], right ? q.x + q.w - 14 : q.x + 14, right ? q.y + 26 : q.y + q.h - 22, 0.92, right ? 12 : -14); }).join("")
        + T(W / 2, y, c.names, { ...word, fill: t.line, more: 'stroke="' + t.line + '" stroke-width="34" stroke-linejoin="round" paint-order="stroke"' }) + T(W / 2, y, c.names, { ...word, fill: t.line, more: 'stroke="#fff" stroke-width="20" stroke-linejoin="round" paint-order="stroke"' })
        + (c.sub ? P(rr(W / 2 - 112, y + 36, 224, 46, 23), t.line) + T(W / 2, y + 69, c.sub, { size: 28, font: c.font("Bagel Fat One"), fill: "#fff", ls: 1 }) : ""),
    };
  },
};

export default [gingham, jogakbo, najeon, azulejo, warp];
