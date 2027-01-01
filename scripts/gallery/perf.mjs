import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { shotsOf, WEB } from "./paths.mjs";
import { startGallery } from "./server.mjs";

/** 휴대폰의 화면 크기와 화소 배율 */
const PHONE = { viewport: { width: 390, height: 800 }, deviceScaleFactor: 3 };
const FRAMES = 240;

const sorted = list => [...list].sort((a, b) => a - b);
const quantile = (list, at) => sorted(list)[Math.min(list.length - 1, Math.floor(list.length * at))];
const median = list => quantile(list, 0.5);

/** 프로파일에서 함수마다 제 안에서 쓴 시간(ms) */
const hotOf = ({ nodes, samples, timeDeltas }) => {
  const own = new Map(nodes.map(node => [node.id, node.callFrame]));
  const spent = new Map();
  for (const [i, id] of samples.entries()) {
    const { functionName, url, lineNumber } = own.get(id);
    const key = `${functionName || "(이름 없음)"} ${url.split("?")[0].split("/").slice(-2).join("/")}:${lineNumber + 1}`;
    spent.set(key, (spent.get(key) ?? 0) + timeDeltas[i] / 1000);
  }
  return [...spent].sort(([, a], [, b]) => b - a);
};

/** 체크아웃 하나의 화면을 연다 */
const openSide = async (browser, name, web, { slow, hasLedger }) => {
  const gallery = await startGallery({ isLive: false, web, entry: "perf.ts" });
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", error => problems.push(error.stack ?? error.message));
  await page.goto(`${gallery.url}${hasLedger ? "?ledger" : ""}`);
  await page.waitForFunction(() => document.body.dataset.state, undefined, { timeout: 120_000, polling: 100 });
  if (problems.length) throw new Error(problems.join("\n"));
  const cdp = await context.newCDPSession(page);
  // 다른 일로 바쁜 컴퓨터에서도 흔들리지 않게, 지난 시간이 아니라 스레드가 CPU를 쓴 시간을 읽는다.
  await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
  if (slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  return { name, page, cdp, problems, close: () => gallery.close() };
};

const readCpu = async ({ cdp }, system) => {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const { processInfo } = await system.send("SystemInfo.getProcessInfo");
  const at = name => metrics.find(metric => metric.name === name).value * 1000;
  return { main: at("TaskDuration"), script: at("ScriptDuration"), gpu: processInfo.filter(({ type }) => type === "GPU").reduce((sum, { cpuTime }) => sum + cpuTime, 0) * 1000 };
};

/**
 * 장면마다 한 프레임에 쓰는 CPU 시간(ms)을 잰다. against에 다른 체크아웃을 쉼표로 이어 주면 같은 장면을 번갈아 재서 견주고, 폴더 이름으로 부른다.
 * main은 화면 스레드, gpu는 Chrome의 GPU 프로세스가 쓴 시간이다
 */
export const measure = async ({ name, against, rows, rounds, slow, profile, shots, memory }) => {
  const sides = [...(against ? against.split(",").map(root => [path.basename(root), path.join(path.resolve(root), "apps/web")]) : []), ["now", WEB]];
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu-rasterization"] });
  const opened = [];
  try {
    const system = await browser.newBrowserCDPSession();
    for (const [side, web] of sides) opened.push(await openSide(browser, side, web, { slow, hasLedger: memory }));
    const all = await opened[0].page.evaluate(() => window.perfScenes);
    const unknown = (rows ?? []).filter(row => !all.includes(row));
    if (unknown.length) throw new Error(`없는 장면이에요: ${unknown.join(", ")}\n있는 장면: ${all.join(", ")}`);
    const results = {};
    for (const scene of rows ?? all) {
      const taken = Object.fromEntries(opened.map(({ name }) => [name, { main: [], script: [], gpu: [], frames: [], open: 0 }]));
      for (const side of opened) {
        await side.page.bringToFront();
        taken[side.name].open = await side.page.evaluate(scene => window.perfOpen(scene), scene);
        await side.page.evaluate(() => window.perfRun(60));
      }
      if (shots) {
        const out = shotsOf(shots);
        mkdirSync(out, { recursive: true });
        for (const side of opened) writeFileSync(path.join(out, `${scene}-${side.name}.png`), Buffer.from((await side.page.evaluate(() => window.perfShot())).split(",")[1], "base64"));
      }
      const load = loadavg()[0];
      for (let round = 0; round < rounds; round += 1)
        for (const side of round % 2 ? [...opened].reverse() : opened) {
          await side.page.bringToFront();
          const from = await readCpu(side, system);
          const frames = await side.page.evaluate(count => window.perfRun(count), FRAMES);
          const to = await readCpu(side, system);
          for (const key of ["main", "script", "gpu"]) taken[side.name][key].push((to[key] - from[key]) / FRAMES);
          taken[side.name].frames.push(...frames);
        }
      const row = {};
      for (const side of opened) {
        const { main, script, gpu, frames, open } = taken[side.name];
        row[side.name] = { main: median(main), low: Math.min(...main), high: Math.max(...main), script: median(script), gpu: median(gpu), wall95: quantile(frames, 0.95), open, load };
        const { main: mid, low, high, script: js, gpu: drawn, wall95 } = row[side.name];
        console.log(`${scene.padEnd(14)} ${side.name.padEnd(4)} 화면 ${mid.toFixed(2)} (${low.toFixed(2)}~${high.toFixed(2)})  JS ${js.toFixed(2)}  GPU 프로세스 ${drawn.toFixed(2)}  95% ${wall95.toFixed(1)}  열기 ${open.toFixed(0)}  부하 ${load.toFixed(0)}`);
        if (memory) {
          row[side.name].draws = await side.page.evaluate(() => window.perfDraws(60));
          row[side.name].memory = await side.page.evaluate(() => window.perfLedger());
          console.log("  ", JSON.stringify(row[side.name].memory), JSON.stringify(Object.fromEntries(Object.entries(row[side.name].draws).slice(0, 24))));
        }
        if (profile) {
          await side.page.bringToFront();
          await side.cdp.send("Profiler.enable");
          await side.cdp.send("Profiler.setSamplingInterval", { interval: 200 });
          await side.cdp.send("Profiler.start");
          await side.page.evaluate(count => window.perfRun(count), FRAMES * 2);
          const { profile: taken } = await side.cdp.send("Profiler.stop");
          writeFileSync(path.resolve(`${profile}-${scene}-${side.name}.cpuprofile`), JSON.stringify(taken));
          for (const [where, ms] of hotOf(taken).slice(0, 32)) console.log(`   ${(ms / FRAMES / 2).toFixed(3)}  ${where}`);
        }
        await side.page.evaluate(() => window.perfClose());
        if (side.problems.length) throw new Error(side.problems.join("\n"));
      }
      results[scene] = row;
    }
    if (name) {
      const out = shotsOf(name);
      mkdirSync(out, { recursive: true });
      // 오래 걸려서 장면을 나눠 잰다. 앞서 잰 장면은 남겨 둔다.
      const file = path.join(out, `frames${slow > 1 ? `-x${slow}` : ""}.json`);
      const kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
      writeFileSync(file, `${JSON.stringify({ ...kept, ...results }, null, 2)}\n`);
    }
  } finally {
    await browser.close();
    for (const side of opened) await side.close();
  }
};
