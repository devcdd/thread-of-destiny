// 캐릭터 파츠를 그리는 SVG 조각 도구. parts.js, hair.js, clothes.js, eyewear.js가 같이 쓴다. 좌표는 200 x 220 그림판 기준이고 얼굴 가운데가 x = 100이다.
export const INK = "#2d2b28";
export const NOSTROKE = 'stroke="none"';
export const P = (d, fill = "none", extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const C = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
export const E = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const thin = (d, color = INK, w = 2.5, op = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`;
export const mirror = (s) => s + `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
export const light = (hex, k = 0.5) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("");
export const dark = (hex, k = 0.82) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
/** 어두운 선이 안 보일 만큼 짙은 색인지. 이런 색 위에는 밝은 선을 긋는다 */
export const isDeep = (hex, limit = 88) => parseInt(hex.slice(1, 3), 16) * 0.3 + parseInt(hex.slice(3, 5), 16) * 0.59 + parseInt(hex.slice(5, 7), 16) * 0.11 < limit;
export const heart = (x, y, scale = 1, color = "#f47c8f") =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${P("M0 6 C-8 0 -9 -5.5 -5 -7.2 C-2.4 -8.2 0 -6.4 0 -4 C0 -6.4 2.4 -8.2 5 -7.2 C9 -5.5 8 0 0 6 Z", color, 'stroke-width="2.6"')}</g>`;
export const star = (cx, cy, r) => { let d = ""; for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; d += `${i ? "L" : "M"}${(cx + rr * Math.cos(an)).toFixed(1)} ${(cy + rr * Math.sin(an)).toFixed(1)} `; } return d + "Z"; };
