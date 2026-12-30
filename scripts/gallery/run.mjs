// 연인 키우기의 캐릭터, 옷, 가구, 동작을 판으로 모아 보고 찍는다. 쓰는 법은 README.md에 있다.
//   pnpm gallery
//   pnpm gallery shoot <이름>
//   pnpm gallery diff <앞 이름> <뒤 이름>

import { parseArgs } from "node:util";
import { compare } from "./compare.mjs";
import { startGallery } from "./server.mjs";
import { shoot } from "./shoot.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: "string" },
    draft: { type: "string" },
    painter: { type: "string", default: "gpu" },
    who: { type: "string" },
    scale: { type: "string", default: "2" },
    out: { type: "string" },
    all: { type: "boolean", default: false },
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
    await shoot(names[0], { only: listOf(values.only), drafts: listOf(values.draft), painter: values.painter, who: values.who, scale: Number(values.scale) });
  },
  async diff() {
    if (names.length !== 2) throw new Error("견줄 이름을 두 개 적어 주세요. 예: pnpm gallery diff before after");
    await compare(names[0], names[1], { outName: values.out, showsAll: values.all });
  },
};

try {
  if (!commands[command]) throw new Error(`없는 명령이에요: ${command}`);
  await commands[command]();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
