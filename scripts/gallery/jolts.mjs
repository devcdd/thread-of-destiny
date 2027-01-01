import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { startGallery } from "./server.mjs";

/** 동작을 프레임마다 재서 빠르기가 한 프레임에 확 바뀐 데를 큰 순서로 적는다. out을 주면 잰 값을 모두 JSON으로 남긴다 */
export const jolts = async (names, { who, wear, mate, mateWear, drafts = [], out, above = 1.5, limit = 60, keepsTracks = false, isQuiet = false }) => {
  const gallery = await startGallery({ isLive: false });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const problems = [];
    page.on("pageerror", error => problems.push(error.stack ?? error.message));
    const query = new URLSearchParams({ jolts: "1", painter: "gpu", ...(drafts.length ? { draft: drafts[0] } : {}), ...(who ? { who } : {}), ...(wear ? { wear } : {}), ...(mate ? { mate } : {}), ...(mateWear ? { mateWear } : {}) });
    await page.goto(`${gallery.url}?${query}`);
    await page.waitForFunction(() => document.body.dataset.state, undefined, { timeout: 60_000, polling: 100 });
    if (problems.length) throw new Error(problems.join("\n"));
    const found = await page.evaluate(([picked, keeps]) => window.galleryJolts(picked, keeps), [names, keepsTracks]);
    if (out) writeFileSync(out, JSON.stringify(found));
    for (const { name, skipped } of found) if (skipped) console.log(`${name}은 재지 못했어요: ${skipped}`);
    if (isQuiet) return found;
    console.log("  바뀐 빠르기, 혼자 더 간 거리");
    const rows = found.flatMap(each => each.jolts).filter(({ size }) => size >= above).sort((a, b) => b.size - a.size);
    for (const { clip, who: side, joint, time, act, size, pop } of rows.slice(0, limit)) console.log(`${size.toFixed(1).padStart(6)} ${Math.max(0, pop).toFixed(1).padStart(6)}  ${joint.padEnd(7)} ${time.toFixed(2)}초  ${clip} ${side} (${act})`);
    console.log(`${found.length}줄에서 ${above} 넘게 튄 데가 ${rows.length}곳`);
    return found;
  } finally {
    await browser.close();
    await gallery.close();
  }
};
