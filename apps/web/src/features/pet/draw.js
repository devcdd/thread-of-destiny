// 캐릭터 파츠를 그리는 SVG 조각 도구. parts.js와 hair.js가 같이 쓴다. 좌표는 200 x 220 그림판 기준이고 얼굴 가운데가 x = 100이다.
export const INK = "#2d2b28";
export const NOSTROKE = 'stroke="none"';
export const P = (d, fill = "none", extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const C = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
export const E = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const thin = (d, color = INK, w = 2.5, op = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`;
export const mirror = (s) => s + `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
export const light = (hex, k = 0.5) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("");
export const dark = (hex, k = 0.82) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
