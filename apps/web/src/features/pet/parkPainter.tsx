import type { ReactElement } from "react";
import { canvasOf } from "./gpu/lightOnce";
import { drawSoftly } from "./gpu/soften";
import { lineOf, shiftOf } from "./gpu/tint";
import type { IInk } from "./ink";
import { growTree, type ISheet } from "./meet/landPainter";
import { seeded } from "./meet/random";
import { sculpt } from "./meet/sculpt";
import { createGround, type TSettled } from "./meet/groundPainter";
import { Bench, BigTree, Bloom, Bush, Fence, Lamp, LAMP_GLASS_Y, Overhang, Rock, Tuft } from "./meet/venueArt";
import { contactShadow, runsOf } from "./meet/venuePieces";
import { STAGE_FLOOR_END } from "./stageView";

/**
 * 산책길 배경을 만나기의 바깥 장소와 같은 그림으로 칠한다. 층마다 다른 속도로 흘러서 한 층을 그림 한 장으로 굽고 옆으로 이어 찍는다.
 * 빛까지 칠해 두어서 GPU로 그릴 때와 canvas 2D로 그릴 때가 같은 그림을 쓴다
 */

type TPen = CanvasRenderingContext2D;
export type TParkLayer = "hills" | "trees" | "path" | "front" | "near" | "canopy";

/** 배경이 되풀이되는 폭. skyPainter가 이어 찍는 잔디 한 장의 폭과 같아야 잔디가 이어진다 */
export const PARK_TILE = 1040;
/** 층마다 그림이 있는 높이. path의 잔디는 방 바닥을 그려 두는 끝까지 깔고, near는 방 그림판 아래라서 방이 화면 높이를 다 쓸 때만 보이고, canopy는 화면 위 끝에서부터 잰다 */
export const PARK_AREAS: Record<TParkLayer, { top: number; bottom: number }> = {
  hills: { top: 138, bottom: 250 },
  trees: { top: 50, bottom: 290 },
  path: { top: 236, bottom: STAGE_FLOOR_END + 4 },
  front: { top: 306, bottom: 372 },
  near: { top: 366, bottom: 470 },
  canopy: { top: 0, bottom: 64 },
};
/** 카메라 앞에 있는 층이 초점이 맞지 않아 번지는 폭 */
const BLURS: Partial<Record<TParkLayer, number>> = { front: 1, near: 2.6, canopy: 2.6 };
/** 이보다 촘촘하게 구워도 흐르는 배경이라 티가 나지 않는다 */
const RATIO = 2.6;
const SHIFTS = [-PARK_TILE, 0, PARK_TILE];

/** 폭만큼 지나면 처음 높이로 돌아오는 물결 */
const waveOf =
  (base: number, ...waves: (readonly [turns: number, size: number, from: number])[]) =>
  (x: number) =>
    waves.reduce((y, [turns, size, from]) => y + size * Math.sin((x / PARK_TILE) * Math.PI * 2 * turns + from), base);

type TWave = ReturnType<typeof waveOf>;

const trace = (pen: TPen, edge: TWave, isBack = false) => {
  for (let i = -4; i <= PARK_TILE + 4; i += 4) {
    const x = isBack ? PARK_TILE - i : i;
    pen.lineTo(x, edge(x));
  }
};

const fillUnder = (pen: TPen, edge: TWave, bottom: number) => {
  pen.beginPath();
  pen.moveTo(-4, bottom);
  trace(pen, edge);
  pen.lineTo(PARK_TILE + 4, bottom);
  pen.closePath();
};

/** 이어 붙인 자리가 보이지 않게 옆 끝에 걸친 것은 맞은편에도 그린다 */
const wrap = (x: number, reach: number, draw: (x: number) => void) => {
  for (const shift of SHIFTS) if (x + shift > -reach && x + shift < PARK_TILE + reach) draw(x + shift);
};

const stain = (pen: TPen, x: number, y: number, r: number, color: string, alpha: number) =>
  wrap(x, r, at => {
    pen.save();
    pen.translate(at, y);
    pen.scale(1, 0.38);
    const spot = pen.createRadialGradient(0, 0, 0, 0, 0, r);
    spot.addColorStop(0, `rgba(${color}, ${alpha})`);
    spot.addColorStop(1, `rgba(${color}, 0)`);
    pen.fillStyle = spot;
    pen.fillRect(-r, -r, r * 2, r * 2);
    pen.restore();
  });

const LAMP_SIZE = 0.6;

/** 나무와 덤불은 줄여서만 쓴다. 쓰는 것 가운데 가장 큰 크기로 굽는다 */
const SHEET_SCALES = new Map<unknown, number>([[BigTree, 0.5], [Bush, 0.8], [Bench, 0.52], [Fence, 0.5], [Lamp, LAMP_SIZE], [Rock, 0.5], [Overhang, 0.72]]);

interface IStanding {
  node: ReactElement;
  x: number;
  ground: number;
  k: number;
  /** 발밑 그림자의 반지름 */
  shadow?: number;
}

/** 층끼리 같이 쓰는 구운 그림. 다 칠하고 나면 비운다 */
export type TParkSheets = Map<IInk[], ISheet>;

interface IWork {
  pen: TPen;
  ratio: number;
  sheets: TParkSheets;
  settled: TSettled | undefined;
}

/** 조각 하나를 굽는 데도 오래 걸려서 하나를 심을 때마다 쉬어 간다 */
function* plant({ pen, ratio, sheets, settled }: IWork, list: readonly IStanding[]) {
  for (const { node, x, ground, k, shadow = 0 } of [...list].sort((a, b) => a.ground - b.ground)) {
    const { inks } = runsOf(node);
    let sheet = sheets.get(inks);
    if (!sheet) {
      yield;
      sheets.set(inks, (sheet = sculpt(inks, ratio * (SHEET_SCALES.get(node.type) ?? 1), { isSnowy: settled === "snowy", catchesSnow: true })));
    }
    const { box, image } = sheet;
    wrap(x, Math.max(box.right, -box.left) * k + 20, at => {
      if (shadow) contactShadow(pen, at - shadow * 0.16, ground + 1, shadow * 1.25, Math.max(3, shadow * 0.2), 0.42);
      pen.drawImage(image, at + box.left * k, ground + box.top * k, (box.right - box.left) * k, (box.bottom - box.top) * k);
    });
  }
}

const HILLS = [
  { edge: waveOf(178, [2, 15, 0.6], [3, 8, 2], [7, 2, 0]), fill: "#a9d3b4", seed: 5, size: 0.8 },
  { edge: waveOf(204, [2, 11, 3.4], [5, 6, 1], [9, 1.6, 2]), fill: "#a5d68c", seed: 11, size: 1.25 },
] as const;

const paintHills = ({ pen, settled }: IWork) => {
  const isSnowy = settled === "snowy";
  for (const { edge, fill: green, seed, size } of HILLS) {
    const fill = isSnowy ? shiftOf(green, 0.12, 0.28, 40) : green;
    const random = seeded(seed);
    pen.save();
    fillUnder(pen, edge, PARK_AREAS.hills.bottom);
    pen.clip();
    const slope = pen.createLinearGradient(0, 160, 0, 250);
    slope.addColorStop(0, shiftOf(fill, -0.02, 1.2));
    slope.addColorStop(1, shiftOf(fill, 0.05, 0.8));
    pen.fillStyle = slope;
    pen.fillRect(-4, 138, PARK_TILE + 8, 112);
    for (let i = 0; i < 70; i++) stain(pen, random() * PARK_TILE, 160 + random() * 90, 24 + random() * 60, random() > 0.5 ? "250, 252, 196" : "66, 138, 116", 0.2);
    pen.restore();
    const woods = waveOf(-0.1, [3, 1, seed], [7, 0.6, seed * 2]);
    const tones = [shiftOf(fill, -0.16, 1.25, 16), shiftOf(fill, -0.1, 1.3, 8), shiftOf(fill, -0.02, 1.3)] as const;
    const trees: Parameters<typeof growTree>[1][] = [];
    for (let x = 0; x < PARK_TILE; x += 3.4) {
      const thick = Math.min(1, woods(x) * 1.6);
      if (thick <= 0) continue;
      for (let row = 0; row < 3; row++)
        if (random() < 0.3 + thick * 0.6) trees.push({ x: x + (random() - 0.5) * 5, y: edge(x) + 1 + row * 4.6 * thick + random() * 2, size: (2.2 + random() * 2.4) * (0.6 + thick * 0.4) * size, isPointed: random() > 0.62, shade: tones[random() > 0.45 ? 0 : 1], light: tones[2] });
    }
    for (const tree of trees.sort((a, b) => a.y - b.y)) wrap(tree.x, 20, x => growTree(pen, { ...tree, x }));
  }
  pen.globalCompositeOperation = "source-atop";
  const haze = pen.createLinearGradient(0, 150, 0, 236);
  haze.addColorStop(0, "rgba(206, 232, 252, 0.34)");
  haze.addColorStop(1, "rgba(236, 247, 244, 0.62)");
  pen.fillStyle = haze;
  pen.fillRect(-4, 138, PARK_TILE + 8, 112);
  pen.globalCompositeOperation = "source-over";
};

/** 잔디를 물결 모양의 가장자리 아래에만 깐다 */
const layLawn = ({ pen, settled }: IWork, edge: TWave, top: number, bottom: number, colors: readonly [string, string]) => {
  const lawn = createGround("grass", colors, top, settled);
  pen.save();
  fillUnder(pen, edge, bottom);
  pen.clip();
  lawn.draw(pen, { left: 0, right: PARK_TILE, top, bottom });
  pen.restore();
  lawn.release();
};

/** 가장자리를 따라 난 짧은 풀. 땅과 길이 맞닿은 줄을 흩트린다 */
const fringe = ({ pen, settled }: IWork, edge: TWave, random: () => number, tall: number, step: number) => {
  const [light, middle, deep] = settled === "snowy" ? ["#ffffff", "#e3ecf8", "#9dbd9a"] : ["#c3e58c", "#7dbd6b", "#569a58"];
  pen.lineCap = "round";
  for (let x = 0; x < PARK_TILE; x += step * (0.5 + random())) {
    const [height, lean, roll, y] = [tall * (0.5 + random() * 0.8), (random() - 0.5) * tall * 0.9, random(), edge(x) + 1.4 + random() * 1.6];
    pen.strokeStyle = roll > 0.66 ? light! : roll > 0.3 ? middle! : deep!;
    pen.lineWidth = 0.9 + roll * 0.7;
    wrap(x, tall, at => {
      pen.beginPath();
      pen.moveTo(at, y);
      pen.quadraticCurveTo(at + lean * 0.2, y - height * 0.6, at + lean, y - height);
      pen.stroke();
    });
  }
};

const BLOOMS = ["#f7b2c4", "#f6cf5f", "#fff6ec", "#b9a4e6", "#ff9d8a"] as const;

/** 꽃과 풀이 모여 핀 자리 */
const flowerBed = (x: number, ground: number, k: number, count: number, seed: number): IStanding[] => {
  const random = seeded(seed);
  return [
    ...Array.from({ length: count }, (_, i) => ({ node: <Bloom color={BLOOMS[(i + seed) % BLOOMS.length]!} />, x: x + (i - count / 2) * 17 * k + random() * 6 * k, ground: ground + random() * 7 * k, k: k * (0.85 + random() * 0.3) })),
    { node: <Tuft />, x: x - count * 7 * k, ground: ground + 3 * k, k: k * 0.9 },
    { node: <Tuft />, x: x + count * 9 * k, ground: ground + 5 * k, k },
  ];
};

const LAMPS = [{ x: 388, ground: 252 }, { x: 908, ground: 252 }] as const;
/** 가로등 유리의 자리. 밤에는 여기서 빛이 난다 */
export const PARK_LAMPS = LAMPS.map(({ x, ground }) => ({ x, y: ground + LAMP_GLASS_Y * LAMP_SIZE }));

const TREES: readonly IStanding[] = [
  { node: <BigTree />, x: 64, ground: 244, k: 0.5, shadow: 44 },
  { node: <Bush k={1} />, x: 118, ground: 247, k: 0.46, shadow: 24 },
  { node: <Bench />, x: 196, ground: 254, k: 0.52, shadow: 42 },
  { node: <BigTree />, x: 300, ground: 238, k: 0.36, shadow: 30 },
  ...LAMPS.map(lamp => ({ node: <Lamp isLit={false} />, ...lamp, k: LAMP_SIZE, shadow: 13 })),
  { node: <BigTree leaf="#b5dc84" />, x: 486, ground: 243, k: 0.46, shadow: 40 },
  { node: <Bush leaf="#9ccf9a" />, x: 548, ground: 246, k: 0.52, shadow: 28 },
  ...[0, 1, 2].map(i => ({ node: <Fence />, x: 618 + i * 60, ground: 247, k: 0.5, shadow: 30 })),
  { node: <BigTree leaf="#f3b6cb" />, x: 806, ground: 243, k: 0.5, shadow: 44 },
  { node: <Bush />, x: 872, ground: 248, k: 0.42, shadow: 22 },
  { node: <Rock />, x: 936, ground: 254, k: 0.32, shadow: 14 },
  { node: <BigTree />, x: 962, ground: 237, k: 0.34, shadow: 28 },
  ...flowerBed(244, 258, 0.44, 4, 1),
  ...flowerBed(436, 258, 0.44, 5, 3),
  ...flowerBed(740, 257, 0.44, 4, 2),
  ...flowerBed(1004, 257, 0.44, 4, 4),
];

const PATH_TOP = waveOf(264, [2, 1.8, 0], [5, 1.1, 1]);
const PATH_FOOT = waveOf(317, [3, 2, 2], [7, 1.2, 0]);
const DIRT = "#ecd2ab";

function* paintPath(work: IWork) {
  const { pen, settled } = work;
  const soil = settled === "snowy" ? shiftOf(DIRT, 0.05, 0.4) : settled === "wet" ? shiftOf(DIRT, -0.07, 0.8) : DIRT;
  const random = seeded(29);
  const { bottom } = PARK_AREAS.path;
  const verge = waveOf(256, [2, 2, 1], [5, 1.4, 3]);
  layLawn(work, verge, 240, bottom, ["#a5d584", "#82c070"]);
  fringe(work, verge, random, 8, 2.2);
  yield;

  pen.save();
  pen.beginPath();
  trace(pen, PATH_TOP);
  trace(pen, PATH_FOOT, true);
  pen.closePath();
  pen.clip();
  const dirt = pen.createLinearGradient(0, 262, 0, 319);
  for (const [at, light] of [[0, -0.09], [0.16, -0.01], [0.55, 0.035], [1, -0.03]] as const) dirt.addColorStop(at, shiftOf(soil, light, 1.05));
  pen.fillStyle = dirt;
  pen.fillRect(-4, 258, PARK_TILE + 8, 66);
  for (let i = 0; i < 46; i++) stain(pen, random() * PARK_TILE, 266 + random() * 48, 24 + random() * 60, random() > 0.5 ? "255, 246, 222" : "178, 128, 80", 0.24);
  const deep = lineOf(soil);
  for (let i = 0; i < 1500; i++) {
    const [y, roll] = [262 + random() * 56, random()];
    pen.globalAlpha = 0.14 + roll * 0.24;
    pen.fillStyle = random() > 0.5 ? deep : "#fffaf0";
    pen.fillRect(random() * PARK_TILE, y, 0.7 + roll * 1.4, 0.5 + roll * 0.7);
  }
  for (let i = 0; i < 80; i++) {
    const [x, y, r, tone] = [random() * PARK_TILE, 267 + random() * 47, 1.4 + random() * 2.8, random()];
    wrap(x, 8, at => {
      for (const [dy, size, color, alpha] of [[1, 1.1, deep, 0.34], [0, 1, shiftOf(soil, -0.05 + tone * 0.1, 0.6), 1], [-r * 0.16, 0.5, "#fffaf0", 0.4]] as const) {
        pen.globalAlpha = alpha;
        pen.fillStyle = color;
        pen.beginPath();
        pen.ellipse(at, y + dy, r * size, r * size * 0.58, 0, 0, Math.PI * 2);
        pen.fill();
      }
    });
  }
  pen.globalAlpha = 1;
  pen.restore();

  fringe(work, PATH_TOP, random, 5, 2.6);
  fringe(work, PATH_FOOT, random, 9, 2);
  yield* plant(work, [
    ...[88, 330, 604, 700, 934].map((x, i) => ({ node: <Tuft />, x, ground: 266, k: 0.4 + (i % 3) * 0.08 })),
    ...[40, 168, 262, 402, 520, 668, 812, 986].map((x, i) => ({ node: <Tuft />, x, ground: 326 + (i % 3) * 5, k: 0.62 + (i % 3) * 0.1 })),
    ...flowerBed(118, 332, 0.62, 3, 6),
    ...flowerBed(462, 334, 0.62, 4, 8),
    ...flowerBed(752, 331, 0.62, 3, 7),
    { node: <Rock />, x: 884, ground: 334, k: 0.4, shadow: 18 },
  ]);
}

const FRONT: readonly IStanding[] = [
  ...flowerBed(196, 362, 1, 3, 11),
  ...flowerBed(620, 364, 1, 3, 13),
  ...[250, 390, 700, 840, 960].map((x, i) => ({ node: <Tuft />, x, ground: 364 + (i % 2) * 4, k: 1.05 + (i % 3) * 0.12 })),
];

const NEAR: readonly IStanding[] = [
  { node: <Bush />, x: 60, ground: 452, k: 1, shadow: 60 },
  { node: <Bush leaf="#9ccf9a" />, x: 420, ground: 456, k: 1.14, shadow: 68 },
  { node: <Bush />, x: 790, ground: 452, k: 1.06, shadow: 62 },
  { node: <Rock />, x: 508, ground: 460, k: 0.5, shadow: 24 },
  ...flowerBed(220, 432, 1.24, 4, 21),
  ...flowerBed(620, 438, 1.24, 3, 23),
  ...flowerBed(960, 432, 1.24, 3, 22),
];

const CANOPY: readonly IStanding[] = [
  { node: <Overhang />, x: 150, ground: 0, k: 0.66 },
  { node: <Overhang leaf="#8cc68f" />, x: 268, ground: -10, k: 0.56 },
  { node: <Overhang leaf="#f3b6cb" />, x: 640, ground: 0, k: 0.7 },
  { node: <Overhang leaf="#8cc68f" />, x: 930, ground: -6, k: 0.62 },
];

const LAYERS: Record<TParkLayer, (work: IWork) => Iterable<void>> = {
  *hills(work) {
    paintHills(work);
  },
  *trees(work) {
    const edge = waveOf(229, [2, 3, 0], [3, 2, 1]);
    layLawn(work, edge, 218, PARK_AREAS.trees.bottom, ["#c0e29a", "#8cc877"]);
    fringe(work, edge, seeded(17), 4.6, 2.4);
    yield* plant(work, TREES);
  },
  path: paintPath,
  front: work => plant(work, FRONT),
  near: work => plant(work, NEAR),
  canopy: work => plant(work, CANOPY),
};

/** 산책길 한 층을 굽는다. 폭은 PARK_TILE이고 높이는 PARK_AREAS를 따른다. 한 번에 다 구우면 화면이 멈춰서, next를 부를 때마다 조금씩 굽는다 */
export function* bakePark(layer: TParkLayer, ratio: number, sheets: TParkSheets, settled: TSettled | undefined): Generator<void, HTMLCanvasElement> {
  const { top, bottom } = PARK_AREAS[layer];
  const baked = Math.min(ratio, RATIO);
  const image = canvasOf(Math.round(PARK_TILE * baked), Math.round((bottom - top) * baked));
  const pen = image.getContext("2d")!;
  pen.setTransform(image.width / PARK_TILE, 0, 0, image.height / (bottom - top), 0, 0);
  pen.translate(0, -top);
  yield* LAYERS[layer]({ pen, ratio: baked, sheets, settled });
  const blur = BLURS[layer];
  if (!blur) return image;
  yield;
  const soft = canvasOf(image.width, image.height);
  drawSoftly(soft.getContext("2d")!, blur * baked, (x, y) => {
    for (const shift of [-image.width, 0, image.width]) if (Math.abs(x + shift) < image.width) soft.getContext("2d")!.drawImage(image, x + shift, y);
  });
  image.width = image.height = 0;
  return soft;
}

export const releaseSheets = (sheets: TParkSheets) => {
  for (const { image } of sheets.values()) image.width = image.height = 0;
  sheets.clear();
};
