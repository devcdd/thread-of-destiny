// 종이와 표: 잡지, 영화표, 신문처럼 부스에서 자주 보는 인쇄물 콘셉트
import { B, C, E, G, L, P, T, at, box, grow, heart, josa, lin, n, perf, rad, rr, spline, tile, times } from "./kit.js";

const barcode = (x, y, w, h, R, col) => { let d = "", k = x; while (k < x + w - 6) { const a = R.pick([2, 2, 3, 5]), g = R.pick([2, 3, 4]); d += "M" + n(k) + " " + n(y) + "h" + a + "v" + n(h) + "h-" + a + "z"; k += a + g; } return P(d, col); };
const lines = (x, y, list, step, o) => list.map((s, i) => T(x, y + i * step, s, o)).join("");
const wrap = (s, k) => { const out = []; let cur = ""; for (const w of s.split(" ")) { if ((cur + " " + w).trim().length > k) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } if (cur) out.push(cur); return out; };
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const partsOf = date => { const [y, m, d] = date.split(".").map(Number); return { y, m, d, week: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), first: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days: new Date(Date.UTC(y, m, 0)).getUTCDate() }; };

const magazine = {
  id: "magazine", name: "잡지 표지", group: "print", fonts: ["Bodoni Moda", "Noto Sans KR"],
  about: "커다란 제호 아래 화보를 싣고, 표지 글과 바코드를 얹은 패션 잡지. 글자와 여백만으로 꾸며요.",
  over: "표지 글이 첫 사진과 마지막 사진 위에 올라가요",
  tones: [
    { name: "흰 표지", bg: "#ffffff", ink: "#111111", pop: "#e0212c" },
    { name: "빨간 표지", bg: "#d3131f", ink: "#ffffff", pop: "#ffffff" },
    { name: "연한 회색", bg: "#dfe1e3", ink: "#17181a", pop: "#2a45d8" },
  ],
  grid: l => ({ top: l.cols === 1 ? 240 : 352, side: 44, bottom: l.cols === 1 ? 190 : 196, gx: 14, gy: 14, r: 0 }),
  draw(c) {
    const { W, H, t, cells, foot, text, R } = c, s = c.strip, F = "Bodoni Moda", K = "Noto Sans KR", d = partsOf(text.date);
    const a = cells[0], z = cells.at(-1), sh = 'stroke="#000" stroke-opacity=".28" stroke-width="5" paint-order="stroke"';
    const mon = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"][d.m - 1];
    const by = foot.y + 36, bw = s ? 148 : 210;
    return {
      back: B(0, 0, W, H, t.bg) + '<text x="' + W / 2 + '" y="' + (s ? 190 : 316) + '" font-family="\'' + F + '\', serif" font-weight="900" font-size="' + (s ? 150 : 292) + '" fill="' + t.pop + '" text-anchor="middle" textLength="' + (W - 84) + '" lengthAdjust="spacingAndGlyphs">AMOUR</text>'
        + T(46, s ? 52 : 58, mon + " " + d.y, { size: s ? 20 : 26, font: F, weight: 700, fill: t.ink, anchor: "start", ls: 1 }) + T(W - 46, s ? 52 : 58, "THE COUPLE ISSUE", { size: s ? 20 : 26, font: F, weight: 700, fill: t.ink, anchor: "end", ls: 1 }) + (s ? T(W / 2, 224, "둘이라서 더 좋은 이야기", { size: 21, font: K, weight: 500, fill: t.ink, ls: 2 }) : "")
        + B(44, by, bw, s ? 118 : 124, "#fff") + barcode(56, by + 12, bw - 20, s ? 74 : 80, R, "#111") + T(44 + bw / 2, by + (s ? 108 : 114), d.y + " " + String(d.m).padStart(2, "0") + " " + String(d.d).padStart(2, "0"), { size: 18, font: "Share Tech Mono", fill: "#111", ls: 2 })
        + T(W - 44, by + (s ? 50 : 62), c.say(text.a + " & " + text.b), { size: s ? 46 : 68, font: c.font(K), weight: 900, fill: t.ink, anchor: "end", max: W - bw - 130 }) + T(W - 44, by + (s ? 86 : 106), "단독 화보 " + cells.length + "컷 전격 공개", { size: s ? 22 : 30, font: K, weight: 500, fill: t.ink, anchor: "end" }),
      defs: lin(c.id("dn"), [[0, "#000", 0.5], [1, "#000", 0]]) + lin(c.id("up"), [[0, "#000", 0], [1, "#000", 0.62]]),
      front: B(a.x, a.y, a.w, Math.min(a.h * 0.6, 220), c.ref("dn")) + B(z.x, z.y + z.h - Math.min(z.h * 0.6, 260), z.w, Math.min(z.h * 0.6, 260), c.ref("up")) + T(a.x + 24, a.y + (s ? 54 : 76), "SPECIAL", { size: s ? 34 : 54, font: F, weight: 900, fill: "#fff", anchor: "start", more: sh }) + lines(a.x + 24, a.y + (s ? 86 : 120), ["찰떡 커플의", "비밀 데이트"], s ? 28 : 40, { size: s ? 23 : 33, font: K, weight: 700, fill: "#fff", anchor: "start", more: sh })
        + T(z.x + z.w - 24, z.y + z.h - (s ? 60 : 84), c.L.rows * c.L.cols + " LOOKS", { size: s ? 40 : 62, font: F, weight: 900, fill: "#fff", anchor: "end", more: sh }) + T(z.x + z.w - 24, z.y + z.h - (s ? 28 : 38), "오늘 하루의 표정들", { size: s ? 23 : 31, font: K, weight: 700, fill: "#fff", anchor: "end", more: sh }),
    };
  },
};

const ticket = {
  id: "ticket", name: "영화표", group: "print", fonts: ["Black Han Sans", "Share Tech Mono", "Noto Sans KR"],
  about: "사진마다 한 장씩 뜯는 영화표. 옆구리가 둥글게 파이고 절취선 아래에 좌석과 상영 시간이 적혀요. 아래에는 팝콘이 놓여요.",
  over: "팝콘 통이 마지막 사진 귀퉁이를 덮어요",
  tones: [
    { name: "빨간 극장", bg: "#b71f27", bg2: "#c72c33", paper: "#fff3da", ink: "#3a1a14", pop: "#c8242c" },
    { name: "심야 상영", bg: "#1c2140", bg2: "#262c52", paper: "#ffdf6e", ink: "#1c2140", pop: "#1c2140" },
    { name: "초록 극장", bg: "#1f5c4a", bg2: "#286d58", paper: "#fdf6e6", ink: "#17372d", pop: "#d8542f" },
  ],
  grid: l => (l.cols === 1 ? { top: 62, side: 66, bottom: 318, gx: 0, gy: 118, r: 4 } : { top: 72, side: 76, bottom: 346, gx: 64, gy: 134, r: 4 }),
  draw(c) {
    const { W, H, t, cells, foot, text, R } = c, s = c.strip, M = "Share Tech Mono", K = "Noto Sans KR", pad = 20, stub = s ? 70 : 78;
    const shape = q => { const o = { x: q.x - pad, y: q.y - pad, w: q.w + 2 * pad, h: q.h + pad + stub }, y = q.y + q.h + 12, r = 13; return "M" + n(o.x + 8) + " " + n(o.y) + "H" + n(o.x + o.w - 8) + "a8 8 0 0 0 8 8V" + n(y - r) + "a" + r + " " + r + " 0 0 0 0 " + 2 * r + "V" + n(o.y + o.h - 8) + "a8 8 0 0 0 -8 8H" + n(o.x + 8) + "a8 8 0 0 0 -8 -8V" + n(y + r) + "a" + r + " " + r + " 0 0 0 0 " + -2 * r + "V" + n(o.y + 8) + "a8 8 0 0 0 8 -8z"; };
    const pop = (x, y, k, r) => at(x, y, k, r, [[-20, 0, 20], [14, -10, 22], [22, 12, 18], [-4, 14, 18], [-8, -14, 17]].map(([a, b, q]) => C(a, b, q, "#fff6dc", 'stroke="#e2bd6a" stroke-width="4"')).join("") + times(5, i => C([-20, 14, 22, -4, -8][i], [0, -10, 12, 14, -14][i], 14, "#fff6dc")).join("") + C(2, 2, 7, "#f1cd72"));
    const bucket = (x, y, k) => at(x, y, k, 0, [[-74, -150, .8], [-34, -172, .9], [10, -182, .95], [52, -168, .85], [80, -146, .75], [-54, -132, .8], [-8, -146, .95], [36, -140, .9], [66, -124, .7]].map(([a, b, q], i) => pop(a, b, q, i * 47)).join("") + E(4, 8, 84, 12, "#000", 'opacity=".25"') + P("M-96 -124H96L70 0Q0 14 -70 0z", "#fff") + times(4, i => { const u = -96 + i * 55 + 0, v = -70 + i * 40; return P("M" + u + " -124h27.4L" + (v + 20) + " " + (5 - Math.abs(v + 10) * 0.05) + "H" + v + "z", t.pop === t.bg ? "#d8383c" : t.pop); }).join("") + P("M-96 -124H96L70 0Q0 14 -70 0z", c.ref("bk")) + P("M-104 -136q12 -10 26 0t26 0t26 0t26 0t26 0t26 0t26 0t26 0v18H-104z", "#fff", 'stroke="#ddd0b4" stroke-width="2"') + P(rr(-40, -84, 80, 44, 8), "#fff") + T(0, -52, "POP", { size: 34, font: "Black Han Sans", fill: "#c8242c" }));
    const tiny = q => q.w < 400, fy = foot.y + (s ? 172 : 190), bx = W - (s ? 118 : 190);
    return {
      defs: tile(c.id("st"), 80, 80, B(0, 0, 80, 80, t.bg) + B(0, 0, 40, 80, t.bg2)) + lin(c.id("bk"), [[0, "#000", 0.16], [0.25, "#fff", 0.1], [0.7, "#000", 0], [1, "#000", 0.2]], 'x1="0" y1="0" x2="1" y2="0"'),
      back: B(0, 0, W, H, c.ref("st")) + cells.map(q => '<g transform="translate(4 9)">' + P(shape(q), "#000", 'opacity=".28"') + "</g>" + P(shape(q), t.paper) + '<path d="M' + n(q.x) + " " + n(q.y + q.h + 12) + "H" + n(q.x + q.w) + '" stroke="' + t.ink + '" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round" opacity=".65"/>'
        + T(q.x + 2, q.y + q.h + 50, "ADMIT TWO", { size: tiny(q) ? 26 : 32, font: "Black Han Sans", fill: t.pop, anchor: "start", ls: 1 }) + (tiny(q) ? "" : T(q.x + 226, q.y + q.h + 37, "E열 " + (7 + q.i) + "·" + (8 + q.i), { size: 18, font: K, weight: 700, fill: t.ink, anchor: "start" }) + T(q.x + 226, q.y + q.h + 58, "19:" + (10 + q.i * 5), { size: 19, font: M, fill: t.ink, anchor: "start" })) + barcode(q.x + q.w - (tiny(q) ? 96 : 140), q.y + q.h + 26, tiny(q) ? 96 : 140, 30, R, t.ink)).join(""),
      front: T(s ? 48 : 76, fy - 26, "지금 상영 중", { size: s ? 26 : 34, font: K, weight: 700, fill: t.paper, anchor: "start" }) + T(s ? 48 : 76, fy + (s ? 34 : 56), c.say(josa(text.a, "과", "와") + " " + text.b), { size: s ? 60 : 92, font: c.font("Black Han Sans"), fill: t.paper, anchor: "start", max: s ? 300 : 700 }) + T(s ? 48 : 76, fy + (s ? 72 : 104), c.sub && c.sub + "  " + WEEK[partsOf(text.date).week] + "요일", { size: s ? 24 : 32, font: c.font(K), weight: 500, fill: t.paper, anchor: "start" }) + bucket(bx, H - 40, s ? 1.02 : 1.35) + pop(bx - (s ? 116 : 170), H - 42, 0.5, 20) + pop(bx - (s ? 84 : 220), H - 32, 0.42, 90),
    };
  },
};

const news = {
  id: "news", name: "신문 1면", group: "print", fonts: ["Song Myung", "Gowun Batang"],
  about: "둘의 하루가 1면 머리기사로 실려요. 사진은 흑백 망점으로 찍히고 아래에 사진 설명과 기사가 붙어요.",
  over: "망점이 사진 전체에 옅게 깔려요",
  tones: [
    { name: "신문지", bg: "#efeadd", ink: "#1f1c18", rule: "#1f1c18" },
    { name: "살구색 경제지", bg: "#fbdfc6", ink: "#2b1d16", rule: "#7a2b1e" },
    { name: "오래된 신문", bg: "#dcc9a2", ink: "#33261a", rule: "#33261a" },
  ],
  grid: l => (l.cols === 1 ? { top: 262, side: 44, bottom: 232, gx: 0, gy: 46, r: 0 } : { top: 396, side: 54, bottom: 268, gx: 26, gy: 50, r: 0 }),
  draw(c) {
    const { W, H, t, cells, foot, text, L: lay } = c, s = c.strip, F = "Song Myung", N = "Gowun Batang", d = partsOf(text.date), m = s ? 44 : 54;
    const r = (y, w = 2) => B(m, y, W - 2 * m, w, t.rule);
    const caps = ["첫 컷부터 웃음이 터졌다", "눈이 마주친 순간", "웃음을 참지 못한 두 사람", "이 컷이 가장 마음에 든다고", "카메라 앞에 나란히 섰다", "포즈는 즉석에서 정했다", "하트를 빼놓지 않았다", "아쉬움에 한 컷 더", "마지막까지 다정했다"];
    const story = "두 사람은 이날 사진 부스에서 만나 " + cells.length + "컷을 남겼다. 고르는 데 걸린 시간은 찍은 시간보다 길었다. 관계자는 어느 컷도 버릴 수 없었다고 전했다. 사진은 한 장씩 나눠 가졌으며 지갑에 넣을지 냉장고에 붙일지는 아직 정하지 못했다. 두 사람은 다음에도 같은 자리에서 찍기로 했다. 날씨는 맑았고 저녁은 맛있었다. 돌아가는 길에는 사진을 꺼내 다시 보며 한참을 웃은 것으로 알려졌다. 다음 만남은 가까운 주말로 예상된다." + (s ? "" : " 한편 사진 부스 앞에는 이날도 긴 줄이 늘어섰다. 두 사람은 차례를 기다리는 동안에도 쉬지 않고 이야기를 나눴다. 무슨 이야기였는지는 둘만의 비밀로 남았다. 주변에서는 보기 좋다는 반응이 이어졌다.");
    const cols = s ? 2 : 3, cw = (W - 2 * m - (cols - 1) * 22) / cols, fs = s ? 16 : 19, rows = s ? 7 : 6, all = wrap(story, Math.floor(cw / (fs * 0.86)));
    return {
      photo: "gray",
      defs: tile(c.id("d"), 7, 7, C(3.5, 3.5, 1.5, t.ink), 'patternTransform="rotate(45)"') + tile(c.id("p"), 240, 240, times(70, () => C(c.R.to(2, 238), c.R.to(2, 238), c.R.to(0.7, 1.6), t.ink, 'opacity=".12"')).join("")),
      back: B(0, 0, W, H, t.bg) + B(0, 0, W, H, c.ref("p")) + r(s ? 34 : 40, 5) + r(s ? 43 : 50, 1.6) + T(m, s ? 68 : 82, d.y + "년 " + d.m + "월 " + d.d + "일 " + WEEK[d.week] + "요일", { size: s ? 18 : 23, font: N, weight: 700, fill: t.ink, anchor: "start" }) + T(W - m, s ? 68 : 82, "제 " + (d.m * 100 + d.d) + "호", { size: s ? 18 : 23, font: N, weight: 700, fill: t.ink, anchor: "end" })
        + T(W / 2, s ? 152 : 208, "오늘의 커플", { size: s ? 88 : 134, font: F, fill: t.ink, ls: s ? 4 : 14, max: W - 2 * m }) + r(s ? 172 : 236, 1.6) + r(s ? 177 : 243, 4)
        + T(W / 2, s ? 222 : 322, c.say(text.a + "·" + text.b + (s ? ", " : ", 오늘도 ") + cells.length + "컷 " + (s ? "남겼다" : "남기고 활짝")), { size: s ? 38 : 72, font: c.font(F), fill: t.ink, max: W - 2 * m }) + (s ? "" : T(W / 2, 370, "고르는 데만 한참… “버릴 컷이 하나도 없었다”", { size: 31, font: N, weight: 700, fill: t.ink }))
        + cells.map(q => T(q.x, q.y + q.h + (s ? 26 : 28), "▲ " + caps[q.i], { size: lay.cols === 3 ? 20 : s ? 20 : 23, font: N, fill: t.ink, anchor: "start", max: q.w })).join("")
        + r(foot.y + 46, 4) + times(cols, i => lines(m + i * (cw + 22), foot.y + 78, all.slice(i * rows, (i + 1) * rows), s ? 21 : 27, { size: fs, font: N, fill: t.ink, anchor: "start" }) + (i ? B(m + i * (cw + 22) - 11, foot.y + 62, 1.4, (s ? 21 : 27) * rows - 6, t.rule, 'opacity=".5"') : "")).join(""),
      front: cells.map(q => P(box(q), c.ref("d"), 'opacity=".2"') + '<path d="' + box(q) + '" fill="none" stroke="' + t.ink + '" stroke-width="2"/>').join(""),
    };
  },
};

const receipt = {
  id: "receipt", name: "영수증", group: "print", fonts: ["Galmuri11", "Share Tech Mono"],
  about: "길게 뽑은 감열지 영수증. 오늘 주고받은 것들이 품목으로 찍히고 합계는 값을 매길 수 없어요. 아래는 톱니 모양으로 뜯겨 있어요.",
  over: "사진을 덮는 것이 없어요",
  tones: [
    { name: "분홍 계산대", bg: "#f3b3bf", paper: "#fffefb", ink: "#2c2a29", gray: true },
    { name: "하늘 계산대", bg: "#9fc4e0", paper: "#fffefb", ink: "#24303c", gray: false },
    { name: "검은 계산대", bg: "#232326", paper: "#f7f5ef", ink: "#2c2a29", gray: true },
  ],
  grid: l => (l.cols === 1 ? { top: 218, side: 84, bottom: 478, gx: 0, gy: 14, r: 0 } : { top: 262, side: 150, bottom: 486, gx: 16, gy: 16, r: 0 }),
  draw(c) {
    const { W, H, t, cells, foot, text, R } = c, s = c.strip, F = "Galmuri11", m = s ? 44 : 96, x0 = m + 40, x1 = W - m - 40, d = partsOf(text.date), fs = s ? 22 : 28, st = s ? 33 : 38;
    const teeth = Math.round((W - 2 * m) / 24), tw = (W - 2 * m) / teeth, top = 26, bot = H - 46;
    const paper = "M" + m + " " + top + times(teeth, () => "l" + n(tw / 2) + " 11l" + n(tw / 2) + " -11").join("") + "V" + bot + times(teeth, () => "l" + n(-tw / 2) + " 13l" + n(-tw / 2) + " -13").join("") + "z";
    const row = (y, a, b, size = fs, w = 400) => T(x0, y, a, { size, font: F, fill: t.ink, anchor: "start", weight: w }) + T(x1, y, b, { size, font: F, fill: t.ink, anchor: "end", weight: w });
    const dash = y => '<path d="M' + x0 + " " + n(y) + "H" + x1 + '" stroke="' + t.ink + '" stroke-width="2.4" stroke-dasharray="9 7"/>';
    const y = foot.y + 44, items = [["함께 웃기", "무제한"], ["사진 " + cells.length + "컷", cells.length + "장"], ["손잡기", "1개"], ["다음 약속", "예약됨"]];
    return {
      photo: t.gray ? "gray" : "",
      defs: lin(c.id("f"), [[0, "#000", 0.05], [0.12, "#000", 0], [0.5, "#000", 0.035], [0.86, "#000", 0], [1, "#000", 0.07]], 'x1="0" y1="0" x2="1" y2="0"'),
      back: B(0, 0, W, H, t.bg) + P(paper, "#000", 'opacity=".2" transform="translate(8 12)"') + P(paper, t.paper) + P(paper, c.ref("f"))
        + T(W / 2, s ? 104 : 118, "데이트 영수증", { size: s ? 48 : 66, font: F, fill: t.ink, weight: 700 }) + T(W / 2, s ? 142 : 166, text.date + " (" + WEEK[d.week] + ") 19:30", { size: fs, font: F, fill: t.ink }) + row(s ? 180 : 212, "손님 " + text.a + ", " + text.b, "2명", fs) + dash(s ? 197 : 233)
        + dash(y - 24) + items.map(([a, b], i) => row(y + 10 + i * st, a, b)).join("") + dash(y + 4 * st - 6) + row(y + 4 * st + 42, "합계", "값을 못 매김", s ? 31 : 42, 700) + dash(y + 4 * st + 62)
        + barcode(x0 + (s ? 30 : 180), y + 4 * st + 84, x1 - x0 - (s ? 60 : 360), s ? 70 : 74, R, t.ink) + T(W / 2, y + 4 * st + (s ? 186 : 192), c.say("환불 안 돼요. 또 오세요!"), { size: s ? 22 : 26, font: c.font(F), fill: t.ink }),
    };
  },
};

const calendar = {
  id: "calendar", name: "달력", group: "print", fonts: ["Do Hyeon", "Nanum Pen Script"],
  about: "벽에 거는 스프링 달력. 찍은 달의 날짜가 그대로 펼쳐지고 찍은 날에 빨간 동그라미와 하트를 쳐요.",
  over: "사진을 덮는 것이 없어요",
  tones: [
    { name: "흰 달력", bg: "#cfd8d3", paper: "#fffefa", ink: "#2b2b2b", red: "#e0483e", blue: "#3b6fb5", bar: "#2f6b57" },
    { name: "크림 달력", bg: "#e8c7a5", paper: "#fff8e8", ink: "#4a3426", red: "#d2553a", blue: "#5a7f8c", bar: "#d2553a" },
    { name: "분홍 달력", bg: "#f6c8d2", paper: "#fffafb", ink: "#4a3040", red: "#e4507a", blue: "#7d74c4", bar: "#e4507a" },
  ],
  grid: l => (l.cols === 1 ? { top: 128, side: 66, bottom: 560, gx: 0, gy: 14, r: 4 } : { top: 140, side: 88, bottom: 620, gx: 16, gy: 16, r: 4 }),
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip, F = "Do Hyeon", d = partsOf(text.date), m = s ? 34 : 50, x0 = s ? 66 : 88, w = W - 2 * x0, y0 = foot.y + 22;
    const rows = Math.ceil((d.first + d.days) / 7), cw = w / 7, ty = y0 + (s ? 128 : 150), ch = (H - 64 - ty - 36) / rows, fs = Math.min(s ? 27 : 38, ch * 0.62);
    const day = times(d.days, i => { const k = d.first + i, x = x0 + (k % 7) * cw + cw / 2, y = ty + 52 + Math.floor(k / 7) * ch + ch * 0.3, hit = i + 1 === d.d; return (hit ? L(spline(times(20, j => { const q = -2 + (j / 19) * 6.9, z = (ch * 0.46 + j * 0.1); return [x + z * 1.16 * Math.cos(q), y - fs * 0.34 + z * Math.sin(q)]; })), t.red, 5) + P(heart(x + cw * 0.4, y - ch * 0.5, s ? 0.3 : 0.44), t.red) : "") + T(x, y, i + 1, { size: fs, font: F, fill: k % 7 === 0 ? t.red : k % 7 === 6 ? t.blue : t.ink }); }).join("");
    const ring = x => C(x, 66, 9, "#4b4b4b", 'opacity=".5"') + L("M" + n(x) + " 66C" + n(x - 13) + " 54 " + n(x - 12) + " 20 " + n(x) + " 20S" + n(x + 11) + " 44 " + n(x + 4) + " 58", "#8a8f96", 6) + L("M" + n(x - 7) + " 44C" + n(x - 8) + " 30 " + n(x - 4) + " 23 " + n(x) + " 22", "#e6e9ed", 2);
    return {
      back: B(0, 0, W, H, t.bg) + P(rr(m + 7, 48, W - 2 * m, H - 88, 10), "#000", 'opacity=".2"') + P(rr(m + 3, 42, W - 2 * m, H - 80, 10), "#e4e0d6") + P(rr(m, 38, W - 2 * m, H - 80, 10), t.paper) + times(Math.round((W - 2 * m - 40) / 44), i => ring(m + 38 + i * 44)).join("")
        + B(x0, y0, w, s ? 66 : 80, t.bar, 'rx="6"') + T(x0 + 20, y0 + (s ? 48 : 59), d.m + "월", { size: s ? 48 : 62, font: F, fill: "#fff", anchor: "start" }) + T(x0 + w - 20, y0 + (s ? 44 : 54), c.say(text.a + " ♥ " + text.b), { size: s ? 32 : 44, font: c.font(F), fill: "#fff", anchor: "end", max: w * 0.6 })
        + WEEK.map((k, i) => T(x0 + i * cw + cw / 2, ty - 8 + (s ? 0 : 4), k, { size: s ? 23 : 30, font: F, fill: i === 0 ? t.red : i === 6 ? t.blue : t.ink })).join("") + B(x0, ty + 8, w, 2.4, t.ink, 'opacity=".35"') + day,
    };
  },
};

const yearbook = {
  id: "yearbook", name: "졸업앨범", group: "print", fonts: ["Gowun Batang", "Song Myung"],
  about: "옛날 졸업앨범처럼 사진을 타원으로 오려 붙였어요. 압인 테두리와 이름표, 금박 글자로 격식을 차려요.",
  over: "사진을 덮는 것이 없어요. 사진이 타원으로 잘려요",
  tones: [
    { name: "자주색 앨범", cover: "#5b1622", paper: "#f3ead6", paper2: "#e6d9bd", ink: "#4a2a22", gold: "#d8b05e", gray: true },
    { name: "남색 앨범", cover: "#1c2c4c", paper: "#eeeadf", paper2: "#dcd6c4", ink: "#22304a", gold: "#d8b86a", gray: false },
    { name: "초록 앨범", cover: "#1f4636", paper: "#f2ecda", paper2: "#e1d8bd", ink: "#24402f", gold: "#d6b462", gray: false },
  ],
  grid: l => (l.cols === 1 ? { top: 172, side: 124, bottom: 226, gx: 0, gy: 74, r: 0 } : { top: 224, side: l.cols === 3 ? 108 : 132, bottom: 240, gx: l.cols === 3 ? 58 : 96, gy: 88, r: 0 }),
  adjust(c) { c.cells.forEach(q => { const w = Math.min(q.w, c.strip ? q.h * 1.12 : q.h * 0.9), h = q.h; q.x += (q.w - w) / 2; q.w = w; const [a, b] = [w / 2, h / 2]; q.shape = "M" + n(q.x) + " " + n(q.y + b) + "a" + n(a) + " " + n(b) + " 0 1 1 " + n(w) + " 0a" + n(a) + " " + n(b) + " 0 1 1 " + n(-w) + " 0z"; }); },
  draw(c) {
    const { W, H, t, cells, foot, text } = c, s = c.strip, N = "Gowun Batang", S = "Song Myung", m = 26, d = partsOf(text.date);
    const el = (q, k, f, more = "") => E(q.x + q.w / 2, q.y + q.h / 2, q.w / 2 + k, q.h / 2 + k, f, more), name = i => ["사진부", "연애부", "간식부", "산책부", "수다부", "낮잠부", "여행부", "영화부", "맛집부"][i];
    const flower = (x, y, r) => at(x, y, 1, r, L("M0 0C26 -6 46 -26 52 -54M0 0C-6 -26 -26 -46 -54 -52M0 0C24 -24 34 -28 40 -34", t.gold, 3) + times(3, i => at([26, 44, 52][i], [-12, -30, -54][i], 0.6, -40 + i * -14, P("M0 0C8 -16 26 -18 34 -6C24 8 8 8 0 0z", t.gold))).join("") + times(3, i => at([-12, -30, -54][i], [-26, -44, -52][i], 0.6, -130 + i * 14, P("M0 0C8 -16 26 -18 34 -6C24 8 8 8 0 0z", t.gold))).join("") + C(0, 0, 6, t.gold));
    return {
      photo: t.gray ? "gray" : "",
      defs: rad(c.id("v"), [[0, t.paper], [0.75, t.paper], [1, t.paper2]], 'r=".8"') + tile(c.id("lt"), 14, 14, L("M0 7q3.5 -5 7 0t7 0M0 14q3.5 -5 7 0t7 0", "#fff", 1, 'opacity=".1"')),
      back: B(0, 0, W, H, t.cover) + B(0, 0, W, H, c.ref("lt")) + P(rr(m + 3, m + 6, W - 2 * m, H - 2 * m, 6), "#000", 'opacity=".3"') + P(rr(m, m, W - 2 * m, H - 2 * m, 6), c.ref("v")) + '<path d="' + rr(m + 16, m + 16, W - 2 * m - 32, H - 2 * m - 32, 2) + '" fill="none" stroke="' + t.gold + '" stroke-width="3"/><path d="' + rr(m + 24, m + 24, W - 2 * m - 48, H - 2 * m - 48, 2) + '" fill="none" stroke="' + t.gold + '" stroke-width="1.4"/>'
        + [[m + 30, m + 30, 135], [W - m - 30, m + 30, 225], [m + 30, H - m - 30, 45], [W - m - 30, H - m - 30, -45]].map(([x, y, r]) => flower(x, y, r)).join("")
        + T(W / 2, s ? 128 : 154, "제 1회 우리 앨범", { size: s ? 46 : 70, font: S, fill: t.ink, ls: s ? 3 : 8, max: W - 230 }) + cells.map(q => el({ ...q, y: q.y + 5 }, 18, "#000", 'opacity=".12"') + el(q, 18, t.paper) + el(q, 17, "none", 'stroke="' + t.paper2 + '" stroke-width="3"') + el(q, 7, "none", 'stroke="' + t.gold + '" stroke-width="4"') + T(q.x + q.w / 2, q.y + q.h + (s ? 50 : 56), name(q.i), { size: s ? 26 : 30, font: N, weight: 700, fill: t.ink })).join("")
        + T(W / 2, foot.y + (s ? 118 : 128), c.say(text.a + " · " + text.b), { size: s ? 42 : 58, font: c.font(S), fill: t.ink, ls: 2, max: W - 220 }) + T(W / 2, foot.y + (s ? 154 : 172), c.sub && d.y + "년 " + d.m + "월 " + d.d + "일", { size: s ? 22 : 28, font: c.font(S), fill: t.ink, ls: 2 }),
    };
  },
};

const stamp = {
  id: "stamp", name: "우표와 엽서", group: "print", fonts: ["Song Myung", "Nanum Pen Script"],
  about: "항공 봉투에 붙인 우표 묶음. 둘레가 톱니로 뜯겨 있고 소인이 두 장에 걸쳐 찍혀요.",
  over: "소인이 사진 귀퉁이에 찍혀요",
  tones: [
    { name: "항공 봉투", bg: "#f6eddc", r: "#d2453b", b: "#2f5fa5", ink: "#2b3a5a", post: "#2b3a5a" },
    { name: "하늘색 봉투", bg: "#d5e5ee", r: "#d2453b", b: "#28507e", ink: "#23405e", post: "#8c2f3a" },
    { name: "크라프트 봉투", bg: "#cba577", r: "#a5342b", b: "#30506e", ink: "#3b2a1a", post: "#3b2a1a" },
  ],
  grid: { top: 100, side: 88, bottom: 288, gx: 66, gy: 104, r: 0 },
  draw(c) {
    const { W, H, t, cells, foot, text, L: lay } = c, s = c.strip, F = "Song Myung", N = "Nanum Pen Script", e = 26, d = partsOf(text.date);
    const edge = P(rr(0, 0, W, H) + "M" + e + " " + e + "V" + (H - e) + "H" + (W - e) + "V" + e + "z", c.ref("air"), 'fill-rule="evenodd"');
    const post = (x, y, k, r) => at(x, y, k, r, G(C(0, 0, 82, "none", 'stroke-width="5"') + C(0, 0, 54, "none", 'stroke-width="3"') + times(4, i => '<path d="M84 ' + (-36 + i * 24) + "q18 -14 36 0t36 0t36 0t36 0" + '" fill="none" stroke-width="5"/>').join(""), 'stroke="' + t.post + '"') + '<path id="' + c.id("arc" + Math.round(x)) + '" d="M-62 0A62 62 0 0 1 62 0" fill="none"/><text font-family="\'' + F + '\', serif" font-size="19" fill="' + t.post + '" text-anchor="middle" letter-spacing="3"><textPath href="#' + c.id("arc" + Math.round(x)) + '" startOffset="50%">우리 동네 우체국</textPath></text>' + T(0, -8, d.y, { size: 24, font: F, fill: t.post }) + T(0, 24, d.m + "." + d.d, { size: 34, font: F, fill: t.post }) + P(heart(0, 68, 0.26), t.post), 'opacity=".78"');
    const a = cells[0], z = cells[lay.cols === 1 ? 2 : cells.length - lay.cols], fx = s ? 60 : 96, fw = W - 2 * fx;
    const who = (y, k, v) => T(fx, y, k, { size: s ? 24 : 30, font: F, fill: t.ink, anchor: "start" }) + T(fx + (s ? 124 : 168), y, v, { size: s ? 50 : 66, font: c.font(N), fill: t.ink, anchor: "start", max: fw * 0.4 }) + B(fx + (s ? 112 : 150), y + 11, s ? 190 : 400, 2, t.ink, 'opacity=".45"');
    return {
      defs: tile(c.id("air"), 100, 100, B(0, 0, 100, 100, "#fffaf0") + B(0, 0, 30, 100, t.r) + B(50, 0, 30, 100, t.b), 'patternTransform="rotate(38)"') + tile(c.id("fb"), 60, 60, L("M4 10l9 3M34 26l7 -4M20 48l8 2M50 54l6 -3", t.ink, 1, 'opacity=".12"')),
      back: B(0, 0, W, H, t.bg) + B(0, 0, W, H, c.ref("fb")) + edge + cells.map(q => { const o = grow(q, 21, 61); return '<g transform="translate(3 7)">' + P(perf(o, 25, 7.5), "#000", 'opacity=".2"') + "</g>" + P(perf(o, 25, 7.5), "#fffdf7") + P(box(grow(q, 4)), "none", 'stroke="' + (q.i % 2 ? t.b : t.r) + '" stroke-width="2.4"') + T(q.x, q.y + q.h + 41, "대한사랑 우표", { size: q.w < 360 ? 20 : 25, font: F, fill: t.ink, anchor: "start", ls: 1 }) + T(q.x + q.w, q.y + q.h + 45, "520", { size: q.w < 360 ? 34 : 42, font: F, fill: q.i % 2 ? t.b : t.r, anchor: "end" }); }).join("")
        + (c.say(null) === null ? who(foot.y + 146, "보내는 이", text.a) + who(foot.y + 218, "받는 이", text.b) : T(fx, foot.y + 196, c.say(""), { size: s ? 60 : 78, font: c.font(N), fill: t.ink, anchor: "start", max: fw * (s ? 0.92 : 0.62) })) + at(W - (s ? 122 : 220), foot.y + 166, s ? 0.8 : 1.15, -6, P(rr(-84, -44, 168, 88, 4), "none", 'stroke="' + t.b + '" stroke-width="5"') + T(0, -4, "항공우편", { size: 34, font: F, fill: t.b, ls: 3 }) + T(0, 28, "AIR MAIL", { size: 24, font: F, fill: t.b, ls: 3 })),
      front: post(a.x + a.w - (s ? 76 : 96), a.y + a.h - 8, s ? 0.94 : 1.1, -14) + post(z.x + 60, z.y + 16, s ? 0.86 : 1, 10),
    };
  },
};

export default [magazine, ticket, news, receipt, calendar, yearbook, stamp];
