// 필름과 사진: 실제 네 컷 부스에서 많이 고르는 필름, 폴라로이드, 캠코더 느낌
import { B, C, E, L, P, T, around, at, box, grow, josa, lin, n, rad, rr, spline, tile, times, turn } from "./kit.js";

const pin = (x, y, col) => E(x + 7, y + 14, 15, 7, "#000", 'opacity=".22"') + C(x, y, 17, col) + C(x, y + 2, 17, "#000", 'opacity=".14"') + C(x - 1, y - 3, 13, col) + E(x - 5, y - 8, 5, 3, "#fff", 'opacity=".75" transform="rotate(-30 ' + (x - 5) + " " + (y - 8) + ')"');
const lift = (q, k, b, o = 0.24) => turn(q, P(box(grow({ ...q, x: q.x + 5, y: q.y + 11 }, k, b), 5), "#000", 'opacity="' + o * 0.5 + '"') + P(box(grow({ ...q, x: q.x + 2, y: q.y + 5 }, k, b), 4), "#000", 'opacity="' + o + '"'));

const film = {
  id: "film", name: "영화 필름", group: "photo", fonts: ["Share Tech Mono", "Do Hyeon"],
  about: "35mm 필름을 그대로 잘라 온 모양. 세로 4컷은 필름이 아래로 흐르고, 나머지는 줄마다 한 롤씩 가로로 누워요. 구멍 사이에 필름 이름과 컷 번호가 찍혀요.",
  over: "사진을 덮는 것이 없어요",
  tones: [
    { name: "블랙", base: "#141210", base2: "#231f1b", hole: "#f4f1ea", hole2: "#cfcabf", mark: "#f2a23a", ink: "#f4f1ea" },
    { name: "컬러 네거티브", base: "#7c3a18", base2: "#96491f", hole: "#fff3e2", hole2: "#e6c9a6", mark: "#ffd58a", ink: "#ffeccf" },
    { name: "흑백 필름", base: "#3c3f45", base2: "#4b4f56", hole: "#fafbfc", hole2: "#d3d7dc", mark: "#ffffff", ink: "#ffffff", gray: true },
  ],
  grid: l => (l.cols === 1 ? { top: 40, side: 92, bottom: 196, gy: 24, r: 5 } : { top: 92, side: 44, bottom: 232, gx: 26, gy: 124, r: 5 }),
  draw(c) {
    const { W, H, t, cells, foot, text, L: lay } = c, hole = (x, y, w, h) => B(x, y, w, h, t.hole, 'rx="6"') + P("M" + x + " " + (y + 7) + "a6 6 0 0 1 6 -6h" + (w - 12) + "a6 6 0 0 1 6 6v3a6 6 0 0 0 -6 -6h" + (12 - w) + "a6 6 0 0 0 -6 6z", t.hole2);
    const m = (x, y, s, r = 0, size = 19) => T(x, y, s, { size, font: "Share Tech Mono", fill: t.mark, rot: r, ls: 1.5 });
    let back = B(0, 0, W, H, t.base);
    if (c.strip) {
      back += B(76, 0, W - 152, H, t.base2) + times(Math.ceil(H / 50), i => hole(19, i * 50 + 11, 36, 27) + hole(W - 55, i * 50 + 11, 36, 27)).join("");
      back += cells.map(q => m(73, q.y + q.h * 0.3, "LOVE 400", -90) + m(73, q.y + q.h * 0.78, "▷ " + (q.i + 1) + "A", -90) + m(W - 74, q.y + q.h * 0.3, String(q.i + 1), 90, 24) + m(W - 74, q.y + q.h * 0.74, "SAFETY FILM", 90)).join("");
    } else {
      for (let r = 0; r < lay.rows; r++) {
        const row = cells.filter(q => q.row === r), y = row[0].y, h = row[0].h;
        back += B(0, y - 70, W, h + 140, t.base) + B(0, y - 14, W, h + 28, t.base2) + times(Math.ceil(W / 50), i => hole(i * 50 + 7, y - 57, 36, 27) + hole(i * 50 + 7, y + h + 30, 36, 27)).join("") + (r ? B(0, y - 65, W, 6, t.hole) : "");
        back += row.map(q => m(q.x + 80, y - 17, "LOVE 400", 0, 17) + m(q.x + q.w - 40, y - 17, (q.i + 1) + "A", 0, 17) + m(q.x + 40, y + h + 25, "▷ " + (q.i + 1), 0, 20) + m(q.x + q.w - 90, y + h + 25, "SAFETY FILM", 0, 17)).join("");
      }
    }
    const fy = c.strip ? foot.y + 108 : foot.y + 148;
    return {
      photo: t.gray ? "gray" : "",
      back: back + B(c.strip ? 76 : 0, foot.y + (c.strip ? 20 : 66), c.strip ? W - 152 : W, H, c.strip ? t.base2 : t.base) + T(W / 2, fy, c.say(text.a + " & " + text.b), { size: c.strip ? 54 : 66, font: c.font("Do Hyeon"), fill: t.ink, max: W - 240, ls: 1 }) + T(W / 2, fy + 42, c.sub, { size: c.strip ? 27 : 30, font: c.font("Share Tech Mono"), fill: t.mark, ls: 3 }),
    };
  },
};

const NOTES = ["우리", "또 웃는다", "한 컷 더", "귀여워", "찰칵!", "좋은 날", "이 표정", "둘이서", "내일도"];
const polaroid = {
  id: "polaroid", name: "폴라로이드 모음", group: "photo", fonts: ["Nanum Pen Script"], seed: 12,
  about: "즉석 사진을 한 장씩 삐뚤빼뚤 붙여 모은 판. 아래쪽 흰 여백에 손글씨를 쓰고 압정, 테이프, 클립으로 고정했어요.",
  over: "압정과 테이프가 사진 위쪽을 살짝 덮어요",
  tones: [
    { name: "코르크 보드", bg: "#cf9f6e", ink: "#4a2f1c", kind: "cork" },
    { name: "하얀 책상", bg: "#eceae5", ink: "#33312e", kind: "linen" },
    { name: "검은 앨범", bg: "#211f20", ink: "#f5efe2", kind: "album" },
  ],
  grid: l => (l.cols === 1 ? { top: 80, side: 60, bottom: 252, gy: 132, r: 2 } : l.id === "q4" || l.rows === 2 ? { top: 92, side: 84, bottom: 330, gx: 96, gy: 140, r: 2 } : { top: 84, side: 76, bottom: 276, gx: l.cols === 3 ? 74 : 104, gy: 140, r: 2 }),
  adjust(c) {
    const rot = [-3.2, 2.6, 2.1, -2.7, 3.1, -1.8, -2.4, 1.6, -2.9];
    c.cells.forEach((q, i) => {
      q.rot = rot[i];
      if (c.strip) { q.w = 372; q.x = i % 2 ? c.W - 372 - 62 : 62; }
      else if (c.L.cols === 2) q.y += q.col ? 16 : -10;
      else q.y += [-8, 10, -4][q.col];
    });
  },
  draw(c) {
    const { W, H, t, cells, foot, R, text } = c, cols = ["#e0483e", "#f2b632", "#4a90c4", "#6aa56a"];
    const speck = t.kind === "cork" ? times(c.strip ? 420 : 800, () => { const x = R.to(0, W), y = R.to(0, H); return E(x, y, R.to(2, 7), R.to(1.5, 4), R.pick(["#a87646", "#e4bb8c", "#8d5f38", "#dcae7c"]), 'opacity="' + n(R.to(0.35, 0.8)) + '" transform="rotate(' + Math.round(R.to(0, 180)) + " " + n(x) + " " + n(y) + ')"'); }).join("") : t.kind === "linen" ? B(0, 0, W, H, c.ref("ln")) : B(0, 0, W, H, c.ref("ab"));
    const tape = (x, y, r) => at(x, y, 1, r, P("M-62 -20l5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5H62l-5-5 5-5-5-5 5-5-5-5 5-5-5-5 5-5z", t.kind === "album" ? "#e9dcb8" : "#f3e3a6", 'opacity=".82"') + B(-57, -20, 114, 9, "#fff", 'opacity=".25"'));
    const clip = (x, y) => at(x, y, 1, 6, L("M-10 34V-26a14 14 0 0 1 28 0V40a9 9 0 0 1 -18 0V-14", "#000", 5, 'opacity=".2" transform="translate(3 4)"') + L("M-10 34V-26a14 14 0 0 1 28 0V40a9 9 0 0 1 -18 0V-14", "#b9bec6", 5) + L("M-10 34V-26a14 14 0 0 1 28 0", "#eef1f5", 1.8));
    const fix = (q, i) => { const x = q.x + q.w / 2, y = q.y - 22; return [() => pin(x, y, cols[i % 4]), () => tape(x + 10, y + 2, 4), () => clip(q.x + q.w * 0.2, y + 2)][(i + (t.kind === "cork" ? 0 : 1)) % 3](); };
    const small = c.L.cols === 3, corner = (q, k, b) => { const o = grow(q, k, b); return [[o.x, o.y, 0], [o.x + o.w, o.y, 90], [o.x + o.w, o.y + o.h, 180], [o.x, o.y + o.h, 270]].map(([x, y, r]) => at(x, y, 1, r, P("M-6 -6H40L-6 40z", "#111011") + L("M36 -2L-2 36", "#3a3738", 2))).join(""); };
    const fy = H - (c.strip ? 44 : c.L.rows === 2 ? 88 : 58);
    const say = c.say(josa(text.a, "이랑", "랑") + " " + text.b), pen = c.font("Nanum Pen Script"), size = c.strip ? 84 : c.L.rows === 2 ? 128 : 104, max = W - (c.strip ? 160 : 300);
    // 나눔손글씨 펜은 T가 어림한 폭의 3분의 2쯤으로 그려진다. 긴 멘트의 끝 글자를 하트가 덮지 않게 그만큼 옆으로 민다.
    const half = (Math.min(max, [...say].reduce((sum, ch) => sum + (ch <= "~" ? 0.56 : 0.98), 0) * size) / 2) * (pen.custom ? 1 : 0.66);
    const heartX = c.strip ? 196 : Math.max(300, half + 64);
    return {
      defs: tile(c.id("ln"), 10, 10, L("M0 2H10M0 7H10", "#fff", 1.6, 'opacity=".7"') + L("M2 0V10M7 0V10", "#cfcbc2", 1, 'opacity=".5"')) + tile(c.id("ab"), 8, 8, L("M0 8L8 0", "#fff", 0.7, 'opacity=".07"')) + lin(c.id("pp"), [[0, "#ffffff"], [1, "#f3f0ea"]]),
      back: B(0, 0, W, H, t.bg) + speck + cells.map(q => lift(q, 20, 84)).join("") + cells.map((q, i) => turn(q, P(box(grow(q, 20, 84), 4), c.ref("pp")) + B(q.x - 3, q.y - 3, q.w + 6, q.h + 6, "#d9d5cd") + T(q.x + q.w / 2, q.y + q.h + 60, i === 0 ? text.date : NOTES[i], { size: small ? 46 : 54, font: "Nanum Pen Script", fill: "#33312e", rot: i % 2 ? -1.5 : 1, max: q.w - 20 }))).join("")
        + T(W / 2, fy, say, { size, font: pen, fill: t.ink, max }),
      front: cells.map((q, i) => turn(q, t.kind === "album" ? corner(q, 20, 84) : fix(q, i))).join("") + at(W / 2 + heartX, fy - 30, c.strip ? 0.8 : 1.1, 12, L("M0 26C-40 0 -28 -34 0 -14C28 -36 42 0 0 26", t.kind === "album" ? "#ff9d8f" : "#d63a30", 7)),
    };
  },
};

const line = {
  id: "line", name: "빨랫줄 사진", group: "photo", fonts: ["Gaegu"], seed: 4,
  about: "벽에 줄을 걸고 나무집게로 사진을 집었어요. 줄마다 꼬마전구가 켜져 있어 어두운 바탕에서 특히 따뜻해요.",
  over: "나무집게와 전구가 사진 위쪽을 덮어요",
  tones: [
    { name: "저녁 벽", bg: "#3a2f33", bg2: "#5a4540", cord: "#d9c7a8", bulb: "#ffd98a", ink: "#ffeecd", glow: 0.55 },
    { name: "낮 벽", bg: "#f2ece1", bg2: "#e6dccb", cord: "#9a8464", bulb: "#ffcf6b", ink: "#5a4a38", glow: 0.28 },
    { name: "남색 밤", bg: "#1b2442", bg2: "#2c3763", cord: "#b9c2de", bulb: "#ffe08a", ink: "#eef2ff", glow: 0.5 },
  ],
  grid: l => ({ top: 150, side: l.cols === 1 ? 82 : 78, bottom: 200, gx: 62, gy: l.cols === 1 ? 112 : 132, r: 2 }),
  adjust(c) { c.cells.forEach((q, i) => { q.rot = [-1.6, 1.3, 1.1, -1.5, 1.7, -1.1, -1.3, 1.5, -0.9][i]; const mid = 1 - Math.abs((q.x + q.w / 2) / c.W - 0.5) * 2; q.y += mid * 22 - 16; }); },
  draw(c) {
    const { W, H, t, cells, foot, text, L: lay } = c;
    const sag = (x, y0) => y0 + 46 * (1 - (2 * x / W - 1) ** 2);
    const rows = times(lay.rows, r => cells.filter(q => q.row === r)), y0 = r => rows[r][0].y - 34 - 46 * (1 - (2 * (rows[r][0].x + rows[r][0].w / 2) / W - 1) ** 2);
    const cord = y => "M-10 " + n(y) + spline(times(13, i => [(i / 12) * W, sag((i / 12) * W, y)])).replace("M", "L") + "L" + (W + 10) + " " + n(y);
    const peg = (x, y, r) => at(x, y, 1, r, B(-10, -26, 24, 84, "#000", 'opacity=".2" rx="4"') + B(-13, -30, 24, 84, "#d9ab72", 'rx="4"') + B(-13, -30, 8, 84, "#efca97", 'rx="4"') + B(-13, -6, 24, 7, "#a9acb2") + L("M-1 6V52", "#a87b46", 2.4));
    const bulb = (x, y, i) => C(x, y + 26, 54, c.ref("gl")) + B(x - 5, y - 2, 10, 13, "#6b5a45", 'rx="2"') + P("M" + n(x - 6) + " " + n(y + 10) + "h12c12 14 8 32 -6 32s-18 -18 -6 -32z", t.bulb) + E(x - 3, y + 24, 2.6, 7, "#fff", 'opacity=".9"');
    return {
      defs: rad(c.id("gl"), [[0, t.bulb, t.glow], [1, t.bulb, 0]]) + rad(c.id("bg"), [[0, t.bg2], [1, t.bg]], 'cx=".5" cy=".4" r=".8"'),
      back: B(0, 0, W, H, c.ref("bg")) + rows.map((_, r) => L(cord(y0(r)), "#000", 6, 'opacity=".2" transform="translate(4 10)"') + L(cord(y0(r)), t.cord, 5)).join("") + cells.map(q => lift(q, 16, 16, 0.28)).join("") + cells.map(q => turn(q, P(box(grow(q, 16), 3), "#fffefb"))).join("")
        + T(W / 2, foot.y + 118, c.say(text.a + " ♥ " + text.b), { size: c.strip ? 66 : 84, font: c.font("Gaegu"), weight: 700, fill: t.ink, max: W - 160 }) + T(W / 2, foot.y + 160, c.sub, { size: 34, font: c.font("Gaegu"), weight: 700, fill: t.ink }),
      front: rows.map((row, r) => { const xs = c.strip ? [0.03, 0.5, 0.97] : times(lay.cols + 1, i => (i === 0 ? 0.03 : i === lay.cols ? 0.97 : i / lay.cols)); return xs.map((k, i) => bulb(k * W, sag(k * W, y0(r)), i)).join("") + row.map(q => { const a = q.x + q.w * (c.strip ? 0.24 : 0.5), b = q.x + q.w * 0.76; return peg(a, sag(a, y0(r)) + 12, q.rot) + (c.strip ? peg(b, sag(b, y0(r)) + 12, q.rot) : ""); }).join(""); }).join(""),
    };
  },
};

const camcorder = {
  id: "camcorder", name: "캠코더", group: "photo", fonts: ["Galmuri11"],
  about: "2000년대 초 홈비디오를 멈춘 화면. 칸마다 녹화 표시와 배터리, 주황색 날짜가 찍히고 테이프가 늘어진 줄이 지나가요.",
  over: "녹화 표시와 날짜, 가는 주사선이 사진 위에 올라가요",
  tones: [
    { name: "블루 스크린", bg: "#1d2fd6", bg2: "#1626ac", ink: "#ffffff", date: "#ffb13b" },
    { name: "꺼진 화면", bg: "#111214", bg2: "#1c1e22", ink: "#f4f4f2", date: "#ff9b2f" },
    { name: "은색 디카", bg: "#c9ccd2", bg2: "#b7bbc3", ink: "#23252a", date: "#ff8a1f" },
  ],
  grid: { top: 116, side: 56, bottom: 214, gx: 28, gy: 30, r: 10 },
  draw(c) {
    const { W, H, t, cells, foot, text, R } = c, F = "Galmuri11", w = (x, y, s, size, more = {}) => T(x, y, s, { size, font: F, fill: "#fff", ...more, more: 'stroke="#000" stroke-opacity=".6" stroke-width="7" stroke-linejoin="round" paint-order="stroke"' });
    const [yy, mm, dd] = text.date.split("."), stamp = "'" + String(yy).slice(2) + " " + mm + " " + dd;
    const noise = (y, h) => times(26, () => B(R.to(-20, W), y + R.to(0, h), R.to(20, 190), R.to(2, 7), R.pick(["#fff", "#ff5fa2", "#5ff0ff", "#fff36b"]), 'opacity="' + n(R.to(0.25, 0.8)) + '"')).join("");
    const hud = q => {
      const p = 22, x0 = q.x + p, y0 = q.y + p, x1 = q.x + q.w - p, y1 = q.y + q.h - p, k = 32, tiny = q.w < 380;
      return L("M" + n(x0) + " " + n(y0 + k) + "v" + -k + "h" + k + "M" + n(x1 - k) + " " + n(y0) + "h" + k + "v" + k + "M" + n(x1) + " " + n(y1 - k) + "v" + k + "h" + -k + "M" + n(x0 + k) + " " + n(y1) + "h" + -k + "v" + -k, "#fff", 4, 'opacity=".92"')
        + C(x0 + 24, y0 + 29, 8, "#ff3b30") + w(x0 + 40, y0 + 40, "REC", tiny ? 28 : 32, { anchor: "start" }) + (tiny ? "" : w(x1 - 70, y0 + 38, "0:0" + (q.i + 1) + ":" + String(12 + q.i * 7).padStart(2, "0"), 30, { anchor: "end" }))
        + '<g transform="translate(' + n(x1 - 58) + " " + n(y0 + 16) + ')"><path d="M0 0h38v20h-38zM38 6h5v8h-5" fill="none" stroke="#fff" stroke-width="3.4"/>' + times(3 - (q.i % 3), i => B(5 + i * 10, 5, 7, 10, "#fff")).join("") + "</g>" + T(x1 - 16, y1 - 18, stamp, { size: tiny ? 30 : 38, font: F, fill: t.date, anchor: "end", more: 'stroke="#5a1c00" stroke-opacity=".8" stroke-width="7" stroke-linejoin="round" paint-order="stroke"' });
    };
    return {
      defs: tile(c.id("s"), 8, 6, B(0, 0, 8, 2, "#000", 'opacity=".13"')) + tile(c.id("b"), 8, 8, B(0, 0, 8, 4, t.bg2)),
      back: B(0, 0, W, H, t.bg) + B(0, 0, W, H, c.ref("b"), 'opacity=".6"') + noise(12, 20) + noise(H - 42, 26) + T(56, 88, "▶ PLAY", { size: 40, font: F, fill: t.ink, anchor: "start" }) + T(W - 56, 88, "SP", { size: 40, font: F, fill: t.ink, anchor: "end" }) + cells.map(q => P(box(grow(q, 6), 14), "#000")).join("")
        + T(W / 2, foot.y + 98, c.say(text.a + " + " + text.b), { size: c.strip ? 48 : 60, font: c.font(F), fill: t.ink, max: W - 120 }) + T(W / 2, foot.y + 146, "0:00:0" + cells.length + "  STEREO", { size: 26, font: F, fill: t.ink }),
      front: cells.map(q => P(box(q, 10), c.ref("s")) + B(q.x, q.y + q.h * (0.62 + (q.i % 3) * 0.1), q.w, 3, "#fff", 'opacity=".28"') + B(q.x, q.y + q.h * (0.62 + (q.i % 3) * 0.1) + 5, q.w, 7, "#fff", 'opacity=".1"') + hud(q)).join(""),
    };
  },
};

const curtain = {
  id: "curtain", name: "커튼 부스", group: "photo", fonts: ["Limelight", "Do Hyeon"],
  about: "동전을 넣고 들어가던 옛날 사진 부스. 벨벳 커튼을 양옆으로 묶고 아래에 전구 간판을 달았어요.",
  over: "커튼 자락이 사진 양끝을 살짝 가려요",
  tones: [
    { name: "빨간 벨벳", a: "#b3161f", b: "#6d0a12", hi: "#e24a4e", gold: "#e9b950", gold2: "#a8761c", sign: "#fff4dc", ink: "#8d0f18" },
    { name: "초록 벨벳", a: "#1d6b4d", b: "#0c3a29", hi: "#49a37e", gold: "#e9c877", gold2: "#a07a2a", sign: "#fff8e2", ink: "#0f4a34" },
    { name: "분홍 벨벳", a: "#ec8aa4", b: "#c25573", hi: "#ffc2d0", gold: "#ffe3a3", gold2: "#c79a45", sign: "#fff9f2", ink: "#b43f61" },
  ],
  grid: { top: 178, side: 84, bottom: 300, gx: 44, gy: 44, r: 6 },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, f = 60;
    const k = Math.round(W / 120), sw = W / k, val = times(k, i => { const x = i * sw; return P("M" + n(x) + " -5H" + n(x + sw) + "V74C" + n(x + sw * 0.8) + " 134 " + n(x + sw * 0.2) + " 134 " + n(x) + " 74z", c.ref("v")) + L("M" + n(x + sw * 0.28) + " 0C" + n(x + sw * 0.3) + " 60 " + n(x + sw * 0.4) + " 96 " + n(x + sw * 0.5) + " 112M" + n(x + sw * 0.72) + " 0C" + n(x + sw * 0.7) + " 60 " + n(x + sw * 0.6) + " 96 " + n(x + sw * 0.5) + " 112", t.b, 5, 'opacity=".45"') + L("M" + n(x) + " 74C" + n(x + sw * 0.2) + " 134 " + n(x + sw * 0.8) + " 134 " + n(x + sw) + " 74", t.gold, 9) + times(11, j => { const u = (j + 0.5) / 11, bx = x + sw * (3 * (1 - u) ** 2 * u * 0.2 + 3 * (1 - u) * u * u * 0.8 + u ** 3), by = 74 + 180 * u * (1 - u); return L("M" + n(bx) + " " + n(by + 4) + "v18", t.gold2, 3.4) + L("M" + n(bx - 3) + " " + n(by + 4) + "v16", t.gold, 2.4); }).join(""); }).join("");
    const drape = m => '<g transform="' + (m ? "translate(" + W + " 0) scale(-1 1)" : "") + '">' + P("M-5 60H96C104 " + H * 0.3 + " 92 " + H * 0.55 + " 40 " + H * 0.7 + "C70 " + H * 0.78 + " 84 " + H * 0.9 + " 86 " + (H + 10) + "H-5z", "#000", 'opacity=".28" transform="translate(9 6)"') + P("M-5 60H96C104 " + H * 0.3 + " 92 " + H * 0.55 + " 40 " + H * 0.7 + "C70 " + H * 0.78 + " 84 " + H * 0.9 + " 86 " + (H + 10) + "H-5z", c.ref("d")) + [18, 40, 62, 82].map((x, i) => L("M" + x + " 60C" + (x + 6) + " " + H * 0.32 + " " + x * 0.9 + " " + H * 0.56 + " " + (10 + i * 8) + " " + H * 0.7 + "C" + (12 + i * 14) + " " + H * 0.8 + " " + x + " " + H * 0.9 + " " + x + " " + (H + 10), i % 2 ? t.hi : t.b, i % 2 ? 4 : 9, 'opacity="' + (i % 2 ? 0.5 : 0.5) + '"')).join("") + P(rr(-8, H * 0.7 - 17, 62, 34, 12), t.gold) + L("M-6 " + (H * 0.7 - 6) + "h54M-6 " + (H * 0.7 + 6) + "h54", t.gold2, 3) + L("M34 " + (H * 0.7 + 18) + "v26", t.gold, 6) + P("M24 " + (H * 0.7 + 42) + "h20l6 48h-32z", t.gold) + L("M28 " + (H * 0.7 + 54) + "v32M34 " + (H * 0.7 + 54) + "v34M40 " + (H * 0.7 + 54) + "v32", t.gold2, 2.4) + "</g>";
    const pw = c.strip ? 410 : 620, px = W / 2 - pw / 2, py = foot.y + 66, ph = 168, bulbs = around({ x: px + 17, y: py + 17, w: pw - 34, h: ph - 34 }, 37, (x, y) => C(x, y, 14, c.ref("bg")) + C(x, y, 7.4, "#fff6cf"));
    return {
      defs: lin(c.id("v"), [[0, t.b], [0.35, t.a], [0.7, t.hi], [1, t.a]]) + lin(c.id("d"), [[0, t.b], [0.3, t.a], [0.6, t.b], [0.85, t.a], [1, t.b]], 'x1="0" y1="0" x2="1" y2="0"') + tile(c.id("w"), f, 10, B(0, 0, f, 10, c.ref("fold"))) + lin(c.id("fold"), [[0, t.b], [0.45, t.a], [0.6, t.hi, 0.9], [0.75, t.a], [1, t.b]], 'x1="0" y1="0" x2="1" y2="0"') + rad(c.id("bg"), [[0, "#ffe9a0", 0.95], [1, "#ffd25a", 0]]),
      back: B(0, 0, W, H, t.a) + B(0, 0, W, H, c.ref("w")) + B(0, 0, W, H, "#000", 'opacity=".2"') + cells.map(q => P(box(grow({ ...q, x: q.x + 4, y: q.y + 9 }, 13), 12), "#000", 'opacity=".35"') + P(box(grow(q, 13), 12), t.gold2) + P(box(grow(q, 10), 10), t.gold) + P(box(grow(q, 4), 7), t.sign)).join(""),
      front: drape(false) + drape(true) + val + B(0, 0, W, 12, t.gold2) + P(rr(px + 5, py + 10, pw, ph, 20), "#000", 'opacity=".35"') + P(rr(px, py, pw, ph, 20), t.gold2) + P(rr(px + 5, py + 5, pw - 10, ph - 10, 16), t.ink) + P(rr(px + 30, py + 30, pw - 60, ph - 60, 8), t.sign) + bulbs
        + T(W / 2, py + 78, "PHOTO BOOTH", { size: c.strip ? 36 : 54, font: "Limelight", fill: t.ink, max: pw - 90 }) + T(W / 2, py + 120, [c.say(text.a + " ♥ " + text.b), c.sub].filter(Boolean).join("  "), { size: c.strip ? 26 : 34, font: c.font("Do Hyeon"), fill: t.ink, max: pw - 90 }),
    };
  },
};

export default [film, polaroid, line, camcorder, curtain];
