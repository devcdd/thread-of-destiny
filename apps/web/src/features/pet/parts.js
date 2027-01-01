// 연인 키우기 캐릭터 파츠. 머리, 모자, 상의, 하의, 신발, 손에 든 물건을 따로 그려서 겹친다.
// 좌표는 200 x 220 그림판 기준이고 얼굴 가운데가 x = 100이다. 왼쪽만 그리고 mirror나 flipG로 오른쪽을 만든다.
import { BATH_BOTTOM, BATH_HAT, BATH_TOP, BOTTOM, FIXED_BODY, TOP } from "./clothes.js";
import { C, dark, E, heart, INK, isDeep, light, mirror, NOSTROKE, P, star, thin } from "./draw.js";
import { GLASSES } from "./eyewear.js";
import { BACK_UNDER_HAT, COVERS_EARS, HAIR_BACK, HAIR_FRONT, HAIR_LINES, HAIR_NAPE, HAIR_TIE, HOOD_DROP, pressBack, underHat } from "./hair.js";

export { BOTTOM, TOP } from "./clothes.js";
export { INK } from "./draw.js";
export { GLASSES } from "./eyewear.js";
export { HAIR_BACK, HAIR_FRONT } from "./hair.js";
export const BLUSH = "#ffb3b8";
// 뜨거운 물에 달아오른 볼
const FLUSH = "#ff9aa2";
// 부위 이름을 단 묶음. canvas에서 그릴 때(rig.ts) 이 이름으로 관절을 나눠 움직인다. 이름을 바꾸면 rig.ts도 같이 바꾼다.
const part = (name, svg) => (svg ? `<g data-part="${name}">${svg}</g>` : "");
// 멜빵 가슴판. 허리선까지 한 덩어리로 칠해서 바지와 이어 보이게 하고, 테두리는 아래쪽을 비워 둔다.
const overallBib = (c) =>
  thin("M84 143 C82 137 80 132 79 127 M116 143 C118 137 120 132 121 127", INK, 9) +
  thin("M84 143 C82 137 80 132 79 127 M116 143 C118 137 120 132 121 127", c, 4.4) +
  P("M83 142 C94 139.5 106 139.5 117 142 C117.6 151 120.4 157 128.2 160 L127.6 172 L72.4 172 L71.8 160 C79.6 157 82.4 151 83 142 Z", c, 'stroke="none"') +
  P("M127.6 172 L128.2 160 C120.4 157 117.6 151 117 142 C106 139.5 94 139.5 83 142 C82.4 151 79.6 157 71.8 160 L72.4 172") +
  P("M93 147.5 h14 v5.5 c0 4 -14 4 -14 0 Z", dark(c, 0.92), 'stroke-width="2.4"') +
  C(86.4, 145.6, 3, "#f6cf5f", 'stroke-width="2.2"') + C(113.6, 145.6, 3, "#f6cf5f", 'stroke-width="2.2"');

// 하의 없이 입는 상의
const TOPS_AS_DRESS = new Set(["dress", "raincoat", "towelwrap"]);
// 머리를 덮는 모자. 이런 모자를 쓰면 앞머리 대신 모자 밑으로 보이는 옆머리만 그려서, 정수리나 옆머리가 모자 밖으로 삐져나오지 않는다.
export const COVERING_HATS = new Set(["cap", "beanie", "straw", "bucket"]);

export const HOLD_HAND = [44, 150.5], FRONT_HAND = [78.5, 158], NIBBLE_HAND = [84, 147];
const flipG = (inner) => `<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;
// 끈과 밑창 선까지 그린 운동화. 바지 밑단이 윗부분을 덮는다.
const shoe = (c) => {
  const line = isDeep(c) ? light(c, 0.6) : dark(c, 0.62);
  return P("M72.6 202 C73.6 195.6 80 193.6 87 193.8 C94.4 194 99.4 197 100.2 202.4 C101.4 207.6 100 211 96.2 211 H75.6 C71.4 211 71 206.6 72.6 202 Z", c) +
    thin("M75.4 206.4 Q86 207.8 97.4 206.4", line, 1.8, 0.75) + thin("M83.6 199.2 H90 M83 202.4 H90.4", line, 1.7, 0.8);
};
// 맨발. 신발과 같은 자리에 발등과 발가락 금만 그린다.
const bareFoot = (skin) => P("M74.6 203 C75.4 197.6 81 195.8 87.4 196 C94 196.2 98.6 198.8 99.4 203.4 C100.4 208 99 211 95.6 211 H77.2 C73.6 211 73.2 207 74.6 203 Z", skin) + thin("M90.6 205.6 V209 M94.6 206 V209", dark(skin, 0.7), 1.6, 0.7);
const legs = (skin, shoes, isBare) => {
  const leg = P("M80 164 L80 200 L97 200 L97 164 Z", skin) + (isBare ? bareFoot(skin) : shoe(shoes));
  return part("leg-l", leg) + part("leg-r", flipG(leg));
};

export const HAT = {
  none: () => "",
  cap: (c, c2) =>
    P("M34 66 C34 30 64 12 100 12 C136 12 166 30 166 66 Z", c) + thin("M100 16 V52 M100 14 C80 22 66 38 62 55 M100 14 C120 22 134 38 138 55", INK, 2, 0.22) +
    P("M34 62 C60 50 140 50 166 62 C172 82 28 82 34 62 Z", c2 ?? dark(c)) + thin("M50 68.5 C80 60.5 120 60.5 150 68.5", "#ffffff", 2.4, 0.3) + C(100, 12, 4, c2 ?? dark(c)),
  beanie: (c, c2) => P("M36 66 C34 28 66 8 100 8 C134 8 166 28 164 66 Z", c) + P("M36 56 h128 a8 8 0 0 1 8 8 v6 a8 8 0 0 1 -8 8 h-128 a8 8 0 0 1 -8 -8 v-6 a8 8 0 0 1 8 -8 Z", c2 ?? dark(c, 0.9)) + thin("M52 58 v18 M76 58 v18 M100 58 v18 M124 58 v18 M148 58 v18", INK, 2, 0.3) + C(100, 4, 11, "#ffffff"),
  beret: (c) => `<g transform="rotate(-8 100 40)">${E(96, 40, 70, 26, c)}</g>` + thin("M108 14 l5 -9", INK, 4),
  straw: (c, c2) => E(100, 60, 90, 14, c) + P("M48 58 C48 24 72 8 100 8 C128 8 152 24 152 58 C134 64 66 64 48 58 Z", c) + P("M48 44 C66 50 134 50 152 44 L152 58 C134 64 66 64 48 58 Z", c2 ?? "#e8695a"),
  bucket: (c) => P("M46 44 C46 16 154 16 154 44 L170 74 C124 86 76 86 30 74 Z", c) + thin("M42 56 C76 66 124 66 158 56", INK, 2.5, 0.45) + `<path d="M37 68 C78 80 122 80 163 68" fill="none" stroke="${INK}" stroke-width="1.8" stroke-dasharray="4 4" opacity="0.3"/>`,
  crown: (c = "#f6cf5f") =>
    P("M70 34 L68 6 L86 20 L100 2 L114 20 L132 6 L130 34 Z", c) + thin("M71.5 28 H128.5", INK, 2, 0.3) + [[68, 6], [100, 2], [132, 6]].map(([x, y]) => C(x, y, 3.6, c, 'stroke-width="2.6"')).join("") +
    C(100, 20, 3.4, "#e8695a", 'stroke-width="2.4"') + C(84.5, 23, 2.3, "#8fb4e3", 'stroke-width="2"') + C(115.5, 23, 2.3, "#8fb4e3", 'stroke-width="2"'),
  ribbon: (c) => P("M136 40 L112 26 L114 54 Z", c) + P("M136 40 L160 26 L158 54 Z", c) + C(136, 40, 7, c),
  catears: (c) => mirror(P("M46 46 L48 10 L78 28 Z", c) + P("M54 38 L55 22 L68 30 Z", BLUSH, NOSTROKE)),
  bunny: (c = "#ffffff") => mirror(`<g transform="rotate(-10 72 6)">${E(72, 4, 12, 30, c)}${E(72, 6, 5, 20, BLUSH, NOSTROKE)}</g>`),
  party: (c, c2) => P("M80 30 L100 -14 L120 30 Z", c) + thin("M88 14 L112 8 M84 24 L116 16", c2 ?? "#ffffff", 4) + P("M80 30 L100 -14 L120 30 Z") + C(100, -14, 7, c2 ?? "#ffffff"),
  sprout: () => thin("M100 24 C100 14 100 10 100 4", INK, 4) + P("M100 6 C88 -10 70 -4 74 6 C80 14 94 12 100 6 Z", "#9ccf9a") + P("M100 6 C112 -10 130 -4 126 6 C120 14 106 12 100 6 Z", "#9ccf9a"),
  headphones: (c) => thin("M40 84 C32 1 168 1 160 84", INK, 9) + thin("M40 84 C32 1 168 1 160 84", c, 4) + mirror(P("M30 76 h10 a6 6 0 0 1 6 6 v20 a6 6 0 0 1 -6 6 h-10 Z", c)),
  flower: (c) => [0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a} 146 46)">${C(146, 36, 7, c)}</g>`).join("") + C(146, 46, 5, "#f6cf5f"),
  // 곰돌이 후드는 머리 뒤와 앞을 따로 그려야 해서 character가 hoodBack, hoodFront로 직접 그린다.
  bearhood: () => "",
};
// 머리에 쓴 모자. 뒤쪽은 머리 뒤를 감싸고, 앞쪽은 얼굴만 내놓고 머리를 덮는다. 상의 후드와 곰돌이 후드가 같이 쓴다.
// 곰돌이 후드(bear)는 뒤에 귀를 달고 앞에 곰 얼굴과 밝은 테두리를 그린다.
const HOOD_OUTER = "M31 88 C27 42 60 13 100 13 C140 13 173 42 169 88 C169 122 144 143 100 143 C56 143 31 122 31 88 Z";
const HOOD_WINDOW = "M45 93 C43 66 67 53 100 53 C133 53 157 66 155 93 C155 117 133 132 100 132 C67 132 45 117 45 93 Z";
const hoodBack = (c, bear) => (bear ? mirror(C(50, 24, 17, c) + C(50, 25, 8.5, light(c, 0.55), NOSTROKE)) : "") + P(HOOD_OUTER, c);
// 앞머리는 얼굴 구멍 안에서만 보이게 잘라 그려서, 삐죽한 머리나 곱슬머리가 모자 밖으로 나오지 않는다.
const hoodFront = (c, hair, bear) => {
  const id = `hw${seamCount++}`;
  return `<clipPath id="${id}"><path d="${HOOD_WINDOW}"/></clipPath><g clip-path="url(#${id})">${hair}</g>` +
    `<path d="${HOOD_OUTER} ${HOOD_WINDOW}" fill="${c}" fill-rule="evenodd"/>` +
    thin(HOOD_WINDOW, INK, 9.4) + thin(HOOD_WINDOW, bear ? light(c, 0.55) : dark(c, 0.86), 4.4) +
    (bear
      ? E(100, 38.5, 10.5, 7.5, light(c, 0.55), 'stroke-width="2.6"') + E(100, 35.6, 3.6, 2.6, INK, NOSTROKE) + thin("M100 38 V41.5 M96.6 42.6 Q100 45 103.4 42.6", INK, 1.8) +
        C(82, 31.5, 2.8, INK, NOSTROKE) + C(118, 31.5, 2.8, INK, NOSTROKE)
      : thin("M100 16 V46", INK, 2, 0.25));
};

// 베레모 가운데를 지나는 선. 솟은 앞머리가 모자 위로 나오지 않게 이 선 아래만 그린다.
const underBeret = (svg) => {
  const id = `ub${seamCount++}`;
  return svg && `<clipPath id="${id}"><path d="M-60 62 L260 17 V260 H-60 Z"/></clipPath><g clip-path="url(#${id})">${svg}</g>`;
};

// 한 손에 드는 물건. 손이 (0, 0)에 있고 물건은 위로 뻗는다.
export const HELD = {
  icecream: () => P("M-8 -8 L0 12 L8 -8 Z", "#e9b97a") + thin("M-4 -6 L2 6 M4 -6 L-2 6", INK, 1.5, 0.35) + C(0, -17, 11.5, "#f7b2c4") + C(3, -29, 4, "#e8695a"),
  lollipop: () => thin("M0 10 V-12", INK, 6) + thin("M0 10 V-12", "#ffffff", 2.5) + C(0, -23, 12.5, "#ffffff") + thin("M0 -23 C4 -27 8 -21 3 -17 C-4 -13 -10 -22 -4 -29 C1 -34 10 -30 11 -23", "#e8695a", 3.5),
  balloon: (c = "#e8695a") => thin("M0 2 C4 -14 -10 -26 -12 -46", INK, 2.5) + E(-14, -68, 17, 21, c) + P("M-17 -47 L-11 -47 L-13 -52 Z", c) + thin("M-22 -76 q3 -8 9 -9", "#ffffff", 3, 0.8),
  flower: (c = "#f7b2c4") => thin("M0 10 V-18", "#6fae6c", 4.5) + P("M0 -4 C8 -8 12 -2 12 2 C6 4 2 2 0 -4 Z", "#9ccf9a") + [0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a} 0 -26)">${C(0, -35, 6.5, c)}</g>`).join("") + C(0, -26, 5, "#f6cf5f"),
  cup: () => thin("M3 -22 L7 -40", INK, 6) + thin("M3 -22 L7 -40", "#e8695a", 2.5) + P("M-10 -22 L10 -22 L7.5 8 L-7.5 8 Z", "#e7c7a0") + P("M-11 -26 h22 v5 h-22 Z", "#ffffff") + C(-3, 3, 1.8, INK, NOSTROKE) + C(3, 4, 1.8, INK, NOSTROKE) + C(0, -1, 1.8, INK, NOSTROKE),
  donut: () => C(0, -14, 14, "#e9b97a") + P("M-12 -18 C-10 -30 10 -30 12 -18 C9 -14 6 -19 2 -15 C-2 -11 -6 -17 -12 -18 Z", "#f7b2c4") + C(0, -15, 4, "#fbf7f2") + thin("M-6 -24 l2 2 M4 -25 l2 -1 M8 -20 l1 2", "#ffffff", 2),
  onigiri: () => P("M0 -34 C7 -34 18 -10 18 -5 C18 3 -18 3 -18 -5 C-18 -10 -7 -34 0 -34 Z", "#ffffff") + P("M-8 -12 h16 v13 h-16 Z", "#3a4a3f"),
  phone: () => P("M-9 -30 h18 a3 3 0 0 1 3 3 v30 a3 3 0 0 1 -3 3 h-18 a3 3 0 0 1 -3 -3 v-30 a3 3 0 0 1 3 -3 Z", "#44567a") + P("M-8 -25 h16 v20 h-16 Z", "#cfe6f5", 'stroke-width="2"'),
  wand: () => thin("M0 10 V-16", INK, 6) + thin("M0 10 V-16", "#f7b2c4", 2.5) + P(star(0, -28, 14), "#f6cf5f"),
  // 붕어빵. 꼬리를 쥐고 머리가 위로 가게 들어서 눈과 아가미, 비늘이 손에 가리지 않는다.
  fishbread: () =>
    `<g transform="translate(0 -2) rotate(62) scale(0.88) translate(-27 18)">` +
    P("M-21 -18 C-15 -32 7 -32 13 -21 L25 -31 C23 -23 23 -13 25 -5 L13 -15 C7 -4 -15 -4 -21 -18 Z", "#e2a45c") +
    thin("M-7 -28 q5 10 0 20", INK, 2, 0.55) + thin("M-1 -24 q3.4 3 0 6 M-1 -18 q3.4 3 0 6 M6 -21 q3.4 3 0 6", "#b9773a", 2) + thin("M19 -24 L21 -18 L19 -12", "#b9773a", 1.8) +
    C(-13.5, -20, 2, INK, NOSTROKE) + thin("M-19.5 -15 q2.6 1.4 4.6 0", INK, 1.8) + `</g>`,
};
// 두 손으로 가슴 앞에 드는 물건. 그림 좌표 그대로 그린다.
/** 돌보기에서 밥과 간식을 줄 때만 손에 쥐는 음식. 상점에서 팔지 않아서 HELD와 따로 둔다 */
export const FOOD = {
  gimbap: () => C(0, -16, 14, "#2f3b33") + C(0, -16, 10, "#ffffff") + C(-3, -18, 3, "#f6cf5f", NOSTROKE) + C(3.5, -13.5, 2.8, "#e8695a", NOSTROKE) + C(2.5, -21, 2.4, "#6fae6c", NOSTROKE) + C(-3, -11.5, 2.2, "#f3a06b", NOSTROKE),
  ricebowl: () => thin("M8 -20 L20 -38 M12 -18 L24 -36", INK, 2.6) + P("M-16 -14 C-14 -28 14 -28 16 -14 Z", "#ffffff") + P("M-18 -14 h36 C18 -2 10 4 0 4 C-10 4 -18 -2 -18 -14 Z", "#8fb4e3"),
  burger: () => P("M-16 -4 h32 C16 2 12 4 0 4 C-12 4 -16 2 -16 -4 Z", "#e2a45c") + P("M-17 -12 h34 v8 h-34 Z", "#7a4a32") + thin("M-18 -14 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0", "#6fae6c", 4) + P("M-17 -16 C-17 -34 17 -34 17 -16 Z", "#e2a45c") + thin("M-6 -26 l1 -1 M4 -28 l1 -1 M8 -22 l1 -1", "#fdf3e6", 2.4),
  pizza: () => P("M0 4 L-15 -28 C-6 -34 6 -34 15 -28 Z", "#f6cf5f") + thin("M-15 -28 C-6 -34 6 -34 15 -28", "#c98b4f", 6) + C(-4, -20, 3.4, "#e8695a", NOSTROKE) + C(4, -12, 3, "#e8695a", NOSTROKE) + C(4, -24, 2.6, "#e8695a", NOSTROKE),
  sandwich: () => P("M-18 -2 L18 -2 L0 -32 Z", "#fdf3e6") + thin("M-13 -9 L13 -9", "#6fae6c", 4) + thin("M-9.5 -15 L9.5 -15", "#f3a6b8", 3.6) + thin("M-6 -21 L6 -21", "#f6cf5f", 3.2),
  drumstick: () => thin("M0 4 L0 -10", INK, 8) + thin("M0 4 L0 -10", "#ffffff", 4) + C(-3.5, 5, 3.4, "#ffffff") + C(3.5, 5, 3.4, "#ffffff") + E(0, -22, 12, 15, "#c97b3f") + thin("M-5 -28 q2 -3 5 -3", "#e2a45c", 2.6),
  dumpling: () => P("M-18 -8 C-18 -28 18 -28 18 -8 C10 -4 -10 -4 -18 -8 Z", "#fbf7f2") + thin("M-8 -22 l2 6 M0 -24 v6 M8 -22 l-2 6", INK, 2, 0.55),
  noodles: () => thin("M6 -26 L14 -46 M10 -26 L18 -44", INK, 2.6) + P("M-15 -24 C-10 -32 10 -32 15 -24 Z", "#f3dc9a") + thin("M-8 -27 q3 -3 6 0 q3 3 6 0", "#e2b85c", 2) + P("M-15 -24 L15 -24 L11 4 L-11 4 Z", "#ffffff") + thin("M-14 -14 L14 -14", "#e8695a", 5),
  tteok: () => thin("M0 6 V-40", INK, 4.5) + thin("M0 6 V-40", "#e9b97a", 2) + E(0, -10, 8, 5.5, "#e8695a") + E(0, -21, 8, 5.5, "#e8695a") + E(0, -32, 8, 5.5, "#e8695a"),
  cookie: () => C(0, -16, 15, "#d9a066") + C(-5, -20, 2.2, "#5a3a2a", NOSTROKE) + C(4, -11, 2.2, "#5a3a2a", NOSTROKE) + C(5, -22, 2, "#5a3a2a", NOSTROKE) + C(-5, -10, 2, "#5a3a2a", NOSTROKE),
  cupcake: () => P("M-14 -12 C-16 -22 -6 -24 -4 -28 C0 -34 6 -30 6 -26 C14 -26 16 -18 14 -12 Z", "#f7b2c4") + C(1, -32, 3.2, "#e8695a") + P("M-12 -12 L12 -12 L9 4 L-9 4 Z", "#8fb4e3") + thin("M-5 -10 L-4 2 M0 -10 V2 M5 -10 L4 2", INK, 1.8, 0.4),
  candy: () => P("M-10 -16 L-21 -24 L-21 -8 Z", "#f3a6b8") + P("M10 -16 L21 -24 L21 -8 Z", "#f3a6b8") + E(0, -16, 11, 8.5, "#f3a6b8") + thin("M-5 -23 L1 -9 M3 -24 L8 -12", "#ffffff", 2.6),
  strawberry: () => P("M0 4 C-15 -6 -15 -26 0 -26 C15 -26 15 -6 0 4 Z", "#e8695a") + P("M-8 -26 L-3 -32 L0 -27 L3 -32 L8 -26 L0 -22 Z", "#6fae6c") + [[-5, -16], [4, -18], [0, -9], [-6, -7], [6, -8]].map(([x, y]) => C(x, y, 1.3, "#f6cf5f", NOSTROKE)).join(""),
  chocolate: () => P("M-11 -34 h22 v28 h-22 Z", "#7a4a32") + thin("M-11 -24 h22 M-11 -15 h22 M0 -34 v28", "#5a3a2a", 2) + P("M-12 -8 h24 v12 h-24 Z", "#e8695a"),
  pudding: () => E(0, 2, 17, 4.5, "#ffffff") + P("M-12 0 L-8 -22 L8 -22 L12 0 Z", "#f6cf5f") + P("M-8 -22 L8 -22 L7 -26 C3 -29 -3 -29 -7 -26 Z", "#a0602f"),
  icepop: () => thin("M0 6 V-6", INK, 6) + thin("M0 6 V-6", "#e9b97a", 2.5) + P("M-10 -4 V-30 C-10 -39 10 -39 10 -30 V-4 Z", "#9ccf9a") + thin("M-5 -28 V-12", "#ffffff", 2.6, 0.7),
};

export const FRONT = {
  // 검은 소형 카메라. 단차 진 윗판에 다이얼 두 개, 다이아몬드 무늬 몸통, 오른쪽으로 치우친 큰 렌즈, 양옆 은색 고리, 빨간 점. 끈과 글자는 없다.
  camera: () =>
    P("M103 137.5 h13 a2 2 0 0 1 2 2 v3 h-15 Z", "#2b2b2e", 'stroke-width="2.6"') +
    P("M84 138 h6 v4 h-6 Z M92 137.4 h9 v4.6 h-9 Z", "#3a3a3e", 'stroke-width="2.4"') +
    P("M83 142 h34 a4 4 0 0 1 4 4 v18 a4 4 0 0 1 -4 4 h-34 a4 4 0 0 1 -4 -4 v-18 a4 4 0 0 1 4 -4 Z", "#2f2f33") +
    thin("M80.5 147.5 h39", "#4a4a50", 1.6) +
    thin("M83 151 l6 6 M83 157 l6 6 M89 151 l-6 6 M89 157 l-6 6 M86 150 v0 M117 151 l-3 3 M117 157 l-3 3", "#56565c", 1.1, 0.7) +
    C(79, 146, 2.2, "#c9c9cf", 'stroke-width="1.6"') + C(121, 146, 2.2, "#c9c9cf", 'stroke-width="1.6"') +
    P("M91 149.4 h3.4 v2.4 h-3.4 Z", "#8a6a4a", 'stroke-width="1.2"') +
    C(115.4, 145.2, 2.1, "#e3342f", 'stroke-width="1.2"') +
    C(103, 156.5, 10.5, "#1c1c1f") + C(103, 156.5, 7.6, "#2a2a2e", 'stroke="#6b6b72" stroke-width="1.4"') +
    C(103, 156.5, 4.6, "#34466e", 'stroke-width="1.6"') + C(101.4, 154.8, 1.5, "#cfe6f5", NOSTROKE),
  gift: (c = "#f7b2c4") => P("M83 141 h34 v28 h-34 Z", c) + thin("M100 141 V169 M83 154 H117", "#f6cf5f", 5) + P("M83 141 h34 v28 h-34 Z") + P("M100 141 C92 129 84 135 100 141 C116 135 108 129 100 141 Z", "#f6cf5f"),
  heart: () => `<g transform="translate(100 154) scale(1.2) translate(-100 -154)" stroke-width="3.4">` + P("M100 170 C80 156 78 142 86 138 C92 135 98 139 100 145 C102 139 108 135 114 138 C122 142 120 156 100 170 Z", "#e8695a") + thin("M88 145 q2 -4 6 -4", "#ffffff", 3, 0.8) + "</g>",
  book: () => `<g transform="translate(100 156) scale(1.15) translate(-100 -156)" stroke-width="3.5">` + P("M82 142 C90 138 96 140 100 144 C104 140 110 138 118 142 L118 166 C110 162 104 164 100 168 C96 164 90 162 82 166 Z", "#ffffff") + thin("M100 144 V168", INK, 2.5) + P("M82 142 L80 144 L80 169 L100 171 L120 169 L120 144 L118 142 L118 166 C110 162 104 164 100 168 C96 164 90 162 82 166 Z", "#8fb4e3") + "</g>",
};
const drop = (x, y, rotate = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${P("M0 0 C-4 7 -5 12 -1.5 14.4 C2 16.6 5.4 12.6 4 8 C3.2 5.4 1.6 2.6 0 0 Z", "#bfe3f5", 'stroke="#7cc0e8" stroke-width="2"')}</g>`;
export const FACE = {
  eyes: {
    dot: () => C(80, 94, 4.8, INK, NOSTROKE) + C(120, 94, 4.8, INK, NOSTROKE),
    smile: () => thin("M74 95 Q80 88 86 95 M114 95 Q120 88 126 95", INK, 4),
    wink: () => C(80, 94, 4.8, INK, NOSTROKE) + thin("M114 95 Q120 88 126 95", INK, 4),
    big: () => C(80, 94, 6.5, INK, NOSTROKE) + C(120, 94, 6.5, INK, NOSTROKE) + C(82, 92, 2, "#ffffff", NOSTROKE) + C(122, 92, 2, "#ffffff", NOSTROKE),
    sleepy: () => thin("M73 95 Q80 99 87 95 M113 95 Q120 99 127 95", INK, 4) + thin("M74 90 h11 M115 90 h11", INK, 2.4, 0.35),
    sad: () => C(80, 95, 4.4, INK, NOSTROKE) + C(120, 95, 4.4, INK, NOSTROKE) + thin("M71 85 L86 80 M129 85 L114 80", INK, 3.4),
    // 아래 눈은 외형에서 고르지 않고 캐릭터의 게이지, 반응, 기분에만 쓴다(EYES_LABELS에 없다).
    // asleep은 잘 때 편안히 내려 감은 눈이다.
    asleep: () => thin("M73 93 Q80 100 87 93 M113 93 Q120 100 127 93", INK, 4),
    // teary는 배고픔: 글썽한 큰 눈 아래로 눈물이 고였다가 볼을 따라 한 줄 흐른다.
    // squeeze는 콕 찔렸을 때 질끈 감은 > < 눈이다.
    squeeze: () => thin("M73 88 L85 94 L73 100 M127 88 L115 94 L127 100", INK, 4),
    teary: () => mirror(
      C(80, 94, 6, INK, NOSTROKE) + C(82.2, 91.6, 2.1, "#ffffff", NOSTROKE) + C(77.6, 96.4, 1, "#ffffff", NOSTROKE) +
      thin("M73.6 100.4 Q80 103 86.4 100.4", "#7cc0e8", 2.6) +
      P("M75 101.4 C72.4 107 71.6 113 73.6 117.6 C75.4 121 79.6 120 79.8 116 C80 111 77.6 106 75 101.4 Z", "#bfe3f5", 'stroke="#7cc0e8" stroke-width="2"') +
      thin("M74.4 110 q-0.4 2.4 0.4 4.4", "#ffffff", 1.6, 0.9) +
      thin("M71 85 L86 80", INK, 3.4),
    ),
    // tired는 수면부족: 반쯤 감긴 눈 밑에 보랏빛 다크서클을 옅은 선 세 겹으로 번지게 깔고 잔주름을 한 줄 긋는다.
    tired: () => mirror(
      thin("M73 99.6 Q81 107.4 90 99.4", "#7d5d86", 7, 0.2) +
      thin("M74.2 100 Q81 105.4 88.8 99.8", "#6b4a74", 3.6, 0.3) +
      thin("M75.4 104.2 Q81.4 107.8 88 103.4", "#5a3f63", 1.4, 0.45) +
      P("M74.6 93.2 A5.4 4.8 0 0 0 85.4 93.2 Z", INK, NOSTROKE) +
      thin("M72.6 93.4 Q80 90.4 87.4 93.4", INK, 3.6),
    ),
    // sick은 기분 "아픔": 열이 올라 볼이 빨갛고, 눈썹이 처진 채 > < 눈을 질끈 감고, 관자놀이로 식은땀이 흐른다.
    sick: () => mirror(
      E(67, 106, 10.5, 6.2, "#ef6f66", 'stroke="none" opacity="0.5"') +
      thin("M61 103 l4 -4 M66 104 l4 -4 M71 105 l4 -4", "#d9534f", 1.8, 0.7) +
      thin("M74 89 L84 94 L74 99", INK, 4) +
      thin("M70 87 L86 80", INK, 3.4),
    ) + P("M142 66 C138 73 137 78 140.5 80.4 C144 82.6 147.4 78.6 146 74 C145.2 71.4 143.6 68.6 142 66 Z", "#bfe3f5", 'stroke="#7cc0e8" stroke-width="2"'),
    // flutter는 기분 "설렘": 반짝이는 큰 눈에 볼이 진하게 달아오른다.
    flutter: () => mirror(E(66, 106, 11, 6.6, "#ff8fa3", 'stroke="none" opacity="0.6"')) +
      [80, 120].map((x) => C(x, 94, 6.8, INK, NOSTROKE) + C(x + 2.2, 91.6, 2.3, "#ffffff", NOSTROKE) + C(x - 2.4, 96.8, 1.1, "#ffffff", NOSTROKE)).join(""),
    // anxious는 기분 "걱정": 눈썹 안쪽이 치켜 올라가고 눈동자가 작아진 채 볼로 식은땀이 흐른다.
    anxious: () => mirror(C(80, 95, 3.4, INK, NOSTROKE) + thin("M70 87 L86 79.5", INK, 3.4)) + drop(147, 80),
    // gloomy는 기분 "우울": 처진 눈썹 아래로 눈을 내리깔아서 눈동자가 아래 반쪽만 보인다. 핏기가 없어 보이게 볼터치도 뺀다(PALE_EYES).
    gloomy: () => mirror(P("M74.8 94.4 A5.2 5 0 0 0 85.2 94.4 Z", INK, NOSTROKE) + thin("M73 94.2 h14", INK, 3.4) + thin("M70 88 L85 82", INK, 3.2)),
    // miss는 기분 "보고 싶음": 눈썹이 처진 채 눈물이 그렁그렁한 큰 눈이고, 한쪽 눈꼬리에만 눈물이 한 방울 맺힌다.
    miss: () => mirror(
      C(80, 94.5, 6.4, INK, NOSTROKE) + C(82.2, 92, 2.2, "#ffffff", NOSTROKE) + C(77.6, 97, 1.1, "#ffffff", NOSTROKE) +
      thin("M73.8 101 Q80 103.4 86.2 101", "#7cc0e8", 2.4) +
      thin("M71 85 L86 80", INK, 3.4),
    ) + drop(126.5, 100.5, 0, 0.8),
    // sob은 기분 "뿌엥": > < 눈을 질끈 감은 채 양쪽 눈꼬리에서 보고 싶음과 같은 눈물방울이 떨어진다.
    sob: () => FACE.eyes.squeeze() + mirror(thin("M72.6 101 Q76 103 79.4 101.6", "#7cc0e8", 2.4) + drop(73.5, 102, 0, 1.05)),
    // wistful은 기분 "아련": 무난한 점 눈인데 오른쪽 눈꼬리에만 눈물이 살짝 맺힌다.
    wistful: () => FACE.eyes.dot() + thin("M115.4 100.2 Q120 102 124.6 100.2", "#7cc0e8", 2.2) + drop(125.5, 100.5, 0, 0.6),
    // swirl은 기분 "바쁨": 정신없어서 빙글빙글 도는 눈이다.
    swirl: () => mirror(thin("M80 94 a1.8 1.8 0 0 1 3.6 0 a3.6 3.6 0 0 1 -7.2 0 a5.4 5.4 0 0 1 10.8 0 a7.2 7.2 0 0 1 -14.4 0", INK, 2.6)),
    // angry는 삐짐: 미간 쪽으로 내려온 눈썹과 위가 깎인 눈동자로 흘겨본다.
    angry: () => mirror(
      P("M75.2 92.4 L84.8 94 A4.8 4.8 0 0 1 75.2 92.4 Z", INK, NOSTROKE) +
      thin("M71.5 83 L87.5 88.6", INK, 3.6),
    ),
  },
  mouth: {
    smile: () => thin("M93 107 Q100 114 107 107", INK, 4),
    open: () => P("M93 106 Q100 120 107 106 Z", "#e8695a", 'stroke-width="3.5"'),
    cat: () => thin("M92 107 Q96 112 100 107 Q104 112 108 107", INK, 3.5),
    flat: () => thin("M95 109 h10", INK, 4),
    yawn: () => E(100, 111, 4.6, 6.4, "#e8695a", 'stroke-width="3.2"'),
    drool: () => thin("M92 108 q4 -4 8 0 q4 4 8 0", INK, 3.5) + P("M106 111 q-2.6 4.6 0 6.4 q2.6 -1.8 0 -6.4 Z", "#bfe3f5", 'stroke-width="2"'),
    frown: () => thin("M93 112 Q100 105 107 112", INK, 4),
    // 아래 입은 외형에서 고르지 않고 기분에만 쓴다(MOUTH_LABELS에 없다).
    // wavy는 끙끙 앓거나 떨리는 구불구불한 입으로, 기분 "아픔"과 "걱정"에 쓴다.
    wavy: () => thin("M91 110 q3 -3.6 6 0 q3 3.6 6 0 q3 -3.6 6 0", INK, 3.4),
    // grit은 기분 "짜증": 이를 악문 지그재그 입이다.
    grit: () => thin("M91 111.5 l4.5 -4.5 l4.5 4.5 l4.5 -4.5 l4.5 4.5", INK, 3.4),
    // shout은 기분 "바쁨": 으아아 하고 크게 벌린 입이다.
    shout: () => P("M92 106.5 Q100 104 108 106.5 Q109.5 117.5 100 117.5 Q90.5 117.5 92 106.5 Z", "#e8695a", 'stroke-width="3.4"'),
    // pout은 기분 "보고 싶음": 작게 오므려 삐죽 내민 입이다.
    pout: () => thin("M95.5 111.6 Q100 106.4 104.5 111.6", INK, 3.6),
  },
};
// 기분 표정 뒤에 까는 효과. 캐릭터에 가려서 가장자리만 보이게 맨 밑에 그린다.
export const BACK_EFFECT = {
  // 분노: 등 뒤로 불길이 활활 치솟는다. 바깥 빨강, 가운데 주황, 안쪽 노랑을 겹친다.
  fire: () => {
    const FLAME = "M36 150 C16 126 12 92 24 64 C28 78 34 84 40 82 C32 56 42 30 60 16 C58 32 64 42 72 40 C68 18 82 -2 100 -12 C98 8 108 18 118 10 C124 0 122 -8 120 -14 C140 0 148 24 142 42 C150 38 154 28 154 18 C174 38 180 68 172 90 C168 78 164 74 158 74 C172 98 170 128 162 150 Z";
    const layer = (scale, fill, stroke) => `<g transform="translate(100 150) scale(${scale}) translate(-100 -150)">${P(FLAME, fill, stroke ? 'stroke-width="3.6"' : NOSTROKE)}</g>`;
    return layer(1, "#ef5a3c", true) + layer(0.8, "#f6923a") + layer(0.58, "#f6cf5f");
  },
};
// 기분 표정에 덧붙이는 효과. 앞머리와 모자에 가리지 않게 맨 위에 그린다. 외형에서는 고르지 않는다.
export const EFFECT = {
  // 설렘: 머리 옆으로 하트가 둥실 떠오른다.
  hearts: () => heart(160, 38, 1.15) + heart(172, 18, 0.75),
  // 걱정: 양옆으로 덜덜 떠는 선이다.
  shake: () => mirror(thin("M27 76 q-5 9 0 18 M20.5 80 q-3 5 0 10", INK, 2.6, 0.7)),
  // 우울: 머리 위에 비 내리는 먹구름이 떠 있다.
  cloud: () =>
    P("M138 33 C130 33 129 22 137 21 C138 11 152 9 157 16 C164 12 173 18 170 25 C176 27 174 34 167 33 Z", "#aeb4c4", 'stroke-width="3"') +
    thin("M143 40 l-2.4 7 M153 40 l-2.4 7 M163 40 l-2.4 7", "#7cc0e8", 2.6),
  // 짜증: 관자놀이에 돋은 핏대 표시다. 빨간 모자 위에서도 보이게 흰 선을 밑에 깐다.
  vein: () => {
    const d = "M-7 -2.5 Q-2.5 -2.5 -2.5 -7 M2.5 -7 Q2.5 -2.5 7 -2.5 M7 2.5 Q2.5 2.5 2.5 7 M-2.5 7 Q-2.5 2.5 -7 2.5";
    return `<g transform="translate(153 44) scale(1.35)">${thin(d, "#ffffff", 6)}${thin(d, "#e0483e", 3)}</g>`;
  },
  // 보고 싶음: 생각 풍선 안에 하트가 들어 있다.
  thought: () => C(138, 50, 2.6, "#ffffff", 'stroke-width="2"') + C(145, 43, 3.8, "#ffffff", 'stroke-width="2.2"') + E(160, 25, 16, 14, "#ffffff", 'stroke-width="3"') + heart(160, 26, 0.95),
  // 바쁨: 땀방울이 양옆으로 튄다.
  sweat: () => mirror(drop(34, 60, 135) + drop(37, 86, 110, 0.8)),
  // 응원: 오른쪽 위에 힘내라고 건네는 갈색 병 드링크가 기울어져 떠 있다. 주황 뚜껑, 노란 라벨에 빨간 하트를 그린다.
  drink: () => {
    const BOTTLE = "M-5 -13 L5 -13 L5 -9 C5 -6 10 -5 10 1 L10 21 C10 24 8 26 5 26 L-5 26 C-8 26 -10 24 -10 21 L-10 1 C-10 -5 -5 -6 -5 -9 Z";
    return `<g transform="translate(159 34) rotate(14)" stroke-width="3">`
      + P(BOTTLE, "#a8551f")
      + P("M-10 5 h20 v14 h-20 Z", "#f6c03f", 'stroke-width="2.4"')
      + heart(0, 12.5, 0.62)
      + thin("M-6 -2 C-7 4 -7 18 -6.5 22", "#ffffff", 2, 0.5)
      + P("M-6.5 -21 h13 a1.5 1.5 0 0 1 1.5 1.5 v6 h-16 v-6 a1.5 1.5 0 0 1 1.5 -1.5 Z", "#f29a2e")
      + thin("M-3.5 -19 v4 M0 -19 v4 M3.5 -19 v4", "#c96f17", 1.4, 0.8)
      + thin("M-21 -16 l-5 -3 M18 -24 l4 -5 M22 -6 l6 -1", INK, 2.4, 0.6)
      + `</g>`;
  },
};
// 여자 캐릭터 눈. 눈 옆에 짧은 직선으로 그린 속눈썹은 작게 보면 주름처럼 보여서, 기본은 눈 안에 흰 점만 넣는다.
// "short"는 눈에 붙은 곡선 한 가닥으로, 비교용으로 남겨 둔 시안이다.
const shortLash = (eyes, isRight) => thin(eyes === "smile" || (eyes === "wink" && isRight) ? "M74.2 94.8 Q72 95.6 70.2 94.4" : (() => { const r = eyes === "big" ? 6.5 : 4.8; return `M${80 - r + 0.6} 93.2 Q${80 - r - 2.6} 93.6 ${80 - r - 4.4} 91`; })(), INK, 2.8);
const lashes = (eyes = "dot", kind = "sparkle") => {
  if (kind === "short") return shortLash(eyes, false) + flipG(shortLash(eyes, true));
  if (eyes !== "dot" && eyes !== "wink") return "";
  return C(81.8, 92.2, 1.7, "#ffffff", NOSTROKE) + (eyes === "dot" ? C(121.8, 92.2, 1.7, "#ffffff", NOSTROKE) : "");
};

// 색 없이 저장된 하의와 안경을 그리는 색
const DENIM_BLUE = "#7f9ccb", BLACK_RIM = "#4a4b55";
const PALE_EYES = new Set(["gloomy"]);

/** 캐릭터 설정(cast.mjs의 한 줄)을 받아 겹친 순서대로 그린 SVG 조각을 돌려준다 */
const HEAD = "M100 30 C140 30 160 52 160 86 C160 120 138 138 100 138 C62 138 40 120 40 86 C40 52 60 30 100 30 Z";
let seamCount = 0;
// 앞머리 테두리가 뒷머리 위에 그대로 그려지면 정수리와 관자놀이에 경계선이 남는다.
// 앞머리를 그린 뒤 뒷머리 색을 한 번 더 덮어서 그 선만 지운다. 얼굴과 귀, 목 아래는 덮지 않고, 뒷머리 바깥 테두리는 남기려고 덮는 범위를 테두리 두께만큼 줄인다.
// 머리끈이나 머릿결처럼 머리 색으로 칠하지 않은 조각은 앞머리 밑에 가려져 있어야 해서 덮개에서 뺀다.
const hairOnly = (svg, color) => svg.replace(/<(?:path|circle|ellipse)\b[^>]*>/g, (shape) => (shape.includes(`fill="${color}"`) ? shape.replace(/ stroke(-width)?="[^"]*"/g, "") : ""));
// 곱슬머리는 동글동글한 테두리가 무늬라서 지우지 않는다.
const hideHairSeam = (back, front, color, hasEars) => {
  if (!back || front === "curly") return "";
  const id = `hs${seamCount++}`;
  const cover = hairOnly(back, color);
  const shape = cover.replace(/ (fill|opacity)="[^"]*"/g, "");
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-80" width="320" height="400">`
    + `<rect x="-60" y="-80" width="320" height="174" fill="#fff" stroke="none"/>`
    + `<g fill="none" stroke="#000" stroke-width="7">${shape}</g>`
    + `<g stroke="#000" stroke-width="4">${P(HEAD, "#000")}${hasEars ? mirror(C(42, 94, 9, "#000")) : ""}</g>`
    + `</mask><g mask="url(#${id})" stroke="none">${cover}</g>`;
};

// 엎어진 모습. 앞에서 보면 정수리가 바닥에 닿아 있고, 몸은 머리 뒤로 조금, 팔은 양옆으로 뻗고, 신발 밑창이 머리 너머로 보인다.
// 얼굴 앞에는 흘린 눈물이 고인 웅덩이를 깐다. 모자와 손에 든 물건은 벗겨진 셈 치고 그리지 않는다.
const PUDDLE = "#bfe3f5", PUDDLE_LINE = "#7cc0e8";
const collapsedCharacter = (s) => {
  const skin = s.skin ?? "#ffe3cf";
  const bear = s.hat?.[0] === "bearhood";
  const hood = bear || s.top[0] === "hoodie";
  const crown = bear ? s.hat[1] : hood ? s.top[1] : s.hair[1];
  const sleeve = FIXED_BODY[s.top[0]] ?? (TOP[s.top[0]] ? s.top[1] : "#ffffff");
  return [
    mirror(E(86, 130, 8.5, 6, s.shoes ?? "#ffffff") + thin("M81 130 h10", INK, 1.8, 0.4)),
    E(100, 150, 30, 15, sleeve),
    E(100, 207, 70, 11, PUDDLE, `stroke="${PUDDLE_LINE}" stroke-width="2.4"`),
    thin("M42 206 q8 -3 16 0 M146 209 q8 -3 16 0", "#ffffff", 2.2, 0.9),
    mirror(E(50, 190, 15, 7, sleeve) + C(33, 191, 7, skin)),
    bear ? mirror(C(72, 150, 10, crown) + C(72, 150, 4.5, dark(crown, 0.88), NOSTROKE)) : "",
    `<g transform="translate(100 176) scale(0.72 0.55) translate(-100 -84)">${P(HEAD, crown)}${hood ? "" : thin("M95 54 q5 -6 10 0 q-2 6 -7 4", dark(crown, 0.7), 2.8, 0.6)}</g>`,
    P("M30 203 c-4 -6 -2 -12 2 -13 c4 3 4 9 -2 13 Z", PUDDLE, `stroke="${PUDDLE_LINE}" stroke-width="1.8"`),
    P("M170 203 c4 -6 2 -12 -2 -13 c-4 3 -4 9 2 13 Z", PUDDLE, `stroke="${PUDDLE_LINE}" stroke-width="1.8"`),
  ].join("");
};

export const character = (s) => {
  if (s.collapsed) return collapsedCharacter(s);
  const skin = s.skin ?? "#ffe3cf";
  // 곰돌이 후드를 쓰면 상의 후드의 모자는 그 밑에 가린 셈 치고 그리지 않는다. 다른 모자는 상의 후드의 모자 위에 쓴다.
  const bear = s.hat?.[0] === "bearhood";
  const hood = bear || s.top[0] === "hoodie";
  const hoodColor = bear ? s.hat[1] : s.top[1];
  const [style, color] = s.hair;
  const covered = COVERING_HATS.has(s.hat?.[0]);
  const hair = covered ? underHat(style, color) : HAIR_FRONT[style](color);
  const lines = covered ? "" : HAIR_LINES[style](color);
  const po = s.both || s.nibble ? ["front", "front"] : [s.left ? "hold" : "down", s.right ? "hold" : "down"];
  const held = (item, flipped) => { const g = `<g transform="translate(${HOLD_HAND[0]} ${HOLD_HAND[1]}) scale(1.2)" stroke-width="3.4">${(HELD[item[0]] ?? FOOD[item[0]])(item[1])}</g>` + C(HOLD_HAND[0], HOLD_HAND[1], 7.5, skin); return flipped ? flipG(g) : g; };
  const pickedBack = s.back?.[0] ?? "none";
  const backStyle = (covered && BACK_UNDER_HAT[pickedBack]) || pickedBack;
  const tieColor = s.back?.[1] ?? "#e8695a";
  const loose = backStyle === "none" ? (HAIR_NAPE[style]?.(color) ?? "") : HAIR_BACK[backStyle](color, tieColor);
  const back = covered ? pressBack(loose) : loose;
  const hasEars = !COVERS_EARS.has(style);
  const onHead = s.hat?.[0] === "beret" ? underBeret : (svg) => svg;
  return [
    s.effect && BACK_EFFECT[s.effect] ? part("back-effect", BACK_EFFECT[s.effect]()) : "",
    part("hair-back", back),
    hood ? part("hood-back", hoodBack(hoodColor, bear)) : "",
    legs(skin, s.shoes ?? "#ffffff", s.barefoot),
    TOPS_AS_DRESS.has(s.top[0]) ? "" : part("bottom", (BOTTOM[s.bottom[0]] ?? BATH_BOTTOM[s.bottom[0]])(s.bottom[1] ?? DENIM_BLUE, s.bottom[2], skin)),
    part("torso", (TOP[s.top[0]] ?? BATH_TOP[s.top[0]])(s.top[1], s.top[2], skin, po)),
    s.bottom?.[0] === "overall" && !TOPS_AS_DRESS.has(s.top[0]) ? part("torso", overallBib(s.bottom[1] ?? DENIM_BLUE)) : "",
    hasEars ? part("ear", mirror(C(42, 94, 9, skin))) : "",
    part("head", P(HEAD, skin)),
    PALE_EYES.has(s.eyes) ? "" : part("cheek", s.flushed ? E(66, 106, 12, 7.4, FLUSH, NOSTROKE) + E(134, 106, 12, 7.4, FLUSH, NOSTROKE) : E(66, 106, 9, 5.5, BLUSH, NOSTROKE) + E(134, 106, 9, 5.5, BLUSH, NOSTROKE)),
    part("eye", FACE.eyes[s.eyes ?? "dot"]() + (s.lashes ? lashes(s.eyes, s.lash) : "")), part("mouth", FACE.mouth[s.mouth ?? "smile"]()), s.glasses ? part("glasses", GLASSES[s.glasses[0]](s.glasses[1] ?? BLACK_RIM)) : "",
    hood ? part("hood-front", hoodFront(hoodColor, `<g transform="translate(0 ${HOOD_DROP[style] ?? 0})">${hair}${lines}</g>`, bear)) : part("hair-front", onHead(hair)),
    hood ? "" : hideHairSeam(back, covered ? "" : style, color, hasEars) + part("hair-line", onHead(lines)) + part("hair-tie", HAIR_TIE[backStyle]?.(tieColor)),
    bear ? "" : part("hat", (HAT[s.hat?.[0] ?? "none"] ?? BATH_HAT[s.hat[0]])(s.hat?.[1], s.hat?.[2])),
    s.left ? part("held-l", held(s.left, false)) : "", s.right ? part("held-r", held(s.right, true)) : "",
    s.both ? part("front", FRONT[s.both[0]](s.both[1]) + mirror(C(FRONT_HAND[0], FRONT_HAND[1], 7.5, skin))) : "",
    s.nibble ? part("food", `<g transform="translate(100 149) scale(1.15)" stroke-width="3.4">${(HELD[s.nibble] ?? FOOD[s.nibble])()}</g>`) + part("front", mirror(C(NIBBLE_HAND[0], NIBBLE_HAND[1], 7.5, skin))) : "",
    s.effect && EFFECT[s.effect] ? part("effect", EFFECT[s.effect]()) : "",
  ].join("");
};
/** 캐릭터 한 명의 SVG. 한 문서에 여러 명을 넣을 때는 filter id가 겹치지 않게 id를 다르게 준다 */
export const svgOf = (s, size = 200, id = "w") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -44 220 264" width="${size}" height="${Math.round(size * 264 / 220)}" role="img" aria-label="${s.name}"><defs><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${s.seed ?? 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#${id})" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${character(s)}</g></svg>`;
