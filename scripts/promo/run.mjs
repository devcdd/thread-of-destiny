// App Store 홍보 이미지(크기는 config.mjs의 OUTPUT)를 지금 코드의 실제 화면으로 다시 뽑는다.
// 로컬 개발 DB는 건드리지 않고 같은 컨테이너에 tod_promo DB를 따로 만들었다가 지운다.
//   pnpm promo [출력 폴더]   기본 출력은 dist/promo
//   pnpm promo -- --only 03  파일 이름이 03으로 시작하는 장만 뽑는다

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { EXTRA_SEED_SQL, INVITE, OUTPUT, POSTERS } from "./config.mjs";
import { deviceInitScript, VIEWPORT } from "./device.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const API_PORT = 8090;
const WEB_PORT = 5190;
const WEB = `http://localhost:${WEB_PORT}`;
const DB = "tod_promo";

const args = process.argv.slice(2).filter(arg => arg !== "--");
const onlyIndex = args.indexOf("--only");
const only = onlyIndex >= 0 ? args.splice(onlyIndex, 2)[1] : undefined;
const outDir = path.resolve(args[0] ?? path.join(ROOT, "dist/promo"));
const work = mkdtempSync(path.join(tmpdir(), "tod-promo-"));
const children = [];

const run = (cmd, cmdArgs, opts = {}) => {
  const result = spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: "utf8", ...opts });
  if (result.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(" ")}\n${result.stderr || result.stdout}`);
  return result.stdout;
};
// docker compose는 폴더 이름을 프로젝트 이름으로 써서, 워크트리에서 부르면 5440을 두고 새 컨테이너를 만들려다 실패한다.
// 그래서 5440을 이미 쓰는 컨테이너가 있으면 그것을 쓴다.
const dbContainer = () => run("docker", ["ps", "--filter", "publish=5440", "--format", "{{.Names}}"]).trim().split("\n")[0];
let container = "";
const psql = (db, sql) => run("docker", ["exec", "-i", container, "psql", "-U", "tod", "-d", db, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql });

const start = (cmd, cmdArgs, opts) => {
  const child = spawn(cmd, cmdArgs, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], detached: true, ...opts });
  let log = "";
  child.stdout.on("data", chunk => (log += chunk));
  child.stderr.on("data", chunk => (log += chunk));
  child.log = () => log;
  children.push(child);
  return child;
};

const waitFor = async (url, child) => {
  for (let i = 0; i < 120; i += 1) {
    if (child.exitCode !== null) throw new Error(`${url} 서버가 먼저 끝났습니다\n${child.log()}`);
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // 아직 뜨는 중
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error(`${url} 서버가 뜨지 않았습니다\n${child.log()}`);
};

const cleanup = () => {
  // detached로 띄워서 프로세스 그룹째 끈다. pnpm이 띄운 vite까지 같이 꺼진다.
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // 이미 끝남
    }
  }
  if (container) try {
    psql("tod", `drop database if exists ${DB} with (force)`);
  } catch (error) {
    console.error(`${DB} DB를 지우지 못했습니다: ${error.message}`);
  }
  rmSync(work, { recursive: true, force: true });
};

const api = async (session, pathname, init = {}) => {
  const res = await fetch(`${WEB}${pathname}`, {
    ...init,
    headers: { ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}), ...(init.body ? { "content-type": "application/json" } : {}) },
  });
  if (!res.ok) throw new Error(`${pathname} ${res.status} ${await res.text()}`);
  return res.status === 204 ? undefined : res.json();
};

const login = async key => {
  const s = await api(undefined, "/api/auth/dev", { method: "POST", body: JSON.stringify({ key }) });
  return { accessToken: s.accessToken, refreshToken: s.refreshToken, devKey: key };
};

const koreanToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

const prepare = async () => {
  container = dbContainer();
  if (!container) {
    run("docker", ["compose", "up", "-d", "--wait", "db"]);
    container = dbContainer();
  }
  psql("tod", `drop database if exists ${DB} with (force)`);
  psql("tod", `create database ${DB}`);

  run("go", ["build", "-o", path.join(work, "server"), "."], { cwd: path.join(ROOT, "server") });
  const server = start(path.join(work, "server"), ["-reset-seed"], {
    cwd: work,
    env: { ...process.env, DEV_LOGIN: "true", ADDR: `:${API_PORT}`, PHOTO_DIR: path.join(work, "photos"), DATABASE_URL: `postgres://tod:tod@localhost:5440/${DB}?sslmode=disable` },
  });
  await waitFor(`http://localhost:${API_PORT}/api/health`, server);
  psql(DB, EXTRA_SEED_SQL);

  const web = start("pnpm", ["--filter", "web", "exec", "vite", "--port", String(WEB_PORT), "--strictPort"], {
    env: { ...process.env, API_TARGET: `http://localhost:${API_PORT}` },
  });
  await waitFor(WEB, web);

  const sessions = { female: await login("female"), male: await login("male"), guest: null };
  const { questions } = await api(sessions.female, "/api/questions?q=&archived=false");
  const solo = await login("solo1");
  await api(solo, "/api/me", { method: "PATCH", body: JSON.stringify({ nickname: INVITE.nickname }) });
  const invite = await api(solo, "/api/invites", { method: "POST", body: JSON.stringify({ startedOn: INVITE.startedOn }) });

  const today = koreanToday();
  const ctx = {
    inviteCode: invite.code,
    addDays: delta => {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + delta);
      return date.toISOString().slice(0, 10);
    },
    questionId: title => {
      const found = questions.find(q => q.title === title);
      if (!found) throw new Error(`질문 "${title}"이 시드에 없습니다`);
      return found.id;
    },
  };
  return { sessions, ctx };
};

const captureScreen = async (browser, session, url, act, file) => {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul", colorScheme: "light" });
  await context.addInitScript(s => {
    if (s) localStorage.setItem("tod.session", JSON.stringify(s));
    localStorage.setItem("tod.theme", "light");
  }, session);
  await context.addInitScript(deviceInitScript);
  const page = await context.newPage();
  await page.goto(`${WEB}${url}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (act) await act(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: file });
  await context.close();
};

const renderPoster = async (page, poster, shotFile, file) => {
  const query = new URLSearchParams({ title: poster.title, sub: poster.sub, shot: pathToFileURL(shotFile).href, w: String(OUTPUT.width / 3), h: String(OUTPUT.height / 3) });
  await page.goto(`${pathToFileURL(path.join(HERE, "poster.html")).href}?${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file });
};

const launchBrowser = async () => {
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch {
    // 크롬이 없으면 `pnpm exec playwright install chromium`으로 받은 브라우저를 쓴다.
    return chromium.launch();
  }
};

process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});

try {
  const { sessions, ctx } = await prepare();
  mkdirSync(outDir, { recursive: true });
  const browser = await launchBrowser();
  const posterPage = await browser.newPage({ viewport: { width: OUTPUT.width / 3, height: OUTPUT.height / 3 }, deviceScaleFactor: 3 });
  for (const poster of POSTERS) {
    if (only && !poster.file.startsWith(only)) continue;
    const { viewer, path: target, act } = poster.shot;
    const shotFile = path.join(work, `${poster.file}-screen.png`);
    await captureScreen(browser, sessions[viewer], typeof target === "function" ? target(ctx) : target, act, shotFile);
    await renderPoster(posterPage, poster, shotFile, path.join(outDir, `${poster.file}.png`));
    console.log(`${poster.file}.png`);
  }
  await browser.close();
  console.log(`홍보 이미지를 ${outDir}에 저장했습니다`);
} finally {
  cleanup();
}
