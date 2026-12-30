import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { shotsOf } from "./paths.mjs";

const ORIGIN = "http://gallery.invalid";

const sheetsIn = folder => {
  if (!existsSync(folder)) throw new Error(`${folder} 폴더가 없어요`);
  return readdirSync(folder).filter(file => file.endsWith(".png") && existsSync(path.join(folder, file.replace(/png$/, "json")))).map(file => file.slice(0, -4));
};

const compareInPage = async ({ sides, showsAll }) => {
  const [before, after] = await Promise.all(
    sides.map(async ({ url, cells }) => {
      const image = await createImageBitmap(await (await fetch(url)).blob());
      const pixels = cell => {
        const canvas = Object.assign(document.createElement("canvas"), { width: cell.width, height: cell.height });
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, -cell.left, -cell.top);
        return { canvas, ctx, data: ctx.getImageData(0, 0, cell.width, cell.height) };
      };
      return { cells: new Map(cells.map(cell => [cell.id, cell])), pixels };
    }),
  );
  /** 바뀐 화소를 자홍색으로 칠한 그림과 그 비율 */
  const markOf = (a, b) => {
    const { width, height } = b.canvas;
    if (a.canvas.width !== width || a.canvas.height !== height) return { ratio: 1 };
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const ctx = canvas.getContext("2d");
    const mark = ctx.createImageData(width, height);
    let changed = 0;
    for (let i = 0; i < mark.data.length; i += 4) {
      const gap = Math.max(...[0, 1, 2].map(k => Math.abs(a.data.data[i + k] - b.data.data[i + k])));
      const gray = 170 + (b.data.data[i] + b.data.data[i + 1] + b.data.data[i + 2]) / 9;
      if (gap > 10) changed += 1;
      mark.data.set(gap > 10 ? [226, 0, 122, 255] : [gray, gray, gray, 255], i);
    }
    ctx.putImageData(mark, 0, 0);
    return { ratio: changed / (width * height), canvas };
  };

  document.body.style.cssText = "margin:0;padding:12px;background:#f4ece2;color:#3a2a22;font:600 15px/1.4 -apple-system,'Apple SD Gothic Neo',sans-serif;display:flex;flex-wrap:wrap;gap:18px;align-items:flex-start";
  const result = { changed: [], added: [], removed: [], same: 0 };
  for (const id of new Set([...before.cells.keys(), ...after.cells.keys()])) {
    const [was, is] = [before.cells.get(id), after.cells.get(id)];
    const [a, b] = [was && before.pixels(was), is && after.pixels(is)];
    const mark = a && b ? markOf(a, b) : undefined;
    const isChanged = !mark || mark.ratio > 0.0002;
    if (!isChanged) result.same += 1;
    else result[!was ? "added" : !is ? "removed" : "changed"].push(id);
    if (!isChanged && !showsAll) continue;
    const box = document.createElement("section");
    const title = document.createElement("div");
    title.textContent = `${(is ?? was).caption}  ${!was ? "새로 생김" : !is ? "없어짐" : isChanged ? `${(mark.ratio * 100).toFixed(2)}% 바뀜` : "그대로"}`;
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:6px";
    for (const [name, canvas] of [["전", a?.canvas], ["후", b?.canvas], ["바뀐 곳", isChanged ? mark?.canvas : undefined]]) {
      if (!canvas) continue;
      canvas.style.cssText = "display:block;border-radius:8px;max-width:510px";
      const figure = document.createElement("figure");
      figure.style.margin = "0";
      figure.append(canvas, Object.assign(document.createElement("figcaption"), { textContent: name }));
      row.append(figure);
    }
    box.append(title, row);
    document.body.append(box);
  }
  return result;
};

/** 두 폴더에서 같은 판의 같은 칸끼리 견줘, 바뀐 칸만 전과 후를 나란히 붙인 PNG를 판마다 남긴다 */
export const compare = async (beforeName, afterName, { outName = `${path.basename(beforeName)}-${path.basename(afterName)}`, showsAll = false }) => {
  const folders = [beforeName, afterName].map(shotsOf);
  const out = shotsOf(outName);
  const [olds, news] = folders.map(sheetsIn);
  const sheets = news.filter(sheet => olds.includes(sheet));
  if (sheets.length === 0) throw new Error("두 폴더에 같이 있는 판이 없어요");
  const alone = [...olds, ...news].filter(sheet => !sheets.includes(sheet));
  if (alone.length) console.log(`한쪽에만 있어서 견주지 않은 판: ${alone.join(", ")}`);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 200 } });
    await page.route(`${ORIGIN}/**`, route => {
      const [side, file] = new URL(route.request().url()).pathname.slice(1).split("/");
      return file ? route.fulfill({ path: path.join(folders[Number(side)], file) }) : route.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8>" });
    });
    for (const sheet of sheets) {
      const infos = folders.map(folder => JSON.parse(readFileSync(path.join(folder, `${sheet}.json`), "utf8")));
      if (infos[0].scale !== infos[1].scale) throw new Error(`${sheet} 판을 서로 다른 --scale로 찍어서 견줄 수 없어요`);
      await page.goto(`${ORIGIN}/`);
      const { changed, added, removed, same } = await page.evaluate(compareInPage, { sides: infos.map(({ cells }, side) => ({ url: `${ORIGIN}/${side}/${sheet}.png`, cells })), showsAll });
      const file = path.join(out, `${sheet}.png`);
      rmSync(file, { force: true });
      const count = changed.length + added.length + removed.length;
      if (count === 0 && !showsAll) {
        console.log(`${sheet}  ${same}칸 그대로`);
        continue;
      }
      await page.screenshot({ path: file, fullPage: true });
      console.log(`${file}  바뀜 ${changed.length}, 새로 생김 ${added.length}, 없어짐 ${removed.length}, 그대로 ${same}`);
    }
  } finally {
    await browser.close();
  }
};
