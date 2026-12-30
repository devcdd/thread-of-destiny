// 만나기의 장소 고르기 칸에 넣는 풍경 그림을 지금 코드로 다시 뽑는다. 바깥 장소의 그림이나 배치를 고친 뒤에 돌린다.
// 로그인이나 서버 없이 장면만 그려서 apps/web/src/features/pet/meet/views/<장소>.webp로 저장한다.
//   pnpm venues              모든 바깥 장소
//   pnpm venues beach lake   고른 장소만

import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../apps/web");
const OUT = path.join(WEB, "src/features/pet/meet/views");
const PORT = 5193;
const PAGE = `http://localhost:${PORT}/venue-views`;
/** 칸에 보이는 폭의 세 배. 가로세로 비율은 VenueSheet의 칸과 같다 */
const SIZE = { width: 372, height: 260 };
/** 장소마다 가운데에 둘 가로 자리. 그 장소에만 있는 것이 보이게 고른다 */
const CENTERS = { village: 1100, park: 760, beach: 640, market: 1100, fair: 900, blossom: 900, farm: 1500, forest: 1000, camp: 900, lake: 1620, lookout: 1000, snow: 800, spa: 1000, harbor: 900, river: 1000, falls: 1130 };
const SPAN = 700;
const BOTTOM = 850;

const { createServer } = await import(pathToFileURL(createRequire(path.join(WEB, "package.json")).resolve("vite")).href);
const server = await createServer({ root: WEB, configFile: path.join(WEB, "vite.config.ts"), server: { port: PORT, strictPort: true, host: "localhost" }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.addInitScript(() => Object.assign(window, { __vite_plugin_react_preamble_installed__: true, $RefreshReg$: () => {}, $RefreshSig$: () => type => type }));
  await page.route(PAGE, route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>venues</title>" }));
  await page.goto(PAGE);
  mkdirSync(OUT, { recursive: true });
  const wanted = process.argv.slice(2).filter(arg => arg !== "--");
  for (const [id, center] of Object.entries(CENTERS)) {
    if (wanted.length > 0 && !wanted.includes(id)) continue;
    const url = await page.evaluate(
      async ({ id, center, span, bottom, width, height }) => {
        const [{ createScene }, { venueOf }, { DEFAULT_HOME }] = await Promise.all(["meet/venueScene.tsx", "meet/venues.ts", "home.ts"].map(name => import(`/src/features/pet/${name}`)));
        const partner = { ...DEFAULT_HOME, wall: "mint", curtain: "sky" };
        const ours = { look: { wall: "cream", pattern: "none", floor: "wood", curtain: "pink" }, items: [] };
        const scene = createScene(venueOf(id, { mine: DEFAULT_HOME, partner, ours }), { mine: DEFAULT_HOME, partner, ours, sky: { kind: "clear", night: false } });
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [width * 2, height * 2];
        const ctx = canvas.getContext("2d");
        const k = canvas.width / span;
        const view = { left: center - span / 2, right: center + span / 2, top: bottom - canvas.height / k, bottom };
        scene.resize(k);
        // 그림은 한 프레임에 조금씩 구워져서, 다 구워질 때까지 되풀이해 그린다.
        for (let round = 0; round < 150; round++) {
          scene.update(1 / 60, { emit: () => {}, haptic: () => {} });
          ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k);
          scene.drawBack(ctx, view);
          for (const each of scene.drawables(view).sort((a, b) => a.ground - b.ground)) each.draw(ctx);
          await new Promise(resolve => setTimeout(resolve, 16));
        }
        const small = document.createElement("canvas");
        [small.width, small.height] = [width, height];
        const pen = small.getContext("2d");
        pen.imageSmoothingQuality = "high";
        pen.drawImage(canvas, 0, 0, width, height);
        return small.toDataURL("image/webp", 0.82);
      },
      { id, center, span: SPAN, bottom: BOTTOM, ...SIZE },
    );
    const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    writeFileSync(path.join(OUT, `${id}.webp`), bytes);
    console.log(`${id}.webp ${(bytes.length / 1024).toFixed(1)}KB`);
  }
} finally {
  await browser.close();
  await server.close();
}
