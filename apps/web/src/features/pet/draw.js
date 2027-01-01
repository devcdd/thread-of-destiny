// 캐릭터 파츠를 그리는 SVG 조각 도구. 좌표는 200 x 220 그림판 기준이고 얼굴 가운데가 x = 100이다. 치수는 body.js에 있다.

/** 가구와 콕 찌르기 그림처럼 캐릭터 밖의 손그림이 쓰는 검은 잉크 */
export const INK = "#2d2b28";
/** 캐릭터의 갈색 잉크 선. 바래면(fade) #6b5750으로 보인다. 바깥선은 LINE, 주름과 이음매와 머릿결은 FINE 굵기로 긋는다 */
export const PEN = "#5b4038";
export const LINE = 0.6;
export const FINE = 0.4;

export const NOSTROKE = 'stroke="none"';
export const n1 = (v) => Math.round(v * 10) / 10;
export const n2 = (v) => Math.round(v * 100) / 100;
export const P = (d, fill = "none", extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const C = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
export const E = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const thin = (d, color = INK, w = 2.5, op = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`;
/** 선 없이 칠한 면. 그려 넣는 그늘과 무늬에 쓴다 */
export const flat = (d, fill, op = 1, extra = "") => `<path d="${d}" fill="${fill}" stroke="none"${op < 1 ? ` opacity="${op}"` : ""} ${extra}/>`;
/** 면 위에 긋는 가는 잉크 선. 주름, 이음매, 박음질이다 */
export const fine = (d, op = 1, w = FINE, color = PEN) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
export const mirror = (s) => s + `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
export const flip = (s) => `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
/** 부위 이름을 단 묶음. rig.ts가 이 이름으로 관절을 나눠 움직여서 이름을 바꾸면 rig.ts도 같이 바꾼다 */
export const part = (name, svg) => (svg ? `<g data-part="${name}">${svg}</g>` : "");

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (rgb) => "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, k) => { const to = channels(b); return hexOf(channels(a).map((v, i) => v + (to[i] - v) * k)); };
export const light = (hex, k = 0.5) => mix(hex, "#ffffff", k);
export const dark = (hex, k = 0.82) => hexOf(channels(hex).map((v) => v * k));
/** 어두운 선이 안 보일 만큼 짙은 색인지. 이런 색 위에는 밝은 선을 긋는다 */
export const isDeep = (hex, limit = 88) => { const [r, g, b] = channels(hex); return r * 0.3 + g * 0.59 + b * 0.11 < limit; };

/**
 * 캐릭터의 색을 바래게 하는 정도. gray는 채도를 낮추는 비율, pale은 따뜻한 흰색(toward) 쪽으로 밝히는 비율이다.
 * 고른 옷 색과 머리 색은 저장된 값 그대로 두고 parts.js의 character가 그릴 때만 입혀서, canvas와 GPU와 멈춘 그림이 같은 색으로 나온다
 */
export const FADE = { gray: 0.2, pale: 0.13, toward: "#f2e9df" };
const fadedColors = new Map();
const fadedOf = (hex) => {
  const key = hex.toLowerCase();
  let color = fadedColors.get(key);
  if (!color) {
    const [r, g, b] = channels(key);
    const luma = r * 0.3 + g * 0.59 + b * 0.11;
    color = mix(hexOf([r, g, b].map((v) => v + (luma - v) * FADE.gray)), FADE.toward, FADE.pale);
    fadedColors.set(key, color);
  }
  return color;
};
/** SVG 조각에 적힌 색을 모두 바래게 한다. 선, 살, 머리, 옷, 든 물건에 똑같이 걸린다 */
export const fade = (svg) => svg.replace(/#[0-9a-fA-F]{6}\b/g, fadedOf);
/** 바랜 뒤에 hex로 보일 색. 흰자나 볼터치처럼 화면에 보일 색으로 정해 둔 값은 이것으로 감싸 적는다 */
export const seenAs = (hex) => {
  const toward = channels(FADE.toward);
  const gray = channels(hex).map((v, i) => (v - toward[i] * FADE.pale) / (1 - FADE.pale));
  const luma = gray[0] * 0.3 + gray[1] * 0.59 + gray[2] * 0.11;
  return hexOf(gray.map((v) => (v - luma * FADE.gray) / (1 - FADE.gray)));
};

/** 그려 넣는 한 톤 그늘의 색. 천은 보랏빛, 살갗은 붉은빛으로 지고, 머리 뒤쪽은 선 색이 섞여 짙다 */
export const shadeOf = (c, k = 0.2) => mix(c, "#5d587c", k);
export const skinShadeOf = (skin) => mix(skin, seenAs("#e2a08e"), 0.3);
export const hairDarkOf = (c) => mix(c, PEN, 0.2);
export const hairLightOf = (c) => mix(c, seenAs("#ffecd8"), 0.2);

let idCount = 0;
// 한 문서에 여러 캐릭터를 그려도 겹치지 않는 clipPath id. options.test.ts가 그림을 견줄 때 이 모양의 id를 지운다.
export const uid = () => `hs${idCount++}`;
/** inner를 shape 모양 안에서만 보이게 자른다. shape는 path의 d이거나 SVG 조각이다 */
export const clipped = (shape, inner) => {
  if (!inner) return "";
  const id = uid();
  return `<clipPath id="${id}">${shape.startsWith("<") ? shape : `<path d="${shape}"/>`}</clipPath><g clip-path="url(#${id})">${inner}</g>`;
};

/** 점들을 부드럽게 지나는 곡선. 첫 점은 이미 찍었다고 보고 그 뒤의 C 명령만 돌려준다 */
export const through = (points) => {
  let d = "";
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    d += `C${n2(p1[0] + (p2[0] - p0[0]) / 6)} ${n2(p1[1] + (p2[1] - p0[1]) / 6)} ${n2(p2[0] - (p3[0] - p1[0]) / 6)} ${n2(p2[1] - (p3[1] - p1[1]) / 6)} ${n2(p2[0])} ${n2(p2[1])} `;
  }
  return d;
};
export const at = ([x, y]) => `${n2(x)} ${n2(y)}`;

export const heart = (x, y, scale = 1, color = "#f47c8f", line = 2.6) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${P("M0 6 C-8 0 -9 -5.5 -5 -7.2 C-2.4 -8.2 0 -6.4 0 -4 C0 -6.4 2.4 -8.2 5 -7.2 C9 -5.5 8 0 0 6 Z", color, `stroke-width="${line}"`)}</g>`;
export const star = (cx, cy, r) => { let d = ""; for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; d += `${i ? "L" : "M"}${(cx + rr * Math.cos(an)).toFixed(1)} ${(cy + rr * Math.sin(an)).toFixed(1)} `; } return d + "Z"; };
