// xcrun simctl로 시뮬레이터를 켜고 앱을 띄워 화면을 찍는다.

import { spawnSync } from "node:child_process";

const simctl = (...args) => {
  // SIMCTL_CHILD_로 시작하는 환경 변수는 simctl launch가 앱에 넘긴다.
  const result = spawnSync("xcrun", ["simctl", ...args], { encoding: "utf8", env: { ...process.env, SIMCTL_CHILD_TOD_SKIP_PUSH_PROMPT: "1" } });
  if (result.status !== 0) throw new Error(`simctl ${args.join(" ")}\n${result.stderr || result.stdout}`);
  return result.stdout;
};

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 이름이 같은 시뮬레이터를 찾고, 없으면 기기 종류로 새로 만든다 */
const findOrCreate = (name, deviceType) => {
  const { devices } = JSON.parse(simctl("list", "devices", "available", "-j"));
  const found = Object.values(devices).flat().find(d => d.name === name);
  if (found) return found;
  const udid = simctl("create", name, deviceType).trim();
  return { udid, name, state: "Shutdown" };
};

export const prepareSimulator = async (device, appPath, bundleId) => {
  const sim = findOrCreate(device.simName, device.simType);
  if (sim.state !== "Booted") simctl("boot", sim.udid);
  simctl("bootstatus", sim.udid, "-b");
  simctl("ui", sim.udid, "appearance", "light");
  simctl("status_bar", sim.udid, "override", "--time", "9:41", "--batteryState", "charged", "--batteryLevel", "100", "--wifiBars", "3", "--cellularMode", "active", "--cellularBars", "4");
  simctl("install", sim.udid, appPath);
  spawnSync("xcrun", ["simctl", "terminate", sim.udid, bundleId]);
  // Safari가 앞에 떠 있던 채로 앱을 띄우면 상태 바에 "◀ Safari" 되돌아가기 표시가 남는다.
  spawnSync("xcrun", ["simctl", "terminate", sim.udid, "com.apple.mobilesafari"]);
  simctl("launch", sim.udid, bundleId);
  await sleep(4000);
  return sim.udid;
};

/** 앱을 껐다 켠다. 네이티브 지도는 웹뷰를 다시 읽으면 다시 뜨지 않아서 지도 장마다 새로 켠다 */
export const relaunchApp = (udid, bundleId) => {
  spawnSync("xcrun", ["simctl", "terminate", udid, bundleId]);
  simctl("launch", udid, bundleId);
};

export const openUrl = (udid, url) => simctl("openurl", udid, url);

/** 실제 화면 모양(둥근 모서리)대로 바깥을 투명하게 잘라 찍는다 */
export const screenshot = (udid, display, file) =>
  simctl("io", udid, "screenshot", "--mask=alpha", ...(display ? [`--display=${display}`] : []), file);
