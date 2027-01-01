// 연인 키우기의 캐릭터, 옷, 가구, 동작을 판으로 모아 보고 찍는다. 쓰는 법은 README.md에 있다.
//   pnpm gallery
//   pnpm gallery shoot <이름>
//   pnpm gallery diff <앞 이름> <뒤 이름>
//   pnpm gallery film <이름> --clips <동작>
//   pnpm gallery perf
//   pnpm gallery jolts <판이나 동작>
//   pnpm gallery arms <판이나 동작>

import { parseArgs } from "node:util";
import { arms } from "./arms.mjs";
import { compare } from "./compare.mjs";
import { film } from "./film.mjs";
import { measure } from "./perf.mjs";
import { jolts } from "./jolts.mjs";
import { startGallery } from "./server.mjs";
import { shoot } from "./shoot.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: "string" },
    draft: { type: "string" },
    painter: { type: "string", default: "gpu" },
    who: { type: "string" },
    wear: { type: "string" },
    mate: { type: "string" },
    "mate-wear": { type: "string" },
    scale: { type: "string", default: "2" },
    out: { type: "string" },
    all: { type: "boolean", default: false },
    frames: { type: "string" },
    rows: { type: "string" },
    clips: { type: "string" },
    fps: { type: "string", default: "30" },
    format: { type: "string", default: "webp" },
    against: { type: "string" },
    rounds: { type: "string", default: "5" },
    slow: { type: "string", default: "1" },
    profile: { type: "string" },
    shots: { type: "string" },
    memory: { type: "boolean", default: false },
    above: { type: "string", default: "1.5" },
    limit: { type: "string", default: "60" },
    tracks: { type: "boolean", default: false },
  },
});
const [command = "open", ...names] = positionals;
const listOf = text => text?.split(",").filter(Boolean);

const commands = {
  async open() {
    const { url } = await startGallery({ isLive: true });
    console.log(`${url} (Ctrl+C로 끈다)`);
  },
  async shoot() {
    if (names.length !== 1) throw new Error("찍은 것을 둘 이름을 하나 적어 주세요. 예: pnpm gallery shoot before");
    if (!["gpu", "2d"].includes(values.painter)) throw new Error("--painter는 gpu나 2d예요");
    await shoot(names[0], { only: listOf(values.only), drafts: listOf(values.draft), painter: values.painter, who: values.who, wear: values.wear, mate: values.mate, mateWear: values["mate-wear"], scale: Number(values.scale), frames: values.frames, rows: listOf(values.rows) });
  },
  async film() {
    if (names.length !== 1) throw new Error("찍은 것을 둘 이름을 하나 적어 주세요. 예: pnpm gallery film motion --clips act-duet/embrace1");
    if (!values.clips) throw new Error("--clips에 찍을 동작을 적어 주세요. 예: --clips act-duet/embrace1,act-walk/step");
    if (!["gpu", "2d"].includes(values.painter)) throw new Error("--painter는 gpu나 2d예요");
    await film(names[0], { clips: listOf(values.clips), drafts: listOf(values.draft), painter: values.painter, who: values.who, wear: values.wear, mate: values.mate, mateWear: values["mate-wear"], scale: Number(values.scale), fps: Number(values.fps), format: values.format });
  },
  async jolts() {
    if (names.length === 0) throw new Error("잴 판이나 동작을 적어 주세요. 예: pnpm gallery jolts act-walk act-duet/embrace1");
    await jolts(names, { who: values.who, wear: values.wear, mate: values.mate, mateWear: values["mate-wear"], drafts: listOf(values.draft), out: values.out, above: Number(values.above), limit: Number(values.limit), keepsTracks: values.tracks });
  },
  async arms() {
    if (names.length === 0) throw new Error("잴 판이나 동작을 적어 주세요. 예: pnpm gallery arms act-care");
    await arms(names, { who: values.who, wear: values.wear, mate: values.mate, mateWear: values["mate-wear"], drafts: listOf(values.draft), out: values.out, limit: Number(values.limit), showsAll: values.all });
  },
  async diff() {
    if (names.length !== 2) throw new Error("견줄 이름을 두 개 적어 주세요. 예: pnpm gallery diff before after");
    await compare(names[0], names[1], { outName: values.out, showsAll: values.all });
  },
  async perf() {
    await measure({ name: names[0], against: values.against, rows: listOf(values.rows), rounds: Number(values.rounds), slow: Number(values.slow), profile: values.profile, shots: values.shots, memory: values.memory });
  },
};

try {
  if (!commands[command]) throw new Error(`없는 명령이에요: ${command}`);
  await commands[command]();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
