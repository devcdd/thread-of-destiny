// 화면과 만화: 옛날 컴퓨터, 음악 앱, 만화책
import { B, C, E, L, P, T, at, box, heart, josa, lin, n, rr, star, tile, times } from "./kit.js";

const win = {
  id: "win", name: "옛날 컴퓨터", group: "screen", fonts: ["Galmuri11"],
  about: "사진이 창 하나씩에 열려 있는 90년대 바탕화면. 닫기 단추, 작업 표시줄, 물어보는 알림창까지 갖췄어요.",
  over: "알림창과 마우스 커서가 마지막 사진을 덮어요",
  tones: [
    { name: "청록 바탕", bg: "#1f8a87", dot: "#2a9b97", face: "#c9c7c1", bar: "#1d2f8f", bar2: "#5b8fd6", ink: "#1b1b1b" },
    { name: "분홍 바탕", bg: "#f39ab8", dot: "#f7adc6", face: "#f7e6ee", bar: "#d6457c", bar2: "#ff9fc0", ink: "#4a1f33" },
    { name: "보라 바탕", bg: "#7d6fd0", dot: "#8c7fdb", face: "#dedaf2", bar: "#3a2f8c", bar2: "#a58cf0", ink: "#241c4a" },
  ],
  grid: l => ({ top: 96, side: 58, bottom: 250, gx: 54, gy: l.cols === 1 ? 86 : 100, r: 0 }),
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip, F = "Galmuri11";
    const up = (x, y, w, h, f = t.face) => B(x, y, w, h, f) + P("M" + n(x) + " " + n(y + h) + "V" + n(y) + "H" + n(x + w) + "l-4 4H" + n(x + 4) + "V" + n(y + h - 4) + "z", "#fff", 'opacity=".9"') + P("M" + n(x + w) + " " + n(y) + "V" + n(y + h) + "H" + n(x) + "l4 -4H" + n(x + w - 4) + "V" + n(y + 4) + "z", "#000", 'opacity=".42"');
    const btn = (x, y, g) => up(x, y, 31, 29) + L(g, t.ink, 3.6, 'transform="translate(' + n(x) + " " + n(y) + ')" stroke-linecap="square"');
    const frame = (x, y, w, h, name, k) => B(x + 7, y + 9, w, h, "#000", 'opacity=".28"') + up(x, y, w, h) + B(x + 8, y + 8, w - 16, 40, c.ref("bar")) + T(x + 18, y + 37, name, { size: 24, font: F, fill: "#fff", anchor: "start", weight: 700, max: w - (k ? 140 : 70) }) + (k ? btn(x + w - 109, y + 13, "M9 21h10") + btn(x + w - 77, y + 13, "M8 8h15v13h-15zM8 10h15") : "") + btn(x + w - 45, y + 13, "M9 8l13 13M22 8l-13 13");
    const app = c.say(josa(text.a, "과", "와") + " " + text.b + ".exe"), z = cells.at(-1), dw = s ? 356 : 440, dh = 178, dx = s ? W - dw - 26 : z.x + z.w - dw + 30, dy = foot.y - (s ? 62 : 96), by = H - 74;
    return {
      defs: tile(c.id("dt"), 8, 8, B(0, 0, 8, 8, t.bg) + B(0, 0, 4, 4, t.dot) + B(4, 4, 4, 4, t.dot)) + lin(c.id("bar"), [[0, t.bar], [1, t.bar2]], 'x1="0" y1="0" x2="1" y2="0"'),
      back: B(0, 0, W, H, c.ref("dt")) + cells.map(q => frame(q.x - 14, q.y - 56, q.w + 28, q.h + 70, "우리_" + String(q.i + 1).padStart(2, "0") + ".bmp", q.w > 260) + B(q.x - 4, q.y - 4, q.w + 8, q.h + 8, "#000", 'opacity=".5"')).join("")
        + [["♥", "추억"], ["★", "보물"]].slice(0, s ? 1 : 2).map(([g, k], i) => at((s ? 78 : 104) + i * (s ? 108 : 140), foot.y + 74, 1, 0, B(-34, -26, 68, 56, "#f6cf5f") + P("M-34 -26h28l7 -9h27v9z", "#e0ab1f") + P("M-34 -26h28l7 -9h27", "none", 'stroke="#7a5a10" stroke-width="3"') + B(-34, -26, 68, 56, "none", 'stroke="#7a5a10" stroke-width="3"') + T(0, 16, g, { size: 34, font: F, fill: "#c4463c" }) + T(0, 62, k, { size: 24, font: F, fill: "#fff", more: 'stroke="#000" stroke-opacity=".5" stroke-width="4" paint-order="stroke"' }))).join(""),
      front: up(-4, by, W + 8, 84) + up(12, by + 13, 132, 50) + P(heart(40, by + 38, 0.5), "#d8323c") + T(62, by + 48, "시작", { size: 28, font: F, fill: t.ink, anchor: "start", weight: 700 }) + (s || !app ? "" : up(160, by + 13, 420, 50) + T(180, by + 47, app, { size: 26, font: c.font(F), fill: t.ink, anchor: "start", max: 380 })) + P(rr(W - 196, by + 13, 182, 50), "#000", 'opacity=".14"') + T(W - 105, by + 47, text.date, { size: 25, font: F, fill: t.ink })
        + frame(dx, dy, dw, dh, "알림", false) + at(dx + 52, dy + 88, 1, 0, C(0, 0, 25, "#fff") + C(0, 0, 25, "none", 'stroke="' + t.bar + '" stroke-width="4"') + P(heart(0, 1, 0.52), "#d8323c")) + T(dx + 92, dy + 84, text.b + " 님을", { size: 24, font: F, fill: t.ink, anchor: "start", max: dw - 110 }) + T(dx + 92, dy + 114, "계속 좋아할까요?", { size: 24, font: F, fill: t.ink, anchor: "start", max: dw - 110 }) + [0, 1].map(i => up(dx + dw / 2 - 112 + i * 118, dy + 128, 106, 38) + T(dx + dw / 2 - 59 + i * 118, dy + 155, i ? "당연히" : "네", { size: 23, font: F, fill: t.ink })).join("")
        + at(dx + dw / 2 - 40, dy + 146, 1.35, 0, P("M0 0V34l8 -7l6 13l6 -3l-6 -12h11z", "#fff", 'stroke="#000" stroke-width="2.6" stroke-linejoin="round"')),
    };
  },
};

const music = {
  id: "music", name: "음악 앱", group: "screen", fonts: ["Noto Sans KR"],
  about: "사진이 앨범 표지가 되고 뒤로 레코드판이 삐져나와요. 아래에는 재생 막대와 단추, 둘의 이름이 가수로 적혀요.",
  over: "사진을 덮는 것이 없어요",
  tones: [
    { name: "노을", a: "#f27a5e", b: "#8b2f5c", ink: "#ffffff", label: "#ffd37a" },
    { name: "새벽", a: "#35507e", b: "#121a33", ink: "#ffffff", label: "#8fd0e6" },
    { name: "크림", a: "#fbf3e4", b: "#ecd9bd", ink: "#3a2d22", label: "#e0705a" },
  ],
  grid: l => (l.cols === 1 ? { top: 132, left: 56, right: 116, bottom: 372, gx: 0, gy: 26, r: 10 } : { top: 140, left: 74, right: 138, bottom: 400, gx: l.cols === 3 ? 84 : 118, gy: 40, r: 12 }),
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip, F = "Noto Sans KR", m = s ? 56 : 90, y = foot.y + (s ? 84 : 96), light = t.ink !== "#ffffff";
    const disc = q => { const r = Math.min(q.h * 0.47, q.w * 0.46), x = q.x + q.w - r + (c.L.cols === 3 ? 58 : s ? 78 : 92), yy = q.y + q.h / 2; return C(x + 4, yy + 8, r, "#000", 'opacity=".28"') + C(x, yy, r, "#161417") + times(6, i => C(x, yy, r * (0.94 - i * 0.09), "none", 'stroke="#fff" stroke-opacity="' + (i % 2 ? 0.07 : 0.13) + '" stroke-width="2.4"')).join("") + P("M" + n(x) + " " + n(yy) + "L" + n(x + r * 0.96 * Math.cos(-0.75)) + " " + n(yy + r * 0.96 * Math.sin(-0.75)) + "A" + n(r * 0.96) + " " + n(r * 0.96) + " 0 0 1 " + n(x + r * 0.96 * Math.cos(-0.3)) + " " + n(yy + r * 0.96 * Math.sin(-0.3)) + "z", "#fff", 'opacity=".12"') + C(x, yy, r * 0.34, t.label) + C(x, yy, r * 0.05, "#161417"); };
    const icon = (d, x, k = 1, f = t.ink) => at(x, 0, k, 0, P(d, f)), py = y + (s ? 208 : 224);
    const w = W - 2 * m, now = 0.62;
    return {
      defs: lin(c.id("bg"), [[0, t.a], [1, t.b]]),
      back: B(0, 0, W, H, c.ref("bg")) + L("M" + (m - 6) + " 66l14 14l14 -14", t.ink, 6) + T(W / 2, 62, "지금 재생 중", { size: s ? 22 : 26, font: F, weight: 500, fill: t.ink, more: 'opacity=".8"' }) + T(W / 2, s ? 96 : 104, "우리 플레이리스트", { size: s ? 28 : 34, font: F, weight: 700, fill: t.ink }) + times(3, i => C(W - m - 6, 58 + i * 13, 4.4, t.ink)).join("")
        + cells.map(disc).join("") + cells.map(q => P(box({ ...q, x: q.x + 4, y: q.y + 9 }, 12), "#000", 'opacity=".28"')).join("")
        + T(m, y, "너라는 노래", { size: s ? 50 : 72, font: F, weight: 900, fill: t.ink, anchor: "start" }) + T(m, y + (s ? 44 : 56), c.say(text.a + ", " + text.b), { size: s ? 30 : 38, font: c.font(F), weight: 500, fill: t.ink, anchor: "start", max: w * 0.7, more: 'opacity=".8"' }) + P(heart(W - m - 26, y - 8, s ? 0.86 : 1.1), light ? t.label : "#ff5c6c")
        + P(rr(m, y + (s ? 88 : 108), w, 9, 4), t.ink, 'opacity=".3"') + P(rr(m, y + (s ? 88 : 108), w * now, 9, 4), t.ink) + C(m + w * now, y + (s ? 92 : 112), 14, t.ink) + T(m, y + (s ? 130 : 152), "2:14", { size: s ? 22 : 26, font: F, fill: t.ink, anchor: "start" }) + T(W - m, y + (s ? 130 : 152), c.sub, { size: s ? 22 : 26, font: c.font(F), fill: t.ink, anchor: "end" })
        + '<g transform="translate(0 ' + py + ')">' + C(W / 2, 0, s ? 46 : 54, t.ink) + icon("M-17 -21h12v42h-12zM5 -21h12v42h-12z", W / 2, s ? 0.9 : 1.05, light ? "#fbf3e4" : t.b) + icon("M20 -22v44l-32 -22zM-20 -22h7v44h-7z", W / 2 - (s ? 112 : 160)) + icon("M-20 -22v44l32 -22zM13 -22h7v44h-7z", W / 2 + (s ? 112 : 160))
        + at(m + 22, 0, 1, 0, L("M-22 -13h10l22 26h12M-22 13h10l22 -26h12M15 -20l8 7l-8 7M15 6l8 7l-8 7", t.ink, 5)) + at(W - m - 22, 0, 1, 0, L("M-20 2v-6a10 10 0 0 1 10 -10h28M20 -2v6a10 10 0 0 1 -10 10h-28M11 -22l8 8l-8 8M-11 22l-8 -8l8 -8", t.ink, 5)) + "</g>",
    };
  },
};

const comic = {
  id: "comic", name: "만화책", group: "screen", fonts: ["Black Han Sans", "Jua"], seed: 9,
  about: "칸이 비스듬히 잘린 만화 한 쪽. 망점 배경에 효과음과 말풍선이 칸을 뚫고 나와요.",
  over: "말풍선과 효과음이 사진 모서리를 덮어요. 사진이 비스듬한 네모로 잘려요",
  tones: [
    { name: "팝", bg: "#ffd93b", dot: "#ff9d2e", a: "#ef3e4a", b: "#2aa9e0", paper: "#ffffff" },
    { name: "흑백", bg: "#ffffff", dot: "#9a9a9a", a: "#111111", b: "#6b6b6b", paper: "#ffffff", gray: true },
    { name: "박하", bg: "#aee9d8", dot: "#62cbb0", a: "#ff5d8f", b: "#6a58d6", paper: "#ffffff" },
  ],
  grid: { top: 52, side: 46, bottom: 224, gx: 24, gy: 26, r: 0 },
  adjust(c) {
    const { cells, L: lay, grid } = c, R = c.R, k = 24;
    const hy = times(lay.rows + 1, r => (r === 0 || r === lay.rows ? 0 : r % 2 ? k : -k)), vx = times(lay.rows, r => times(lay.cols + 1, v => (v === 0 || v === lay.cols ? 0 : (r + v) % 2 ? k * 1.2 : -k * 1.2)));
    const x0 = cells[0].x, span = c.W - 2 * x0, tilt = (r, x) => hy[r] * (1 - (2 * (x - x0)) / span);
    cells.forEach(q => {
      const l = vx[q.row][q.col], r = vx[q.row][q.col + 1], X = [q.x + l, q.x + q.w + r, q.x + q.w - r, q.x - l], Y = [q.y + tilt(q.row, X[0]), q.y + tilt(q.row, X[1]), q.y + q.h + tilt(q.row + 1, X[2]), q.y + q.h + tilt(q.row + 1, X[3])];
      q.poly = X.map((x, i) => [x, Y[i]]); q.shape = "M" + q.poly.map(p => n(p[0]) + " " + n(p[1])).join("L") + "z";
      const bx = Math.min(...X), byy = Math.min(...Y); q.w = Math.max(...X) - bx; q.h = Math.max(...Y) - byy; q.x = bx; q.y = byy;
    });
  },
  draw(c) {
    const { W, H, t, cells, text, R } = c, s = c.strip, INK = "#111", foot = Math.max(...cells.at(-1).poly.map(p => p[1])), K = "Black Han Sans";
    const burst = (x, y, r, k, f, str, size, rot, fill = "#fff") => at(x, y, 1, rot, P(star(4, 7, r, k, 0.74), INK, 'opacity=".25"') + P(star(0, 0, r, k, 0.74), f, 'stroke="' + INK + '" stroke-width="6" stroke-linejoin="round"') + T(0, size * 0.36, str, { size, font: K, fill, max: r * 1.35, more: 'stroke="' + INK + '" stroke-width="8" stroke-linejoin="round" paint-order="stroke"' }));
    const talk = (x, y, w, h, str, tail) => at(x, y, 1, 0, P("M" + (tail * w * 0.16) + " " + h * 0.4 + "l" + tail * 38 + " " + h * 0.62 + "l" + tail * -60 + " " + -h * 0.46 + "z", "#fff", 'stroke="' + INK + '" stroke-width="6" stroke-linejoin="round"') + E(0, 0, w / 2, h / 2, "#fff", 'stroke="' + INK + '" stroke-width="6"') + P("M" + (tail * w * 0.13) + " " + h * 0.34 + "l" + tail * 34 + " " + h * 0.56 + "l" + tail * -52 + " " + -h * 0.46 + "z", "#fff") + T(0, 13, str, { size: 38, font: "Jua", fill: INK, max: w - 36 }));
    const sfx = (x, y, str, size, rot, f) => T(x, y, str, { size, font: K, fill: f, rot, more: 'stroke="#fff" stroke-width="20" stroke-linejoin="round" paint-order="stroke"' }) + T(x, y, str, { size, font: K, fill: f, rot, more: 'stroke="' + INK + '" stroke-width="7" stroke-linejoin="round" paint-order="stroke"' });
    const a = cells[0], b = cells[1], z = cells.at(-1), mid = cells[s ? 2 : c.L.cols];
    const line = c.say(josa(text.a, "과", "와") + " " + text.b + "의 하루는 계속된다…");
    const cap = (x, y, w, h, str, size, f = "#fff3a8", font = "Jua") => !str ? "" : B(x + 6, y + 8, w, h, INK) + B(x, y, w, h, t.gray ? "#fff" : f, 'stroke="' + INK + '" stroke-width="5"') + T(x + w / 2, y + h / 2 + size * 0.36, str, { size, font, fill: INK, max: w - 30 });
    return {
      photo: t.gray ? "gray" : "",
      defs: tile(c.id("d"), 22, 22, C(5.5, 5.5, 4.6, t.dot) + C(16.5, 16.5, 4.6, t.dot)) + lin(c.id("m"), [[0, "#fff", 1], [0.4, "#fff", 0.12], [0.7, "#fff", 0.2], [1, "#fff", 1]]) + '<mask id="' + c.id("mk") + '">' + B(0, 0, W, H, c.ref("m")) + "</mask>",
      back: B(0, 0, W, H, t.bg) + B(0, 0, W, H, c.ref("d"), 'mask="' + c.ref("mk") + '"') + B(33, 39, W - 66, foot - 26, "#fff", 'rx="10"'),
      front: cells.map(q => P(q.shape, "none", 'stroke="' + INK + '" stroke-width="10" stroke-linejoin="round"')).join("")
        + burst(a.x + (s ? 84 : 110), a.y + (s ? 66 : 88), s ? 84 : 108, 14, t.a, "찰칵!", s ? 50 : 66, -12) + talk(b.x + b.w - (s ? 108 : 120), b.y + (s ? 58 : 74), s ? 190 : 210, 88, "한 번 더!", -1)
        + sfx(mid.x + (s ? 116 : 140), mid.y + mid.h - 40, "두근두근", s ? 56 : 72, -8, t.a) + burst(z.x + z.w - 74, z.y + z.h - (s ? 48 : 60), s ? 74 : 92, 11, t.b, "꺄!", s ? 48 : 60, 10)
        + cap(W / 2 - (s ? 250 : 420), foot + 44, s ? 500 : 840, s ? 66 : 76, line, s ? 32 : 42, undefined, c.font("Jua")) + T(W / 2, foot + (s ? 152 : 162), c.sub, { size: 32, font: c.font(K), fill: INK, more: 'stroke="' + t.bg + '" stroke-width="10" paint-order="stroke"' }),
    };
  },
};

export default [win, music, comic];
