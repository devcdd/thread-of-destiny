import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "..");
const STATIC_IMPORT = /^(?:import|export)\s+(?!type\b)(?:([^"';]*?)\s+from\s+)?"([^"]+)";?/gm;

const fileOf = (from: string, target: string) => {
  const base = target.startsWith("@/") ? path.join(SRC, target.slice(2)) : target.startsWith(".") ? path.resolve(path.dirname(from), target) : undefined;
  return base && [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.js`].find(file => /\.(tsx?|js)$/.test(file) && existsSync(file));
};

/** `import { type A, type B }`처럼 타입만 가져오는 줄은 빌드에서 사라진다 */
const isTypeOnly = (names: string | undefined) => {
  const inner = names && /^\{([^]*)\}$/.exec(names.trim())?.[1];
  return !!inner && inner.split(",").every(name => !name.trim() || name.trim().startsWith("type "));
};

/** main.tsx에서 import()를 거치지 않고 닿는 파일과, 그 파일을 가져온 파일 */
const firstFiles = () => {
  const importers = new Map<string, string | undefined>([[path.join(SRC, "main.tsx"), undefined]]);
  for (const file of importers.keys())
    for (const [, names, target] of readFileSync(file, "utf8").matchAll(STATIC_IMPORT)) {
      const next = isTypeOnly(names) ? undefined : fileOf(file, target!);
      if (next && !importers.has(next)) importers.set(next, file);
    }
  return importers;
};

/** 들어갈 때 따로 받는 것. 다른 화면도 쓰는 이름표와 표는 작아서 남겨 둔다 */
const isHeavy = (file: string) => {
  if (/^features\/pet\/(meet|room|homeLife|gpu)\//.test(file)) return !/^features\/pet\/meet\/(venueIds|meetBus|finds|garden)\.ts$/.test(file);
  if (file.startsWith("features/booth/")) return !/^features\/booth\/(price\.ts|components\/BoothIcon\.tsx)$/.test(file);
  return (
    /^features\/pet\/(actor|rig|petStage|stageRoom|portrait|homeArt)\.ts$|^features\/pet\/components\/(PetPage|MeetPage|Scenery|objetArt|furnitureArt)\.tsx$/.test(file) ||
    /^features\/map\/components\/(MapPage|MapPlaces|MapSearch|NativeMapLayer|mapSprites)\.tsx$/.test(file)
  );
};

const chainOf = (importers: ReturnType<typeof firstFiles>, file: string): string => {
  const from = importers.get(file);
  return `${from ? `${chainOf(importers, from)} > ` : ""}${path.relative(SRC, file)}`;
};

it("앱을 열 때 받는 파일에 연인 키우기의 방과 만나기, 지도, 네컷이 들어가지 않는다", () => {
  const importers = firstFiles();
  expect(importers.size).toBeGreaterThan(300);
  expect([...importers.keys()].filter(file => isHeavy(path.relative(SRC, file))).map(file => chainOf(importers, file))).toEqual([]);
});

it("앱을 열 때 받는 파일에 지도와 위젯의 그림을 글로 바꾸는 react-dom/server가 들어가지 않는다", () => {
  const importers = firstFiles();
  const users = [...importers.keys()].filter(file => [...readFileSync(file, "utf8").matchAll(STATIC_IMPORT)].some(([, names, target]) => target === "react-dom/server" && !isTypeOnly(names)));
  expect(users.map(file => chainOf(importers, file))).toEqual([]);
});
