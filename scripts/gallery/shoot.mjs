import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { git, shotsOf } from "./paths.mjs";
import { startGallery } from "./server.mjs";

const PAGE_WIDTH = 1580;

/** 판마다 PNG 한 장과, 칸의 자리를 적은 JSON을 남긴다. JSON은 compare.mjs가 같은 칸끼리 견줄 때 쓴다 */
export const shoot = async (name, { only, drafts = [], painter = "gpu", who, wear, mate, mateWear, scale = 2, frames, rows }) => {
  const out = shotsOf(name);
  mkdirSync(out, { recursive: true });
  const gallery = await startGallery({ isLive: false });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: PAGE_WIDTH, height: 900 }, deviceScaleFactor: scale });
    const problems = [];
    page.on("pageerror", error => problems.push(error.stack ?? error.message));
    page.on("console", message => message.type() === "error" && problems.push(message.text()));
    const open = async sheet => {
      const query = new URLSearchParams({ sheet, painter, ...(drafts.length ? { draft: drafts.join() } : {}), ...(who ? { who } : {}), ...(wear ? { wear } : {}), ...(mate ? { mate } : {}), ...(mateWear ? { mateWear } : {}), ...(frames ? { frames } : {}), ...(rows ? { rows: rows.join() } : {}) });
      await page.goto(`${gallery.url}?${query}`);
      // 화면이 requestAnimationFrame을 멈춰 두어서 프레임마다 확인하는 기본 방식으로는 끝난 줄 모른다.
      await page.waitForFunction(() => document.body.dataset.state, undefined, { timeout: 180_000, polling: 100 }).catch(() => problems.push(`${sheet} 판을 3분 안에 다 그리지 못했어요`));
      if (problems.length || (await page.evaluate(() => document.body.dataset.state)) !== "done") throw new Error([`${sheet} 판을 그리지 못했어요`, ...problems].join("\n"));
    };
    await open("");
    const all = await page.evaluate(() => window.gallerySheets);
    const unknown = (only ?? []).filter(sheet => !all.includes(sheet));
    if (unknown.length) throw new Error(`없는 판이에요: ${unknown.join(", ")}\n있는 판: ${all.join(", ")}`);
    const sheets = only ?? all;
    // 앞서 찍은 판이 섞이면 언제 것인지 알 수 없다.
    for (const sheet of all) for (const end of ["png", "json"]) rmSync(path.join(out, `${sheet}.${end}`), { force: true });
    for (const sheet of sheets) {
      const from = Date.now();
      await open(sheet);
      const cells = await page.evaluate(() => window.galleryCells());
      const notes = await page.evaluate(() => window.galleryNotes);
      await page.screenshot({ path: path.join(out, `${sheet}.png`), fullPage: true });
      writeFileSync(path.join(out, `${sheet}.json`), JSON.stringify({ scale, cells, ...(notes && Object.keys(notes).length ? { notes } : {}) }));
      console.log(`${path.join(out, `${sheet}.png`)}  ${cells.length}칸  ${((Date.now() - from) / 1000).toFixed(1)}초`);
    }
    writeFileSync(path.join(out, "meta.json"), `${JSON.stringify({ commit: git("rev-parse", "--short", "HEAD"), isDirty: git("status", "--porcelain") !== "", shotAt: new Date().toISOString(), painter, drafts, sheets }, null, 2)}\n`);
  } finally {
    await browser.close();
    await gallery.close();
  }
  return out;
};
