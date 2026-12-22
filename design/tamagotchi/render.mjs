// 시안 전체를 preview.svg 한 장으로 뽑는다. 실행: node design/tamagotchi/render.mjs
// PNG가 필요하면 rsvg-convert design/tamagotchi/preview.svg -o design/tamagotchi/preview.png
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BOYS, EYES, EYEWEAR, FITS, GIRLS, HAIRS, HOLDS, NEW_CLOTHES, NEW_OUTFITS, SWAPS } from "./cast.mjs";
import { svgOf } from "../../apps/web/src/features/pet/parts.js";

const COLS = 5, CELL_W = 230, CELL_H = 300, TITLE_H = 56;
const SECTIONS = [
  ["남자 캐릭터", BOYS],
  ["여자 캐릭터", GIRLS],
  ["같은 캐릭터에 아이템만 갈아입히기", SWAPS],
  ["손에 쥐는 아이템", HOLDS],
  ["여자 캐릭터 눈 비교", EYES],
  ["머리 모양", HAIRS],
  ["상점에 새로 넣거나 다시 그린 옷", NEW_CLOTHES],
  ["새 옷끼리 맞춰 입기", NEW_OUTFITS],
  ["핏이 다른 상의와 하의", FITS],
  ["안경과 선글라스", EYEWEAR],
];

let y = 0, count = 0, body = "";
for (const [title, list] of SECTIONS) {
  body += `<text x="16" y="${y + 36}" font-size="24" font-weight="700">${title}</text>`;
  y += TITLE_H;
  list.forEach((spec, index) => {
    count += 1;
    const x = (index % COLS) * CELL_W, top = y + Math.floor(index / COLS) * CELL_H;
    body += `<g transform="translate(${x} ${top})"><rect width="${CELL_W}" height="${CELL_H}" fill="#fbf7f2" stroke="#e3dbd0"/>`
      + `<g transform="translate(15 8)">${svgOf({ ...spec, seed: count + 1 }, 200, `w${count}`)}</g>`
      + `<text x="${CELL_W / 2}" y="268" font-size="15" font-weight="700" text-anchor="middle">${spec.name}</text>`
      + `<text x="${CELL_W / 2}" y="288" font-size="12" fill="#5a524a" text-anchor="middle">${spec.items}</text></g>`;
  });
  y += Math.ceil(list.length / COLS) * CELL_H + 24;
}

const out = fileURLToPath(new URL("./preview.svg", import.meta.url));
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * CELL_W}" height="${y}" font-family="sans-serif" fill="#2d2b28"><rect width="100%" height="100%" fill="#f4eee6"/>${body}</svg>\n`);
console.log(`${count}명을 ${out}에 그렸어요.`);
