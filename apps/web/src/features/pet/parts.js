// 연인 키우기 캐릭터 파츠. 머리, 모자, 상의, 하의, 신발, 손에 든 물건을 따로 그려서 겹친다.
// 좌표는 200 x 220 그림판 기준이고 얼굴 가운데가 x = 100이다. 왼쪽만 그리고 mirror나 flipG로 오른쪽을 만든다.
export const INK = "#2d2b28", BLUSH = "#ffb3b8";
const P = (d, fill = "none", extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
const C = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
const E = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const thin = (d, color = INK, w = 2.5, op = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`;
const mirror = (s) => s + `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
const NOSTROKE = 'stroke="none"';
// 부위 이름을 단 묶음. canvas에서 그릴 때(rig.ts) 이 이름으로 관절을 나눠 움직인다. 이름을 바꾸면 rig.ts도 같이 바꾼다.
const part = (name, svg) => (svg ? `<g data-part="${name}">${svg}</g>` : "");
const light = (hex, k = 0.5) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("");
const dark = (hex, k = 0.82) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

const CAP = "M38 86 C34 42 64 22 100 22 C136 22 166 42 162 86";
export const HAIR_FRONT = {
  spiky: (c) => P(`${CAP} C158 74 154 66 148 60 L138 74 L128 60 L114 74 L100 60 L86 74 L72 60 L62 74 L52 60 C46 66 42 74 38 86 Z`, c),
  bowl: (c) => P(`${CAP} C162 74 160 70 156 66 C120 74 80 74 44 66 C40 70 38 74 38 86 Z`, c),
  part: (c) => P(`${CAP} C160 70 152 58 140 52 C120 68 86 74 50 68 C44 72 40 78 38 86 Z`, c),
  swept: (c) => P(`${CAP} C160 72 154 62 146 58 C132 70 112 70 102 50 C96 68 70 72 54 60 C46 66 40 76 38 86 Z`, c),
  buzz: (c) => P("M42 76 C40 44 66 26 100 26 C134 26 160 44 158 76 C150 58 130 50 100 50 C70 50 50 58 42 76 Z", c) + thin("M70 40 v5 M86 34 v5 M100 38 v5 M114 34 v5 M130 40 v5", INK, 2, 0.35),
  tuft: (c) => P("M38 86 C34 54 54 36 72 32 L66 14 L88 26 L98 6 L112 26 L134 14 L128 32 C146 36 166 54 162 86 C156 70 146 62 134 58 C112 68 88 68 66 58 C54 62 44 70 38 86 Z", c),
  curly: (c) => [[50, 66], [56, 46], [72, 32], [92, 24], [112, 24], [130, 32], [146, 46], [152, 66], [74, 54], [100, 48], [126, 54]].map(([x, y]) => C(x, y, 15, c)).join("") + P("M60 60 C70 40 130 40 142 60 C120 50 80 50 60 60 Z", c, NOSTROKE),
  ahoge: (c) => HAIR_FRONT.bowl(c) + thin("M100 22 C94 8 106 0 114 8", INK, 4),
  fringe: (c) => P(`${CAP} C162 78 160 72 158 68 C146 60 124 70 100 70 C76 70 54 60 42 68 C40 72 38 78 38 86 Z`, c),
  locks: (c) => HAIR_FRONT.fringe(c) + mirror(P("M40 76 C34 96 36 114 44 128 C52 116 52 98 48 80 Z", c)),
  // 장발. 가운데 가르마에서 이마 양옆으로 갈라져 내려와 귀를 덮고 어깨에 닿는다.
  longhair: (c) =>
    P(`${CAP} C156 64 132 50 100 44 C68 50 44 64 38 86 Z`, c) + mirror(LONG_SIDE(c)) + thin("M100 24 C99 32 100 38 100 44", dark(c, 0.7), 2, 0.6),
  // 숱을 친 일자 뱅(시스루뱅). 눈썹 위까지 내려온 다섯 묶음 사이로 이마가 비친다. 옆머리는 내리지 않는다.
  bang: (c) =>
    P(`${CAP} C162 80 160 74 155 68 C155 77 151 81 147 81 C143 81 139 77 139 68 Q136 65 133 68 C133 77 129 82 125 82 C121 82 117 77 117 68 Q114 65 111 68 C111 77 107 81.5 103 81.5 C99 81.5 95 77 95 68 Q92 65 89 68 C89 77 85 82 81 82 C77 82 73 77 73 68 Q70 65 67 68 C67 77 63 81 59 81 C55 81 51 77 51 68 C44 72 40 78 38 86 Z`, c) +
    thin("M104 54 C104 61 104.5 65 104 69 M80 55 C80 61 80.5 65 80 69 M128 55 C128 61 128.5 65 128 69", dark(c, 0.7), 1.8, 0.45),
};
// 머리를 덮는 모자. 이런 모자를 쓰면 앞머리 대신 모자 밑으로 보이는 옆머리만 그려서, 정수리나 옆머리가 모자 밖으로 삐져나오지 않는다.
// 멜빵 가슴판. 허리선까지 한 덩어리로 칠해서 바지와 이어 보이게 하고, 테두리는 아래쪽을 비워 둔다.
const overallBib = (c) =>
  thin("M84 143 C82 137 80 132 79 127 M116 143 C118 137 120 132 121 127", INK, 9) +
  thin("M84 143 C82 137 80 132 79 127 M116 143 C118 137 120 132 121 127", c, 4.4) +
  P("M83 142 C94 139.5 106 139.5 117 142 C117.6 151 120.4 157 128.2 160 L127.6 172 L72.4 172 L71.8 160 C79.6 157 82.4 151 83 142 Z", c, 'stroke="none"') +
  P("M127.6 172 L128.2 160 C120.4 157 117.6 151 117 142 C106 139.5 94 139.5 83 142 C82.4 151 79.6 157 71.8 160 L72.4 172") +
  P("M93 147.5 h14 v5.5 c0 4 -14 4 -14 0 Z", dark(c, 0.92), 'stroke-width="2.4"') +
  C(86.4, 145.6, 3, "#f6cf5f", 'stroke-width="2.2"') + C(113.6, 145.6, 3, "#f6cf5f", 'stroke-width="2.2"');

export const COVERING_HATS = new Set(["cap", "beanie", "straw", "bucket"]);
// 장발의 얼굴 옆 머리. 모자를 써도 모자 밑으로 그대로 보인다.
function LONG_SIDE(c) {
  return P("M40 70 C32 94 32 124 28 152 C36 158 48 157 55 149 C50 126 48 102 52 80 Z", c);
}
const UNDER_HAT_SIDE = "M38 88 C35 76 36 66 40 58 L56 60 C50 68 47 78 46 90 Z";
const underHat = (style, c) =>
  style === "curly"
    ? mirror(C(42, 70, 11, c) + C(41, 86, 9, c))
    : style === "longhair"
      ? mirror(LONG_SIDE(c))
      : style === "buzz"
        ? ""
        : mirror(P(UNDER_HAT_SIDE, c));

export const HAIR_BACK = {
  none: () => "",
  bob: (c) => P("M32 86 C28 40 62 18 100 18 C138 18 172 40 168 86 C172 112 172 128 166 140 C140 148 60 148 34 140 C28 128 28 112 32 86 Z", c),
  long: (c) => P("M32 86 C28 40 62 18 100 18 C138 18 172 40 168 86 L174 178 C162 190 146 188 138 180 L62 180 C54 188 38 190 26 178 Z", c),
  wavy: (c) => P("M32 86 C28 40 62 18 100 18 C138 18 172 40 168 86 C182 110 166 124 178 146 C186 166 170 184 152 178 Q144 190 132 180 L68 180 Q56 190 48 178 C30 184 14 166 22 146 C34 124 18 110 32 86 Z", c),
  twintail: (c, tie = "#e8695a") => mirror(P("M44 60 C18 62 2 96 12 140 C16 150 24 150 28 142 C42 124 50 100 48 78 Z", c) + C(42, 66, 7, tie)),
  buns: (c) => mirror(C(52, 28, 18, c) + thin("M44 24 q8 -6 14 2", INK, 2, 0.4)),
  topbun: (c) => C(100, 14, 20, c) + thin("M90 10 q10 -8 18 2", INK, 2, 0.4),
  pony: (c, tie = "#f6cf5f") => P("M148 40 C178 30 196 60 188 100 C186 116 176 126 166 128 C174 104 168 78 150 64 Z", c) + C(152, 50, 7, tie),
  braids: (c, tie = "#e8695a") => mirror([[42, 128], [40, 143], [38, 158]].map(([x, y]) => E(x, y, 10, 9, c)).join("") + C(37, 172, 6, tie) + P("M32 176 L30 190 L37 184 L44 190 L42 176 Z", c)),
};

const TORSO = "M80 128 C73 140 71 152 71 166 L129 166 C129 152 127 140 120 128 Z";
// 팔은 어깨에서 겨드랑이까지 열린 선으로 그린다. 몸통 테두리의 어깨 구간은 옷 색으로 덮어서, 어깨선이 팔 바깥선으로 그대로 이어지고 겨드랑이에서만 몸과 만난다.
const OPEN = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const shoulderCover = (c) => `<path d="M81 126 C76.5 133 74 139 72.7 144.5" fill="none" stroke="${c}" stroke-width="6.5" stroke-linecap="butt"/>`;
const ARM = {
  down: (sleeve, skin, long) => (long
    ? C(57.5, 163.5, 7.5, skin) + OPEN("M82 128 C69 130 57 142 51 156 L64.5 162.5 C67 156 69.5 151 72.6 146", sleeve)
    : OPEN("M72 134 C61 141 54 151 51.5 160 C49 170 62 173.5 65.5 164.5 C67.5 157 70 151 72.6 146", skin) + OPEN("M82 128 C71 130 62 136 57 145 L69.8 151.6 C70.6 149.6 71.6 147.8 72.6 146", sleeve)),
  // 물건을 옆으로 들어 올린 팔. 손은 HOLD_HAND 자리에 온다.
  hold: (sleeve, skin, long) => (long
    ? OPEN("M82 128 C70 129 56 135 45.5 141.5 L51.5 156 C60 153 67 150 72.6 146", sleeve)
    : OPEN("M72 134 C62 137 52 141 46 144 L51.5 157.5 C58 155 66 151 72.6 146", skin) + OPEN("M82 128 C72 129 64 132 57.5 135.5 L63 149.5 C66.5 148.2 70 147.2 72.6 146", sleeve)),
  // 두 손으로 가슴 앞에 든 팔. 손은 FRONT_HAND 자리에 온다.
  front: (sleeve, skin, long) => (long
    ? OPEN("M82 128 C68 130 54 140 55 152 C56 162 64 165.5 76 164.5 L76 151 L72.6 146", sleeve)
    : OPEN("M64 140 C54 146 53 160 64 164.5 L76 164.5 L76 151 L72.6 146", skin) + OPEN("M82 128 C70 130 61 136 58.5 145 L71.5 149.5 C71.9 148.3 72.2 147.1 72.6 146", sleeve)),
};
export const HOLD_HAND = [44, 150.5], FRONT_HAND = [78.5, 158], NIBBLE_HAND = [84, 147];
const flipG = (inner) => `<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;
// 긴 소매 위에 덧그리는 장식. 소매 끝단(cuff), 소매를 따라 내려가는 줄(stripe), 소매를 가로지르는 줄(cross)이고 줄은 [색, 굵기, 투명도]다.
// shine은 가죽처럼 반들거리는 소매에 긋는 끊어진 광택선이고, hem은 짧은 소매의 밑단 줄이다.
// 두 손으로 든 팔(front)은 소매 끝이 손과 물건에 가려서 끝단을 그리지 않는다.
const CUFF = { down: "M51 156 L64.5 162.5 L66.3 157.8 L53 151.4 Z", hold: "M45.5 141.5 L51.5 156 L56.2 154.3 L49.8 138.9 Z" };
const SLEEVE_LINE = { down: "M78 133.5 C70 136 62 144.5 57 154", hold: "M79 133 C70 134.5 60 139 51.5 144.5", front: "M79 133.5 C70 136 60 142.5 60.5 152 C61 157.5 66 160.3 72 160" };
const SLEEVE_CROSS = { down: "M58 144.5 L68.6 152.6", hold: "M60 134.6 L63.4 150.6", front: "M60.4 139.6 L71.6 147.6" };
const SHORT_HEM = { down: "M59.6 142 L71 147.9", hold: "M61 134.2 L66 147.6", front: "M59.8 141.5 L72 145.8" };
const sleeveTrim = (pose, trim) =>
  (trim.hem ? thin(SHORT_HEM[pose], ...trim.hem) : "") +
  (trim.stripe ? thin(SLEEVE_LINE[pose], ...trim.stripe) : "") +
  (trim.cross ? thin(SLEEVE_CROSS[pose], ...trim.cross) : "") +
  (trim.shine ? `<path d="${SLEEVE_LINE[pose]}" fill="none" stroke="${trim.shine}" stroke-width="2.8" stroke-dasharray="15 4.5 3 80"/>` : "") +
  (trim.cuff && CUFF[pose] ? P(CUFF[pose], trim.cuff, 'stroke-width="3"') : "");
const arm = (pose, sleeve, skin, long, trim) => shoulderCover(sleeve) + ARM[pose](sleeve, skin, long) + (trim ? sleeveTrim(pose, trim) : "");
const arms = (sleeve, skin, long, po = ["down", "down"], trim) => part("arm-l", arm(po[0], sleeve, skin, long, trim)) + part("arm-r", flipG(arm(po[1], sleeve, skin, long, trim)));
const LEATHER = "#42444d", LEATHER_LIGHT = "#5b5d69", LEATHER_SHINE = "#a3a5b3", SILVER = "#e4e5ea", DENIM = "#6f8ec6", STITCH = "#f7e3a6";
// 상의 색을 안에 받쳐 입은 티에 쓰고 겉옷은 정해진 색으로 그리는 상의
const FIXED_BODY = { leather: LEATHER, denim: DENIM };
// 옷 밑단. 몸통 맨 아래를 띠 모양으로 덮는다.
const HEM = "M71.2 159.5 L128.8 159.5 L129 166 L71 166 Z";
const zipper = (y1, y2, color = "#ffffff") => thin(`M100 ${y1} V${y2}`, INK, 4.6) + thin(`M100 ${y1} V${y2}`, color, 1.8);
// 턱 밑으로 보이는 세운 옷깃. 위쪽은 머리에 가린다.
// 턱 밑으로 보이는 둥근 목둘레 단
const crewNeck = (c) => P("M84 130 C90 141 110 141 116 130 L118.5 135 C110 147.5 90 147.5 81.5 135 Z", c, 'stroke-width="3"');
// 턱 밑으로 내려온 셔츠 깃
const shirtCollar = (c) => mirror(P("M100 139 L89 132 L85.5 142.5 L95.5 149.5 Z", c, 'stroke-width="3"'));
const DRESS = "M80 128 C74 140 70 152 60 186 Q100 197 140 186 C130 152 126 140 120 128 Z";
const standCollar = (c) => P("M83 130 C89 142 111 142 117 130 L120 136.5 C111 149.5 89 149.5 80 136.5 Z", c);
export const TOP = {
  tee: (c, c2, skin, po) => P(TORSO, c) + arms(c, skin, false, po, { hem: [INK, 2, 0.3] }) + crewNeck(dark(c, 0.9)),
  stripe: (c, c2, skin, po) => P(TORSO, c) + thin("M73 148.5 L127 148.5 M72 158.5 L128 158.5", c2, 5) + P(TORSO) + arms(c, skin, false, po, { hem: [c2, 3.2] }) + crewNeck(c2),
  long: (c, c2, skin, po) => P(TORSO, c) + thin("M72 161.5 H128", INK, 2, 0.25) + arms(c, skin, true, po, { cuff: dark(c, 0.9) }) + crewNeck(dark(c, 0.9)),
  // 후드는 모자를 머리에 쓴 모습이다. 모자는 머리 뒤와 앞을 따로 그려야 해서 character가 hoodBack, hoodFront로 그리고, 여기서는 몸통과 끈, 앞주머니만 그린다.
  hoodie: (c, c2, skin, po) =>
    P(TORSO, c) + P("M84.5 166 L88 158 Q100 156.2 112 158 L115.5 166", dark(c, 0.9), 'stroke-width="3"') + arms(c, skin, true, po, { cuff: dark(c, 0.9) }) +
    thin("M93.5 142 V154 M106.5 142 V154", INK, 5.2) + thin("M93.5 142 V154 M106.5 142 V154", "#ffffff", 2.2) +
    C(93.5, 155.5, 2.3, "#ffffff", 'stroke-width="1.8"') + C(106.5, 155.5, 2.3, "#ffffff", 'stroke-width="1.8"'),
  // 넥타이는 포인트 색이 있을 때만 맨다. 없으면 단추를 그린다.
  shirt: (c, c2, skin, po) =>
    P(TORSO, c) + thin("M100 146 V166", INK, 2, 0.4) + arms(c, skin, true, po, { cuff: light(c, 0.5) }) +
    (c2 ? P("M97.2 146 L102.8 146 L105 157.5 L100 163 L95 157.5 Z", c2, 'stroke-width="3"') : C(100, 154, 1.7, "#ffffff", 'stroke-width="1.4"') + C(100, 161, 1.7, "#ffffff", 'stroke-width="1.4"')) +
    shirtCollar("#ffffff"),
  sweater: (c, c2, skin, po) => P(TORSO, c) + thin("M73 158 h54", c2 ?? dark(c, 0.85), 4) + P(TORSO) + arms(c, skin, true, po, { cuff: c2 ?? dark(c, 0.85) }) + crewNeck(c2 ?? dark(c, 0.85)),
  dress: (c, c2, skin, po) =>
    P(DRESS, c) + (c2 ? thin("M63 178 Q100 189 137 178", c2, 4) + P(DRESS) : "") + arms(c, skin, false, po, { hem: c2 ? [c2, 3.2] : [INK, 2, 0.3] }) +
    mirror(P("M100 140 C95 140 88.5 137 85 133 C82.5 140 86 147.5 93 148.5 C97 148.5 99.6 145 100 140 Z", "#ffffff", 'stroke-width="3"')),
  sailor: (c, c2, skin, po) =>
    P(TORSO, "#ffffff") + arms("#ffffff", skin, false, po, { hem: [c, 3.2] }) + P("M76 130 L100 153 L124 130 L116 124 L100 139 L84 124 Z", c) + thin("M81.5 132 L100 149.5 L118.5 132", "#ffffff", 1.7) +
    P("M95.5 151 L104.5 151 L109 163 L100 158.5 L91 163 Z", c2 ?? "#e8695a", 'stroke-width="3"') + C(100, 152, 2.6, c2 ?? "#e8695a", 'stroke-width="2.4"'),
  // 라이더 자켓. 앞을 열어 입어서 안에 받쳐 입은 티가 보이고, 상의 색은 그 티에 쓴다. 가죽은 검은색으로만 그린다.
  // 넓은 옷깃과 똑딱단추, 앞섶의 은색 지퍼, 밑단 벨트와 버클, 소매의 광택선으로 가죽 자켓임을 보여 준다.
  leather: (c, c2, skin, po) =>
    P(TORSO, LEATHER) + P("M90.5 131 L109.5 131 L108.6 166 L91.4 166 Z", c, 'stroke-width="3"') +
    mirror(P("M71.2 159.6 L91.3 159.6 L91.4 166 L71 166 Z", LEATHER_LIGHT, 'stroke-width="2.6"') + thin("M91 155.5 V159.6", SILVER, 1.8)) +
    P("M110 158.4 h6.6 v8.2 h-6.6 Z", SILVER, 'stroke-width="2"') + thin("M75.5 154 L83 150.6", SILVER, 1.8) + P(TORSO) +
    arms(LEATHER, skin, true, po, { shine: LEATHER_SHINE, cuff: LEATHER_LIGHT }) +
    mirror(P("M90.5 132 L76.5 140.5 L81.5 144.5 L78.5 148 L91.2 155.5 Z", LEATHER_LIGHT, 'stroke-width="2.6"') + C(80.6, 141.6, 1.4, SILVER, NOSTROKE)),
  // 져지(트랙 재킷). 소매 줄은 포인트 색이다.
  jersey: (c, c2, skin, po) =>
    P(TORSO, c) + P(HEM, dark(c, 0.85), 'stroke-width="3"') + thin("M74 151 H126", c2 ?? "#ffffff", 3.4) + P(TORSO) +
    arms(c, skin, true, po, { stripe: [c2 ?? "#ffffff", 3.4], cuff: dark(c, 0.85) }) + standCollar(c) + zipper(140, 166) + P("M97.6 146 h4.8 v5 h-4.8 Z", SILVER, 'stroke-width="1.8"'),
  // 청자켓은 청색으로만 그리고, 상의 색은 안에 받쳐 입은 티에 쓴다.
  denim: (c, c2, skin, po) =>
    P(TORSO, DENIM) + P(HEM, dark(DENIM, 0.86), 'stroke-width="3"') + P("M91 131 L109 131 L106.5 166 L93.5 166 Z", c, 'stroke-width="3"') +
    mirror(P("M77 151.5 h10.5 v4 l-5.2 3 l-5.3 -3 Z", light(DENIM, 0.22), 'stroke-width="2.4"') + C(82.2, 153.4, 1.3, "#f6cf5f", NOSTROKE) + thin("M90.6 150 L92 159", STITCH, 1.5, 0.95)) + P(TORSO) +
    arms(DENIM, skin, true, po, { cuff: dark(DENIM, 0.86) }) +
    mirror(P("M91 131 L97 148 L85 146.5 L79.5 137 Z", light(DENIM, 0.22), 'stroke-width="3"')),
  // 야구 점퍼. 몸통은 상의 색, 소매와 가슴의 별은 포인트 색이다.
  varsity: (c, c2, skin, po) =>
    P(TORSO, c) + P(HEM, dark(c, 0.78), 'stroke-width="3"') + thin("M72.5 162.8 H127.5", c2 ?? "#fff6ec", 1.7) + P(TORSO) +
    arms(c2 ?? "#fff6ec", skin, true, po, { cuff: dark(c, 0.78) }) + standCollar(dark(c, 0.78)) + thin("M84 139.5 C92 147 108 147 116 139.5", c2 ?? "#fff6ec", 1.7) +
    thin("M100 149 V159", INK, 2, 0.45) + C(100, 152, 1.7, "#ffffff", 'stroke-width="1.4"') + C(100, 157.5, 1.7, "#ffffff", 'stroke-width="1.4"') +
    P(star(85.5, 153, 5.2), c2 ?? "#fff6ec", 'stroke-width="1.8"'),
  // 패딩. 몸통과 소매를 가로지르는 누빔선으로 빵빵한 모양을 낸다.
  padding: (c, c2, skin, po) =>
    P("M80 128 C71 140 68.5 152 69 167 L131 167 C131.5 152 129 140 120 128 Z", c) + thin("M71 150.5 Q100 153.5 129 150.5 M70 159.5 Q100 162.5 130 159.5", INK, 2.2, 0.4) +
    arms(c, skin, true, po, { cross: [INK, 2.2, 0.4], cuff: dark(c, 0.85) }) + standCollar(c) + thin("M82 138.5 C91 147 109 147 118 138.5", INK, 2, 0.35) + zipper(148, 167),
  cardigan: (c, c2, skin, po) =>
    P(TORSO, c) + P(HEM, dark(c, 0.88), 'stroke-width="3"') + P(TORSO) + arms(c, skin, true, po, { cuff: dark(c, 0.88) }) +
    P("M88 131 L112 131 L100 157 Z", "#ffffff", NOSTROKE) + thin("M88 131 L100 157 L112 131", INK, 7.4) + thin("M88 131 L100 157 L112 131", c2 ?? "#ffffff", 3.4) +
    thin("M100 157 V166", INK, 2.2, 0.5) + C(100, 161.5, 2, c2 ?? "#ffffff", 'stroke-width="1.6"'),
  // 맨투맨. 가슴의 하트는 포인트 색이다.
  sweatshirt: (c, c2, skin, po) =>
    P(TORSO, c) + P(HEM, dark(c, 0.88), 'stroke-width="3"') + P(TORSO) + arms(c, skin, true, po, { cuff: dark(c, 0.88) }) +
    crewNeck(dark(c, 0.88)) + heart(100, 154, 0.8, c2 ?? "#e8695a"),
  turtleneck: (c, c2, skin, po) =>
    P(TORSO, c) + thin("M83 150 V166 M91.5 151 V166 M100 151.5 V166 M108.5 151 V166 M117 150 V166", INK, 1.8, 0.2) + P(TORSO) + arms(c, skin, true, po) +
    P("M82 129 C81 139 84 145 91 148 C97 150 103 150 109 148 C116 145 119 139 118 129 Z", c) + thin("M86 142 C94 146.5 106 146.5 114 142", INK, 2, 0.35),
  // 민소매. 어깨끈만 남기고 팔은 맨살로 그린다.
  tank: (c, c2, skin, po) =>
    P(TORSO, c) + arms(skin, skin, true, po) + thin("M80.5 137 C79 141.5 78 145 76.5 148.5 M119.5 137 C121 141.5 122 145 123.5 148.5", INK, 3) +
    P("M90 131 C93 146 107 146 110 131 Z", skin, 'stroke-width="3"'),
  // 체크 셔츠. 체크 줄은 포인트 색이다.
  flannel: (c, c2, skin, po) =>
    P(TORSO, c) + thin("M86 134 V166 M114 134 V166 M72.5 149 H127.5 M71.5 159 H128.5", c2 ?? "#ffffff", 3.4, 0.9) + thin("M90.5 134 V166 M109.5 134 V166 M72.5 153.5 H127.5", dark(c, 0.72), 1.5, 0.8) + P(TORSO) +
    arms(c, skin, true, po, { stripe: [c2 ?? "#ffffff", 3, 0.9], cross: [c2 ?? "#ffffff", 3, 0.9] }) +
    thin("M100 146 V166", INK, 2, 0.45) + shirtCollar(light(c, 0.35)),
  // 코트. 엉덩이를 덮는 길이라 바지는 밑단만 보인다. 안에 받쳐 입은 옷은 포인트 색이다.
  coat: (c, c2, skin, po) =>
    P("M80 128 C72 140 68 160 66 185 L134 185 C132 160 128 140 120 128 Z", c) + thin("M100 153 V185", INK, 2.4, 0.5) +
    thin("M69.6 161 H130.4", INK, 8.6) + thin("M70 161 H130", dark(c, 0.78), 4.6) + P("M95.5 157.2 h9 v7.6 h-9 Z", "#f6cf5f", 'stroke-width="2.2"') +
    mirror(C(92.5, 173.5, 1.9, INK, NOSTROKE)) + arms(c, skin, true, po) +
    mirror(P("M88 131 L100 153 L89.5 155 L80 143 Z", dark(c, 0.9), 'stroke-width="3"')) + P("M88.5 131 L111.5 131 L100 153 Z", c2 ?? "#ffffff", 'stroke-width="3"'),
  // 니트 조끼. 흰 셔츠 위에 입고, 브이넥 테두리와 밑단 줄은 포인트 색이다.
  vest: (c, c2, skin, po) =>
    P(TORSO, c) + thin("M72 161.5 H128", c2 ?? "#ffffff", 3) + P(TORSO) + arms("#ffffff", skin, true, po) +
    thin("M80 138 C78.6 142 77.4 145.4 76 148.5 M120 138 C121.4 142 122.6 145.4 124 148.5", INK, 3) +
    P("M88 131 L112 131 L100 155 Z", "#ffffff", NOSTROKE) + thin("M88 131 L100 155 L112 131", INK, 7.4) + thin("M88 131 L100 155 L112 131", c2 ?? "#ffffff", 3.4) +
    mirror(P("M100 139.5 L91.5 133 L89 141 L96 146.5 Z", "#ffffff", 'stroke-width="2.6"')),
  raincoat: (c, c2, skin, po) =>
    P("M80 128 C72 140 68 160 66 182 L134 182 C132 160 128 140 120 128 Z", c) + thin("M100 140 V182", INK, 2.5, 0.5) + C(96, 150, 2.5, INK, NOSTROKE) + C(96, 164, 2.5, INK, NOSTROKE) +
    mirror(P("M73 167 h13.5 v5 h-13.5 Z", dark(c, 0.9), 'stroke-width="2.6"')) +
    arms(c, skin, true, po, { cuff: dark(c, 0.9) }),
};
export const BOTTOM = {
  none: () => "",
  shorts: (c) => P("M73 160 L127 160 L129 187 L103 187 L100 179 L97 187 L71 187 Z", c) + thin("M100 167 V174", INK, 2, 0.35) + mirror(thin("M75.5 168 q5 5.5 10.5 3", INK, 2, 0.3) + thin("M71.6 182.8 L98.4 182.8", INK, 2, 0.28)),
  pants: (c) => P("M73 160 L127 160 L124 199 L103 199 L100 180 L97 199 L76 199 Z", c) + thin("M100 167 V176", INK, 2, 0.35) + mirror(thin("M75.5 168 q5 5.5 10.5 3", INK, 2, 0.3)),
  skirt: (c) => P("M76 158 L124 158 L138 187 Q100 197 62 187 Z", c) + thin("M88 164 L84 190 M100 164 V192 M112 164 L116 190", INK, 2, 0.3),
  // 바지는 상의 밑에, 가슴판과 어깨끈은 character가 상의 위에 overallBib으로 한 번 더 그린다.
  overall: (c) => P("M73 160 L127 160 L124 199 L103 199 L100 180 L97 199 L76 199 Z", c),
};
const PANTS = BOTTOM.pants;
Object.assign(BOTTOM, {
  // 청바지. 접어 올린 밑단과 주머니 박음질을 그린다.
  jeans: (c) =>
    PANTS(c) + mirror(thin("M75 168.5 q6.5 7 13.5 3", STITCH, 1.8) + P("M74.4 190.5 L98.8 190.5 L97.6 199.5 L75.2 199.5 Z", light(c, 0.5), 'stroke-width="3"') + thin("M76.5 193.6 H96.6", STITCH, 1.4)) +
    thin("M100 167 V177", INK, 2, 0.4),
  // 츄리닝 바지. 통이 넓고 발목을 조이는 밑단에 옆줄이 있다.
  joggers: (c) =>
    P("M73 160 L127 160 C130.5 174 129.5 186 123.5 193 L123.5 199 L103 199 L103 193 L100 180 L97 193 L97 199 L76.5 199 L76.5 193 C70.5 186 69.5 174 73 160 Z", c) +
    mirror(thin("M76.6 167 C74.6 176 75.2 185 79.4 191.6", "#ffffff", 3.2) + P("M76.5 193 L97 193 L97 199 L76.5 199 Z", dark(c, 0.82), 'stroke-width="3"')),
  // 라이더 바지. 가죽 자켓처럼 검은색으로만 그리고, 허벅지의 광택과 무릎의 누빔 줄로 가죽임을 보여 준다.
  leatherpants: () =>
    PANTS(LEATHER) + thin("M100 167 V176", INK, 2, 0.5) +
    mirror(thin("M80.4 168.5 C79.6 172 79.6 175.5 80 178.5", LEATHER_SHINE, 3) + thin("M78 182 H96.6 M78.3 185.5 H96.9 M78.6 189 H97.2", LEATHER_SHINE, 1.5, 0.85) + thin("M92.6 193 V196.5", LEATHER_SHINE, 2.4)),
  // 슬랙스. 통이 넓고 다리 가운데에 주름선이 있다.
  slacks: (c) =>
    P("M73 160 L127 160 L128.5 199 L102.5 199 L100 178 L97.5 199 L71.5 199 Z", c) + mirror(thin("M85.5 167.5 L84.8 197", INK, 2, 0.38)),
  // 카고 바지. 허벅지 옆에 덮개 달린 주머니가 있다.
  cargo: (c) =>
    P("M73 160 L127 160 L127.5 199 L102.5 199 L100 180 L97.5 199 L72.5 199 Z", c) +
    mirror(P("M72.6 175.5 L84 175.5 L84.4 189.5 L72.5 189.5", dark(c, 0.88), 'stroke-width="2.6"') + thin("M72.8 180 L84 180", INK, 2, 0.6)),
  // 체크 치마
  checkskirt: (c) =>
    P("M76 158 L124 158 L138 187 Q100 197 62 187 Z", c) +
    thin("M90 160 L85 191 M110 160 L115 191 M69.5 174.5 Q100 183 130.5 174.5", dark(c, 0.7), 3.6, 0.85) +
    thin("M100 160 V193 M66 182.5 Q100 191.5 134 182.5", "#ffffff", 1.8, 0.85) +
    P("M76 158 L124 158 L138 187 Q100 197 62 187 Z"),
});
const legs = (skin, shoes) => {
  const leg = P("M80 172 L80 200 L97 200 L97 172 Z", skin) + E(86, 203, 14, 8, shoes);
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

const star = (cx, cy, r) => { let d = ""; for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; d += `${i ? "L" : "M"}${(cx + rr * Math.cos(an)).toFixed(1)} ${(cy + rr * Math.sin(an)).toFixed(1)} `; } return d + "Z"; };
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
const heart = (x, y, scale = 1, color = "#f47c8f") =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${P("M0 6 C-8 0 -9 -5.5 -5 -7.2 C-2.4 -8.2 0 -6.4 0 -4 C0 -6.4 2.4 -8.2 5 -7.2 C9 -5.5 8 0 0 6 Z", color, 'stroke-width="2.6"')}</g>`;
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
const glasses = () => C(80, 94, 13, "none", 'stroke-width="3"') + C(120, 94, 13, "none", 'stroke-width="3"') + thin("M93 94 h14", INK, 3);

const PALE_EYES = new Set(["gloomy"]);
// 뜬 눈만 깜빡인다. 웃는 눈이나 감은 눈은 이미 닫힌 선이라 접으면 어색하다.
const BLINK_EYES = new Set(["dot", "big", "sad"]);

/** 캐릭터 설정(cast.mjs의 한 줄)을 받아 겹친 순서대로 그린 SVG 조각을 돌려준다 */
const HEAD = "M100 30 C140 30 160 52 160 86 C160 120 138 138 100 138 C62 138 40 120 40 86 C40 52 60 30 100 30 Z";
let seamCount = 0;
// 앞머리 테두리가 뒷머리 위에 그대로 그려지면 정수리와 관자놀이에 경계선이 남는다.
// 앞머리를 그린 뒤 뒷머리 색을 한 번 더 덮어서 그 선만 지운다. 얼굴과 귀, 목 아래는 덮지 않고, 뒷머리 바깥 테두리는 남기려고 덮는 범위를 테두리 두께만큼 줄인다.
// 머리끈처럼 머리 색이 아닌 조각은 앞머리 밑에 가려져 있어야 해서 덮개에서 뺀다.
const hairOnly = (svg, color) =>
  svg.replace(/ stroke(-width)?="[^"]*"/g, "").replace(/ fill="([^"]*)"/g, (all, fill) => (fill === color ? all : ' fill="none"'));
// 곱슬머리는 동글동글한 테두리가 무늬라서 지우지 않는다.
const hideHairSeam = (back, front, color) => {
  if (!back || front === "curly") return "";
  const id = `hs${seamCount++}`;
  const shape = back.replace(/ (fill|stroke|stroke-width|opacity)="[^"]*"/g, "");
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-80" width="320" height="400">`
    + `<rect x="-60" y="-80" width="320" height="174" fill="#fff" stroke="none"/>`
    + `<g fill="none" stroke="#000" stroke-width="7">${shape}</g>`
    + `<g stroke="#000" stroke-width="4">${P(HEAD, "#000")}${mirror(C(42, 94, 9, "#000"))}</g>`
    + `</mask><g mask="url(#${id})" stroke="none">${hairOnly(back, color)}</g>`;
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
  const hair = COVERING_HATS.has(s.hat?.[0]) ? underHat(s.hair[0], s.hair[1]) : HAIR_FRONT[s.hair[0]](s.hair[1]);
  const po = s.both || s.nibble ? ["front", "front"] : [s.left ? "hold" : "down", s.right ? "hold" : "down"];
  const held = (item, flipped) => { const g = `<g transform="translate(${HOLD_HAND[0]} ${HOLD_HAND[1]}) scale(1.2)" stroke-width="3.4">${(HELD[item[0]] ?? FOOD[item[0]])(item[1])}</g>` + C(HOLD_HAND[0], HOLD_HAND[1], 7.5, skin); return flipped ? flipG(g) : g; };
  const back = HAIR_BACK[s.back?.[0] ?? "none"](s.hair[1], s.back?.[1]);
  return [
    s.effect && BACK_EFFECT[s.effect] ? part("back-effect", BACK_EFFECT[s.effect]()) : "",
    part("hair-back", back),
    hood ? part("hood-back", hoodBack(hoodColor, bear)) : "",
    legs(skin, s.shoes ?? "#ffffff"),
    s.top[0] === "dress" || s.top[0] === "raincoat" ? "" : part("bottom", BOTTOM[s.bottom[0]](s.bottom[1])),
    part("torso", TOP[s.top[0]](s.top[1], s.top[2], skin, po)),
    s.bottom?.[0] === "overall" ? part("torso", overallBib(s.bottom[1])) : "",
    part("ear", mirror(C(42, 94, 9, skin))),
    part("head", P(HEAD, skin)),
    PALE_EYES.has(s.eyes) ? "" : part("cheek", E(66, 106, 9, 5.5, BLUSH, NOSTROKE) + E(134, 106, 9, 5.5, BLUSH, NOSTROKE)),
    part("eye", blinking(s, FACE.eyes[s.eyes ?? "dot"]() + (s.lashes ? lashes(s.eyes, s.lash) : ""))), part("mouth", FACE.mouth[s.mouth ?? "smile"]()), s.glasses ? part("glasses", glasses()) : "",
    hood ? part("hood-front", hoodFront(hoodColor, hair, bear)) : part("hair-front", hair),
    hood ? "" : hideHairSeam(back, COVERING_HATS.has(s.hat?.[0]) ? "" : s.hair[0], s.hair[1]),
    bear ? "" : part("hat", HAT[s.hat?.[0] ?? "none"](s.hat?.[1], s.hat?.[2])),
    s.left ? part("held-l", held(s.left, false)) : "", s.right ? part("held-r", held(s.right, true)) : "",
    s.both ? part("front", FRONT[s.both[0]](s.both[1]) + mirror(C(FRONT_HAND[0], FRONT_HAND[1], 7.5, skin))) : "",
    s.nibble ? part("food", `<g transform="translate(100 149) scale(1.15)" stroke-width="3.4">${(HELD[s.nibble] ?? FOOD[s.nibble])()}</g>`) + part("front", mirror(C(NIBBLE_HAND[0], NIBBLE_HAND[1], 7.5, skin))) : "",
    s.effect && EFFECT[s.effect] ? part("effect", EFFECT[s.effect]()) : "",
  ].join("");
};
/** s.blink가 있으면 눈을 깜빡이는 묶음으로 감싼다. 값(초)만큼 깜빡임을 앞당겨서 여러 명이 같이 깜빡이지 않게 한다 */
const blinking = (s, eyes) =>
  s.blink === undefined || !BLINK_EYES.has(s.eyes ?? "dot") ? eyes : `<g class="character-blink" style="animation-delay:-${s.blink}s">${eyes}</g>`;
/** 캐릭터 한 명의 SVG. 한 문서에 여러 명을 넣을 때는 filter id가 겹치지 않게 id를 다르게 준다 */
export const svgOf = (s, size = 200, id = "w") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -44 220 264" width="${size}" height="${Math.round(size * 264 / 220)}" role="img" aria-label="${s.name}"><defs><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${s.seed ?? 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#${id})" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${character(s)}</g></svg>`;
