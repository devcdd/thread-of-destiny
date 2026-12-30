// 만나기에서 갈 곳을 고르는 지도를 지금 코드로 다시 그린다. 장소의 상징물이나 지도의 자리(meet/venueMap.ts, meet/mapArt.tsx)를 고친 뒤에 돌린다.
// 로그인이나 서버 없이 그림만 그려서 apps/web/src/features/pet/meet/map/day.webp와 night.webp로 저장한다.
//   pnpm venues

import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../apps/web");
const OUT = path.join(WEB, "src/features/pet/meet/map");
const PORT = 5193;
const PAGE = `http://localhost:${PORT}/venue-map`;
/** 지도 좌표 하나에 찍는 화소. 휴대폰 화면 폭의 세 배에 가깝다 */
const PIXELS = 3;

const { createServer } = await import(pathToFileURL(createRequire(path.join(WEB, "package.json")).resolve("vite")).href);
const server = await createServer({ root: WEB, configFile: path.join(WEB, "vite.config.ts"), server: { port: PORT, strictPort: true, host: "localhost" }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.addInitScript(() => Object.assign(window, { __vite_plugin_react_preamble_installed__: true, $RefreshReg$: () => {}, $RefreshSig$: () => type => type }));
  await page.route(PAGE, route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>map</title>" }));
  await page.goto(PAGE);
  mkdirSync(OUT, { recursive: true });
  for (const name of ["day", "night"]) {
    const url = await page.evaluate(
      async ({ isNight, pixels }) => {
        const [{ paintMap }, { MAP }] = await Promise.all(["mapArt.tsx", "venueMap.ts"].map(file => import(`/src/features/pet/meet/${file}`)));
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [MAP.width * pixels, MAP.height * pixels];
        const ctx = canvas.getContext("2d");
        ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
        paintMap(ctx, isNight);
        return canvas.toDataURL("image/webp", 0.74);
      },
      { isNight: name === "night", pixels: PIXELS },
    );
    const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    writeFileSync(path.join(OUT, `${name}.webp`), bytes);
    console.log(`${name}.webp ${(bytes.length / 1024).toFixed(1)}KB`);
  }
} finally {
  await browser.close();
  await server.close();
}
