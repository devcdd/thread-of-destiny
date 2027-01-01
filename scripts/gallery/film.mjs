import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { shotsOf } from "./paths.mjs";
import { startGallery } from "./server.mjs";

/** 마지막 장에 머무는 시간(ms). 되풀이할 때 끝과 처음이 붙어 보이지 않게 한다 */
const LAST_MS = 700;

const run = (tool, args, hint) => {
  try {
    execFileSync(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    throw new Error(error.code === "ENOENT" ? `${tool}이 없어요. ${hint}` : `${tool}이 실패했어요\n${error.stderr}`);
  }
};

/** 한 장씩 찍은 PNG를 실제 속도로 도는 그림 하나로 잇는다 */
const BINDERS = {
  webp(frames, fps, file) {
    // 장마다 머무는 시간은 정수(ms)라서, 어긋난 것이 쌓이지 않게 장마다 따로 준다.
    const until = i => Math.round(((i + 1) * 1000) / fps);
    const each = frames.flatMap((frame, i) => ["-d", String(i === frames.length - 1 ? LAST_MS : until(i) - until(i - 1)), frame]);
    run("img2webp", ["-loop", "0", "-lossy", "-q", "80", "-m", "4", ...each, "-o", file], "brew install webp로 깔거나 --format gif를 쓰세요");
  },
  gif(frames, fps, file) {
    const hold = `tpad=stop_mode=clone:stop_duration=${LAST_MS / 1000}`;
    run("ffmpeg", ["-y", "-framerate", String(fps), "-i", path.join(path.dirname(frames[0]), "%04d.png"), "-vf", `${hold},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`, file], "brew install ffmpeg로 까세요");
  },
  mp4(frames, fps, file) {
    run("ffmpeg", ["-y", "-framerate", String(fps), "-i", path.join(path.dirname(frames[0]), "%04d.png"), "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", file], "brew install ffmpeg로 까세요");
  },
};

/** 동작마다 실제 속도로 도는 그림을 하나씩 남긴다. 시안을 주면 지금 것과 한 장에 나란히 놓인다 */
export const film = async (name, { clips, drafts = [], painter = "gpu", who, wear, mate, mateWear, scale = 2, fps = 30, format = "webp" }) => {
  const bind = BINDERS[format];
  if (!bind) throw new Error(`--format은 ${Object.keys(BINDERS).join(", ")} 가운데 하나예요`);
  const out = shotsOf(name);
  mkdirSync(out, { recursive: true });
  const gallery = await startGallery({ isLive: false });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: scale });
    const problems = [];
    page.on("pageerror", error => problems.push(error.stack ?? error.message));
    page.on("console", message => message.type() === "error" && problems.push(message.text()));
    for (const clip of clips) {
      const from = Date.now();
      const query = new URLSearchParams({ film: clip, painter, fps: String(fps), ...(drafts.length ? { draft: drafts.join() } : {}), ...(who ? { who } : {}), ...(wear ? { wear } : {}), ...(mate ? { mate } : {}), ...(mateWear ? { mateWear } : {}) });
      await page.goto(`${gallery.url}?${query}`);
      await page.waitForFunction(() => document.body.dataset.state, undefined, { timeout: 180_000, polling: 100 }).catch(() => problems.push(`${clip} 동작을 3분 안에 준비하지 못했어요`));
      if (problems.length || (await page.evaluate(() => document.body.dataset.state)) !== "done") throw new Error([`${clip} 동작을 찍지 못했어요`, ...problems].join("\n"));
      const folder = mkdtempSync(path.join(tmpdir(), "gallery-film-"));
      try {
        const frames = [];
        for (;;) {
          const png = await page.evaluate(() => window.galleryFilm.next());
          if (!png) break;
          const frame = path.join(folder, `${String(frames.length).padStart(4, "0")}.png`);
          writeFileSync(frame, Buffer.from(png.slice(png.indexOf(",") + 1), "base64"));
          frames.push(frame);
        }
        if (problems.length) throw new Error([`${clip} 동작을 찍지 못했어요`, ...problems].join("\n"));
        const file = path.join(out, `${clip.replaceAll("/", "-")}.${format}`);
        bind(frames, fps, file);
        console.log(`${file}  ${frames.length}장  ${(statSync(file).size / 1024 / 1024).toFixed(1)}MB  ${((Date.now() - from) / 1000).toFixed(1)}초`);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
    await gallery.close();
  }
  return out;
};
