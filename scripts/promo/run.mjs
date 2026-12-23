// App Store 홍보 이미지를 지금 코드의 실제 앱 화면으로 다시 뽑는다.
// 로컬 개발 DB는 건드리지 않고 같은 컨테이너에 tod_promo DB를 따로 만들었다가 지운다.
// iOS 앱을 로컬 웹을 여는 Debug로 빌드해 시뮬레이터에서 띄우고 찍는다.
//   pnpm promo [출력 폴더]              기본 출력은 dist/promo/<기기>/
//   pnpm promo -- --only 03             파일 이름이 03으로 시작하는 장만 뽑는다
//   pnpm promo -- --device ipad         한 기기만 뽑는다(iphone, insta, ipad, duo-outer, duo-inner)
//   pnpm promo -- --guide               인스타그램 기능별 가이드 포스터를 dist/promo/guide/<시리즈>/에 뽑는다. --only map처럼 시리즈를 고를 수 있다

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { DEVICES, EXTRA_SEED_SQL, GUIDE, GUIDE_SEED_SQL, HEADER, INVITE, POSTERS, WIDGET_BOARDS, WIDGET_SEED_SQL, WIDGET_UNSEED_SQL } from "./config.mjs";
import { prepareSimulator, relaunchApp, screenshot, sleep } from "./simulator.mjs";
import { startWebServer } from "./webserver.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const IOS = path.join(ROOT, "apps/ios");
const API_PORT = 8090;
const WEB_PORT = 5191;
const WEB = `http://localhost:${WEB_PORT}`;
const DB = "tod_promo";
const BUNDLE_ID = "kr.co.cdd.threadofdestiny";
const CHROME_DIR = "/Library/Developer/DeviceKit/Chrome";
// 틀 PDF를 그릴 배율. 포스터에서 틀이 1pt당 최대 4px 남짓으로 커져서 그보다 넉넉히 잡는다.
const CHROME_SCALE = 8;

const args = process.argv.slice(2).filter(arg => arg !== "--");
const takeFlag = name => {
  const index = args.indexOf(name);
  return index >= 0 ? args.splice(index, 2)[1] : undefined;
};
const only = takeFlag("--only");
const deviceFilter = takeFlag("--device");
const guide = args.includes("--guide") && Boolean(args.splice(args.indexOf("--guide"), 1));
const outDir = path.resolve(args[0] ?? path.join(ROOT, "dist/promo"));
const work = mkdtempSync(path.join(tmpdir(), "tod-promo-"));
const children = [];
let webServer;

const run = (cmd, cmdArgs, opts = {}) => {
  const result = spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  if (result.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(" ")}\n${(result.stderr || result.stdout).slice(-4000)}`);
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
    await sleep(500);
  }
  throw new Error(`${url} 서버가 뜨지 않았습니다\n${child.log()}`);
};

const cleanup = () => {
  webServer?.close();
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // 이미 끝남
    }
  }
  if (container) {
    try {
      psql("tod", `drop database if exists ${DB} with (force)`);
    } catch (error) {
      console.error(`${DB} DB를 지우지 못했습니다: ${error.message}`);
    }
  }
  rmSync(work, { recursive: true, force: true });
};

const api = async (session, pathname, init = {}) => {
  const res = await fetch(`http://localhost:${API_PORT}${pathname}`, {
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

// 홍보용 서버는 임시 폴더에서 떠서 저장소 루트 .env를 못 읽는다. 주소 검색에 쓰는 카카오 REST 키만 넘긴다.
const kakaoEnv = () => {
  const file = path.join(ROOT, ".env");
  if (!existsSync(file)) return {};
  const line = readFileSync(file, "utf8").split("\n").find(l => l.startsWith("KAKAO_REST_API_KEY="));
  return line ? { KAKAO_REST_API_KEY: line.slice(line.indexOf("=") + 1).trim() } : {};
};

const koreanToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

const prepareData = async () => {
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
    env: { ...process.env, ...kakaoEnv(), DEV_LOGIN: "true", ADDR: `:${API_PORT}`, PHOTO_DIR: path.join(work, "photos"), DATABASE_URL: `postgres://tod:tod@localhost:5440/${DB}?sslmode=disable` },
  });
  await waitFor(`http://localhost:${API_PORT}/api/health`, server);
  psql(DB, EXTRA_SEED_SQL);
  if (guide) psql(DB, GUIDE_SEED_SQL);

  const sessions = { female: await login("female"), male: await login("male"), guest: null };
  // 오늘 출석 보상을 받아 두지 않으면 앱을 열 때 저절로 받으면서 뜬 토스트가 화면에 찍힌다.
  for (const session of [sessions.female, sessions.male]) await api(session, "/api/attendance", { method: "POST" });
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

const buildWeb = () => {
  const dist = path.join(work, "web");
  run("pnpm", ["--filter", "web", "exec", "vite", "build", "--outDir", dist, "--emptyOutDir"]);
  return dist;
};

const buildApp = () => {
  const derived = path.join(work, "ios");
  run("xcodebuild", [
    "-project", "ThreadOfDestiny.xcodeproj", "-scheme", "ThreadOfDestiny", "-configuration", "Debug",
    "-sdk", "iphonesimulator", "-derivedDataPath", derived, "CODE_SIGNING_ALLOWED=NO", `TOD_BASE_URL=${WEB}`, "build",
  ], { cwd: IOS });
  return path.join(derived, "Build/Products/Debug-iphonesimulator/ThreadOfDestiny.app");
};

// 꺼진 화면(접힌 Duo의 안쪽처럼)은 온통 검게 찍힌다.
const isBlank = async (browser, file) => {
  const page = await browser.newPage();
  await page.setContent(`<img src="data:image/png;base64,${readFileSync(file).toString("base64")}">`);
  const brightest = await page.evaluate(async () => {
    const img = document.querySelector("img");
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    context.drawImage(img, 0, 0, 64, 64);
    return Math.max(...context.getImageData(0, 0, 64, 64).data.filter((_, i) => i % 4 !== 3));
  });
  await page.close();
  return brightest < 16;
};

const CHROME_PIECES = ["topLeft", "top", "topRight", "right", "bottomRight", "bottom", "bottomLeft", "left"];

/** DeviceHub 틀 PDF를 PNG로 그리고, 포스터가 조각을 붙일 수 있게 파일과 크기(pt)를 넘긴다 */
const prepareChromes = devices => {
  const tool = path.join(work, "pdf2png");
  run("swiftc", ["-O", path.join(HERE, "pdf2png.swift"), "-o", tool]);
  const chromes = new Map();
  for (const device of devices) {
    const { chrome, composite } = device.frame;
    const key = `${chrome}${composite?.unfold ? "-unfolded" : ""}`;
    if (chromes.has(key)) continue;
    const resources = path.join(CHROME_DIR, `${chrome}.devicechrome/Contents/Resources`);
    const { images } = JSON.parse(readFileSync(path.join(resources, "chrome.json"), "utf8"));
    const dir = path.join(work, "chrome", key);
    mkdirSync(dir, { recursive: true });
    const names = composite ? [images.composite] : CHROME_PIECES.map(piece => images[piece]);
    const pdfs = names.map(name => path.join(resources, `${name}.pdf`));
    const out = run(tool, [String(CHROME_SCALE), dir, ...(composite?.unfold ? ["--unfold", pdfs[0]] : pdfs)]);
    const sizes = new Map(out.trim().split("\n").map(line => {
      const [name, width, height] = line.split("\t");
      return [name, { url: pathToFileURL(path.join(dir, `${name}.png`)).href, width: Number(width), height: Number(height), scale: CHROME_SCALE }];
    }));
    chromes.set(key, composite
      ? { image: [...sizes.values()][0] }
      : { pieces: Object.fromEntries(CHROME_PIECES.map(piece => [piece, sizes.get(images[piece])])) });
  }
  return device => chromes.get(`${device.frame.chrome}${device.frame.composite?.unfold ? "-unfolded" : ""}`);
};

/**
 * 브라우저를 앱인 것처럼 꾸며서 웹이 앱에 넘기는 위젯 토큰과 캐릭터 그림을 받아 낸다(apps/web/src/features/widget/widget.ts, widgetAssets.tsx).
 * 앱에 실제로 넘어가는 것과 같은 그림을 쓰려고 웹의 코드를 그대로 돌린다.
 */
const FAKE_APP = () => {
  window.__promoWidget = {};
  const answers = {
    appInfo: () => ({ platform: "ios", version: "0", build: "0", systemVersion: "0", capabilities: ["widgetState", "widgetSession", "widgetAssets"], pushPermission: "denied" }),
    widgetState: () => ({ hasToken: false, assetsKey: "" }),
    widgetSession: message => void (window.__promoWidget.token = message.token),
    widgetAssets: message => void (window.__promoWidget.images = message.images),
  };
  window.webkit = { messageHandlers: { tod: { postMessage: async message => answers[message.type]?.(message) } } };
};

/** 위젯 화면 코드를 시뮬레이터용 실행 파일로 묶는다. 위젯 타깃의 진입점(ThreadWidgetsBundle)은 뺀다 */
const buildWidgetTool = () => {
  const tool = path.join(work, "widgets");
  const swiftIn = dir => readdirSync(dir).filter(name => name.endsWith(".swift") && name !== "ThreadWidgetsBundle.swift").map(name => path.join(dir, name));
  const sdk = run("xcrun", ["--sdk", "iphonesimulator", "--show-sdk-path"]).trim();
  run("xcrun", [
    "--sdk", "iphonesimulator", "swiftc", "-target", `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-ios17.0-simulator`, "-sdk", sdk, "-swift-version", "5",
    "-o", tool, ...swiftIn(path.join(HERE, "widgets")), ...swiftIn(path.join(IOS, "ThreadWidgets")), ...swiftIn(path.join(IOS, "Shared")),
  ]);
  return tool;
};

/** 위젯 포스터에 놓을 위젯 그림을 그리고 이름별 파일과 크기(pt)를 돌려준다. viewer의 홈 화면에 보일 모습이다 */
const renderWidgets = async (browser, udid, session, setScene) => {
  const dir = path.join(work, "widgets-out");
  const assets = path.join(work, "widget-assets");
  mkdirSync(dir, { recursive: true });
  mkdirSync(assets, { recursive: true });
  psql(DB, WIDGET_SEED_SQL);
  try {
    // 세션은 webserver.mjs가 끼운 스크립트가 장면을 보고 넣는다.
    setScene({ session, path: "/" });
    const page = await browser.newPage();
    await page.addInitScript(FAKE_APP);
    await page.goto(WEB);
    await page.waitForFunction(() => window.__promoWidget?.token && window.__promoWidget?.images, undefined, { timeout: 60000 });
    const { token, images } = await page.evaluate(() => window.__promoWidget);
    await page.close();
    for (const [name, dataUrl] of Object.entries(images)) writeFileSync(path.join(assets, `${name}.png`), Buffer.from(dataUrl.split(",")[1], "base64"));
    const summary = await fetch(`http://localhost:${API_PORT}/api/widget`, { headers: { authorization: `Bearer ${token}` } });
    if (!summary.ok) throw new Error(`/api/widget ${summary.status} ${await summary.text()}`);
    writeFileSync(path.join(work, "widget-summary.json"), await summary.text());
  } finally {
    psql(DB, WIDGET_UNSEED_SQL);
  }
  const out = run("xcrun", ["simctl", "spawn", udid, buildWidgetTool(), path.join(IOS, "ThreadWidgets/KyoboHand.otf"), assets, path.join(work, "widget-summary.json"), dir]);
  return new Map(out.trim().split("\n").map(line => {
    const [name, width, height] = line.split("\t");
    return [name, { url: pathToFileURL(path.join(dir, `${name}.png`)).href, width: Number(width), height: Number(height) }];
  }));
};

const tilesFor = (layout, widgets) =>
  WIDGET_BOARDS[layout.widgets.board].map(([name, x, y]) => {
    const image = widgets.get(name);
    if (!image) throw new Error(`위젯 그림 ${name}이 없습니다`);
    return { name, x, y, ...image };
  });

const layoutFor = (device, poster) => (poster.widgets?.board ? { ...device.layout, widgets: { ...device.layout.widgets, ...poster.widgets } } : device.layout);

const renderPoster = async (browser, device, chrome, poster, shotFile, file, tiles) => {
  const { width, height } = device.output;
  const page = await browser.newPage({ viewport: { width: width / device.scale, height: height / device.scale }, deviceScaleFactor: device.scale });
  const query = new URLSearchParams({
    title: poster.title, sub: poster.sub, ...(poster.kicker ? { kicker: poster.kicker } : {}), ...(poster.cover ? { cover: "1" } : {}),
    ...(poster.shot?.focus ? { focus: poster.shot.focus } : {}), ...(poster.shot?.shake ? { shake: "1" } : {}), ...(tiles ? { tiles: JSON.stringify(tiles) } : { shot: pathToFileURL(shotFile).href }),
    w: String(width / device.scale), h: String(height / device.scale),
    layout: JSON.stringify(layoutFor(device, poster)), pointScale: String(device.pointScale),
    frame: JSON.stringify({ ...device.frame, ...chrome }),
  });
  await page.goto(`${pathToFileURL(path.join(HERE, "poster.html")).href}?${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready]");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file });
  await page.close();
};

const renderHeader = async (browser, chromeFor, shots, file) => {
  const missing = HEADER.devices.filter(spec => !shots.has(`${spec.device}/${spec.shot}`));
  if (missing.length) {
    console.log(`대표 이미지는 ${missing.map(spec => `${spec.device}/${spec.shot}`).join(", ")} 화면이 이번에 찍히지 않아서 건너뛰었습니다`);
    return;
  }
  const { width, height } = HEADER.output;
  const page = await browser.newPage({ viewport: { width: width / HEADER.scale, height: height / HEADER.scale }, deviceScaleFactor: HEADER.scale });
  const devices = HEADER.devices.map(spec => {
    const device = DEVICES.find(d => d.id === spec.device);
    return {
      shot: pathToFileURL(shots.get(`${spec.device}/${spec.shot}`)).href, pointScale: device.pointScale,
      frame: { ...device.frame, ...chromeFor(device) }, screenWidth: spec.screenWidth, left: spec.left, top: spec.top,
    };
  });
  const query = new URLSearchParams({
    name: HEADER.name, title: HEADER.title, sub: HEADER.sub, devices: JSON.stringify(devices),
    w: String(width / HEADER.scale), h: String(height / HEADER.scale),
  });
  await page.goto(`${pathToFileURL(path.join(HERE, "header.html")).href}?${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready]");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file });
  await page.close();
  console.log(`${path.basename(file)}`);
};

const waitForScene = async id => {
  for (let i = 0; i < 240; i += 1) {
    if (webServer.readyScene() === id) return;
    await sleep(250);
  }
  throw new Error(`장면 ${id}이 60초 안에 그려지지 않았습니다. 시뮬레이터에서 앱이 떠 있는지 확인하세요.`);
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

/** 가이드 시리즈를 장 목록으로 편다. 파일 이름은 <시리즈>/<순서>-<이름>이고, 표지가 00이다 */
const guidePosters = () =>
  GUIDE.series.flatMap(series =>
    series.pages.map((page, index) => ({
      ...page,
      file: `${series.id}/${String(index).padStart(2, "0")}-${page.name}`,
      kicker: page.cover ? `운명의 실 가이드 · ${series.title}` : `${series.title} · ${index}`,
    })),
  );

try {
  const insta = DEVICES.find(d => d.id === "insta");
  const devices = guide ? [{ ...insta, id: "guide", layout: GUIDE.layout }] : DEVICES.filter(d => !deviceFilter || d.id === deviceFilter);
  const posters = (guide ? guidePosters() : POSTERS).filter(p => !only || p.file.startsWith(only));
  const { sessions, ctx } = await prepareData();
  let scene = { id: 0, session: null, path: "/" };
  webServer = await startWebServer({ root: buildWeb(), port: WEB_PORT, apiPort: API_PORT, getScene: () => scene });
  console.log("앱을 빌드하는 중");
  const app = buildApp();
  const browser = await launchBrowser();
  const chromeFor = prepareChromes(devices);
  const prepared = new Map();
  const skipped = [];
  const shots = new Map();
  let widgets;

  for (const device of devices) {
    if (!prepared.has(device.simName)) prepared.set(device.simName, await prepareSimulator(device, app, BUNDLE_ID));
    const udid = prepared.get(device.simName);
    const dir = path.join(outDir, device.id);
    mkdirSync(dir, { recursive: true });
    for (const poster of posters) {
      if (poster.widgets) {
        // 위젯 그림은 기기와 상관없어서 처음 한 번만 그린다.
        widgets ??= await renderWidgets(browser, udid, sessions[poster.widgets.viewer], next => (scene = { id: scene.id + 1, ...next }));
        mkdirSync(path.dirname(path.join(dir, poster.file)), { recursive: true });
        await renderPoster(browser, device, chromeFor(device), poster, undefined, path.join(dir, `${poster.file}.png`), tilesFor(layoutFor(device, poster), widgets));
        console.log(`${device.id}/${poster.file}.png`);
        continue;
      }
      const { viewer, path: target, clickText, scrollY, fill, hold, emit, sql, wait, relaunch } = poster.shot;
      if (sql) psql(DB, sql);
      scene = { id: scene.id + 1, session: sessions[viewer], path: typeof target === "function" ? target(ctx) : target, clickText, scrollY, fill, hold, emit };
      if (relaunch) relaunchApp(udid, BUNDLE_ID);
      await waitForScene(scene.id);
      await sleep(wait ?? (clickText ? 6000 : 4500));
      const shotFile = path.join(work, `${device.id}-${poster.file.replaceAll("/", "-")}.png`);
      screenshot(udid, device.display, shotFile);
      if (await isBlank(browser, shotFile)) {
        skipped.push(device.id);
        break;
      }
      shots.set(`${device.id}/${poster.file}`, shotFile);
      mkdirSync(path.dirname(path.join(dir, poster.file)), { recursive: true });
      await renderPoster(browser, device, chromeFor(device), poster, shotFile, path.join(dir, `${poster.file}.png`));
      console.log(`${device.id}/${poster.file}.png`);
    }
  }
  mkdirSync(outDir, { recursive: true });
  if (!guide) await renderHeader(browser, chromeFor, shots, path.join(outDir, `${HEADER.file}.png`));
  await browser.close();
  console.log(`홍보 이미지를 ${outDir}에 저장했습니다`);
  for (const id of skipped) {
    console.log(`${id}: 화면이 꺼져 있어서 건너뛰었습니다. DeviceHub에서 iPhone Duo를 ${id === "duo-inner" ? "펼친" : "접은"} 뒤 --device ${id}로 다시 실행하세요.`);
  }
} finally {
  cleanup();
}
