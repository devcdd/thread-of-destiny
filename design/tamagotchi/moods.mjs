// 연인 키우기 기분 표정(MOODS)을 한 장의 PNG로 뽑는다. 표정을 고친 뒤 뜻이 읽히는지 눈으로 볼 때 쓴다.
//   node design/tamagotchi/moods.mjs [출력 파일]        기본 출력은 dist/moods.png
//   node design/tamagotchi/moods.mjs --only gloomy,busy  고른 기분만 크게 뽑는다
// mood.ts를 그대로 읽어서 타입을 벗겨 주는 Node가 필요하다(24에서 확인).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { BOYS, GIRLS } from "./cast.mjs";
import { MOODS } from "../../apps/web/src/components/character/mood.ts";
import { character, INK, svgOf } from "../../apps/web/src/components/character/parts.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const onlyAt = args.indexOf("--only");
const only = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(",") : undefined;
const out = path.resolve(args[0] ?? path.join(ROOT, "dist/moods.png"));

// 앞머리, 뒷머리, 모자에 효과가 가리지 않는지 같이 보려고 머리 모양이 다른 셋을 고른다.
const CAST = [BOYS[0], GIRLS[0], BOYS[1]];
// PetPage의 MOOD_CROP, 팝업 칸 크기와 같다.
const MOOD_CROP = "20 6 160 150";
const BIG = only ? 230 : 150, TILE = only ? 128 : 64;

const tileOf = (spec) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MOOD_CROP}" width="${TILE}" height="${Math.round((TILE * 150) / 160)}"><g stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${character(spec)}</g></svg>`;
let count = 0;
const cellOf = (info) =>
  `<div class="cell"><b>${info.label}</b>`
  + `<div class="row">${CAST.map((spec) => svgOf({ ...spec, ...info.face, name: "" }, BIG, `m${count++}`)).join("")}</div>`
  + `<div class="row tiles">${CAST.map((spec) => `<span class="tile">${tileOf({ ...spec, ...info.face })}</span>`).join("")}</div></div>`;

const width = only ? 2200 : 1500;
const html = `<meta charset="utf-8"><style>
body{margin:0;padding:16px;width:${width}px;background:#f4eee6;font-family:sans-serif;color:${INK};display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.cell{background:#fbf7f2;border:1px solid #e3dbd0;border-radius:12px;padding:8px}
.row{display:flex;gap:4px;align-items:flex-end}
.tiles{gap:10px;margin-top:6px}
.tile{display:inline-flex;padding:4px;background:#fff;border:2px solid #e3dbd0;border-radius:16px}
b{font-size:20px}
</style>${MOODS.filter((info) => !only || only.includes(info.mood)).map(cellOf).join("")}`;

// 크롬이 없으면 `pnpm exec playwright install chromium`으로 받은 브라우저를 쓴다.
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: width + 40, height: 800 } });
await page.setContent(html);
mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(`기분 ${only?.length ?? MOODS.length}개를 ${out}에 그렸어요.`);
