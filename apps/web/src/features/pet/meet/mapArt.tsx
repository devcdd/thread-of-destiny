import type { ReactNode } from "react";
import type { IInk } from "@/features/pet/ink";
import { seeded } from "./random";
import { sculpt } from "./sculpt";
import { BigTree, Boat, Bush, Castle, Fountain, Gate, Lamp, Palm, Parasol, Rock, Sailboat, SwingFrame, YELLOW } from "./venueArt";
import { Barn, CherryTree, HayBales, Pier, Reeds, Sunflower, SwanBack, SwanFront, WindmillBlades, WindmillTower, WINDMILL_HUB, WishTree } from "./venueArtField";
import { Capybara, Sheep } from "./venueArtCritters";
import { Bathhouse, Cabin, GiantMushroom, Igloo, Mushrooms, Pavilion, Pine, Snowman, Stump, Tent } from "./venueArtHill";
import { FishingBoat, Lighthouse, RamenStand } from "./venueArtShore";
import { BALLOON_COLORS, BunStall, FlowerStall, LanternLine, WHEEL_CARS, WHEEL_HUB, WHEEL_RADIUS, WheelCar, WheelLegs, WheelRim } from "./venueArtTown";
import { contactShadow, glow, runsOf } from "./venuePieces";
import { MAP, MAP_NIGHT, MAP_ROADS, MAP_SPOTS } from "./venueMap";

/** 갈 곳을 고르는 지도의 그림. pnpm venues가 낮과 밤을 한 장씩 그려 저장하고 앱에는 그 그림만 들어간다. 집은 꾸민 색을 따라가서 화면이 따로 세운다 */

type TPoint = readonly [x: number, y: number];

const COAST = "M-30 -30 H390 V764 C366 762 352 778 338 792 C324 806 326 838 316 862 C304 892 272 902 238 902 C196 902 164 890 160 858 C158 832 164 806 146 792 C128 780 96 786 66 780 C34 774 22 758 18 730 C14 704 -4 694 -30 690 Z";
const SNOW_LINE = "M-30 -30 H390 V176 C366 168 352 190 328 184 C306 178 292 192 266 184 C246 178 232 188 212 176 C194 166 172 180 150 174 C130 170 118 188 94 184 C70 180 54 192 32 186 C10 180 -8 190 -30 182 Z";
const FIELDS: readonly { d: string; color: string; row: string }[] = [
  { d: "M96 446 L142 440 L150 470 L106 478 Z", color: "#e9c862", row: "#c99a3c" },
  { d: "M108 486 L150 480 L148 514 L116 520 Z", color: "#a3c65a", row: "#7ba23c" },
];

const roadOf = ({ ends: [from, to], via }: (typeof MAP_ROADS)[number]) => {
  const [a, b] = [MAP_SPOTS[from], MAP_SPOTS[to]];
  const c = via ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return { a, b, c, path: new Path2D(`M${a} Q${c} ${b}`) };
};

/** 길에서 떨어진 거리를 재려고 길을 잘게 나눈 점 */
const roadDots = () =>
  MAP_ROADS.flatMap(road => {
    const { a, b, c } = roadOf(road);
    return Array.from({ length: 25 }, (_, i): TPoint => {
      const t = i / 24;
      return [0, 1].map(k => (1 - t) ** 2 * a[k]! + 2 * t * (1 - t) * c[k]! + t * t * b[k]!) as unknown as TPoint;
    });
  });

const soften = (ctx: CanvasRenderingContext2D, [x, y]: TPoint, rx: number, ry: number, color: string, alpha: number) => {
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, color);
  fade.addColorStop(0.55, color);
  fade.addColorStop(1, `${color}00`);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
};

const paintSea = (ctx: CanvasRenderingContext2D, coast: Path2D, random: () => number) => {
  const deep = ctx.createLinearGradient(0, 660, 0, MAP.height);
  deep.addColorStop(0, "#63c9dc");
  deep.addColorStop(1, "#2f97cf");
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, MAP.width, MAP.height);
  ctx.lineJoin = "round";
  for (const [width, color, alpha] of [[74, "#7fdcdf", 0.35], [48, "#9be8e2", 0.45], [26, "#c9f6ea", 0.6]] as const) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(coast);
  }
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const [x, y] = [random() * MAP.width, 690 + random() * 250];
    const w = 4 + random() * 9;
    ctx.globalAlpha = 0.25 + random() * 0.4;
    ctx.strokeStyle = "#e9fbff";
    ctx.lineWidth = 0.9 + random() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w / 2, y - 2.6, x, y);
    ctx.quadraticCurveTo(x + w / 2, y - 2.6, x + w, y);
    ctx.stroke();
  }
  // 파도 거품은 물가를 따라 두 줄로 밀려온다.
  for (const [width, alpha] of [[15, 0.55], [9, 0.95]] as const) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = width;
    ctx.stroke(coast);
  }
  ctx.globalAlpha = 1;
};

const paintGround = (ctx: CanvasRenderingContext2D, coast: Path2D, random: () => number) => {
  // 땅의 두께. 물가 아래로 모래 벼랑이 비친다.
  ctx.save();
  ctx.translate(0, 7);
  ctx.fillStyle = "#c79a63";
  ctx.fill(coast);
  ctx.restore();
  ctx.fillStyle = "#f7e3b2";
  ctx.fill(coast);
  ctx.save();
  ctx.clip(coast);
  // 물가에서 안쪽으로 들어온 만큼이 풀밭이다.
  const inner = document.createElement("canvas");
  [inner.width, inner.height] = [ctx.canvas.width, ctx.canvas.height];
  const pen = inner.getContext("2d")!;
  pen.setTransform(ctx.getTransform());
  const grass = pen.createLinearGradient(0, 160, 0, 860);
  grass.addColorStop(0, "#93cd7c");
  grass.addColorStop(0.5, "#a6d97f");
  grass.addColorStop(1, "#b6de85");
  pen.fillStyle = grass;
  pen.fill(coast);
  soften(pen, [240, 262], 170, 92, "#69ae63", 0.85);
  soften(pen, [180, 372], 74, 54, "#e9c7b6", 0.75);
  soften(pen, [96, 480], 90, 58, "#d5da74", 0.7);
  soften(pen, [182, 730], 74, 44, "#d9d79a", 0.7);
  soften(pen, [234, 852], 76, 44, "#e6d6a8", 0.8);
  // 둥근 언덕. 볕은 오른쪽 위에서 든다.
  for (let i = 0; i < 46; i++) {
    const at: TPoint = [random() * MAP.width, 190 + random() * 560];
    const r = 16 + random() * 26;
    soften(pen, [at[0] - r * 0.3, at[1] + r * 0.32], r, r * 0.55, "#4f9a58", 0.2);
    soften(pen, [at[0] + r * 0.26, at[1] - r * 0.2], r * 0.85, r * 0.46, "#e6f5a0", 0.34);
  }
  for (let i = 0; i < 5200; i++) {
    const [x, y] = [random() * MAP.width, 150 + random() * 760];
    pen.globalAlpha = 0.1 + random() * 0.16;
    pen.fillStyle = random() > 0.5 ? "#e8f6a4" : "#4d9452";
    pen.beginPath();
    pen.ellipse(x, y, 1.6 + random() * 3.4, 0.7 + random() * 1.1, (random() - 0.5) * 0.7, 0, Math.PI * 2);
    pen.fill();
  }
  pen.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const [x, y] = [random() * MAP.width, 170 + random() * 720];
    pen.globalAlpha = 0.3 + random() * 0.4;
    pen.strokeStyle = random() > 0.45 ? "#5aa257" : "#d9f0a0";
    pen.lineWidth = 0.5;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + (random() - 0.5) * 1.4, y - 1.6 - random() * 1.8);
    pen.stroke();
  }
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "destination-out";
  pen.lineJoin = "round";
  for (const [width, alpha] of [[22, 0.45], [17, 0.6], [12, 1]] as const) {
    pen.globalAlpha = alpha;
    pen.lineWidth = width;
    pen.stroke(coast);
  }
  // 바닷가는 풀이 물러나 모래가 넓다.
  pen.globalAlpha = 1;
  soften(pen, [330, 772], 74, 46, "#000000", 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(inner, 0, 0);
  ctx.restore();
  for (let i = 0; i < 260; i++) {
    const [x, y] = [250 + random() * 110, 720 + random() * 70];
    if (!ctx.isPointInPath(coast, ...canvasAt(ctx, x, y))) continue;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = random() > 0.5 ? "#d9b577" : "#fffaf0";
    ctx.fillRect(x, y, 0.7, 0.7);
  }
  ctx.globalAlpha = 1;
};

const canvasAt = (ctx: CanvasRenderingContext2D, x: number, y: number): [number, number] => {
  const { a, d, e, f } = ctx.getTransform();
  return [a * x + e, d * y + f];
};

const paintPeak = (ctx: CanvasRenderingContext2D, x: number, base: number, width: number, height: number, random: () => number) => {
  const top = base - height;
  const ridge = Array.from({ length: 7 }, (_, i): TPoint => [x + (i === 0 ? 0 : (random() - 0.4) * width * 0.14), top + (height * i) / 6]);
  const lit = new Path2D(`M${x} ${top} C${x + width * 0.12} ${top + height * 0.24} ${x + width * 0.3} ${top + height * 0.62} ${x + width * 0.54} ${base} L${ridge.at(-1)} ${[...ridge].reverse().map(at => `L${at}`).join(" ")} Z`);
  const dark = new Path2D(`M${x} ${top} C${x - width * 0.12} ${top + height * 0.26} ${x - width * 0.32} ${top + height * 0.6} ${x - width * 0.54} ${base} L${ridge.at(-1)} ${[...ridge].reverse().map(at => `L${at}`).join(" ")} Z`);
  const bright = ctx.createLinearGradient(0, top, 0, base);
  bright.addColorStop(0, "#ffffff");
  bright.addColorStop(0.4, "#eaf2ff");
  bright.addColorStop(0.62, "#b7c8e6");
  bright.addColorStop(1, "#d6e3f5");
  const shade = ctx.createLinearGradient(0, top, 0, base);
  shade.addColorStop(0, "#c3d4f2");
  shade.addColorStop(0.45, "#93a9d4");
  shade.addColorStop(1, "#bccdea");
  ctx.fillStyle = shade;
  ctx.fill(dark);
  ctx.fillStyle = bright;
  ctx.fill(lit);
  ctx.save();
  ctx.clip(lit);
  for (let i = 0; i < 9; i++) {
    const y = top + height * (0.3 + random() * 0.6);
    const px = x + random() * width * 0.4;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#8fa5d0";
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.lineTo(px + 3 + random() * 3, y + 7 + random() * 7);
    ctx.lineTo(px - 2.5, y + 5 + random() * 4);
    ctx.fill();
  }
  ctx.restore();
};

const paintSnow = (ctx: CanvasRenderingContext2D, random: () => number) => {
  const line = new Path2D(SNOW_LINE);
  ctx.save();
  ctx.translate(0, 3.4);
  ctx.fillStyle = "#8fb3c9";
  ctx.fill(line);
  ctx.restore();
  const cover = ctx.createLinearGradient(0, 40, 0, 190);
  cover.addColorStop(0, "#9fcdf3");
  cover.addColorStop(0.3, "#e4f1fd");
  cover.addColorStop(0.7, "#ffffff");
  cover.addColorStop(1, "#e3eefb");
  ctx.fillStyle = cover;
  ctx.fill(line);
  ctx.save();
  ctx.clip(line);
  for (const [x, width, height] of [[36, 110, 66], [122, 96, 58], [330, 118, 74], [208, 120, 78], [272, 88, 54], [84, 74, 44]] as const) paintPeak(ctx, x, 84, width, height, random);
  const mist = ctx.createLinearGradient(0, 46, 0, 124);
  mist.addColorStop(0, "#ffffff00");
  mist.addColorStop(0.46, "#f7fbff");
  mist.addColorStop(1, "#ffffff00");
  ctx.fillStyle = mist;
  ctx.fillRect(0, 46, MAP.width, 78);
  for (let i = 0; i < 34; i++) {
    const at: TPoint = [random() * MAP.width, 92 + random() * 90];
    const r = 12 + random() * 20;
    soften(ctx, [at[0] - r * 0.3, at[1] + r * 0.2], r, r * 0.36, "#a9c4ea", 0.28);
    soften(ctx, at, r * 0.8, r * 0.28, "#ffffff", 0.8);
  }
  ctx.restore();
};

/** 강의 폭은 자리마다 달라서 겹친 원으로 그린다 */
const riverAt = (y: number): readonly [x: number, r: number] => [y < 372 ? 62 + Math.sin(y * 0.07) * 4 : 24 + 38 * Math.max(0, 1 - (y - 372) / 58) ** 1.6 + Math.sin(y * 0.034) * 9, 7.4 + Math.sin(y * 0.09) * 1.3 + Math.max(0, y - 640) * 0.09];

const paintRiver = (ctx: CanvasRenderingContext2D, coast: Path2D, random: () => number) => {
  const water = (grown: number) => {
    const path = new Path2D();
    for (let y = 258; y < 744; y += 1.5) {
      const [x, r] = riverAt(y);
      path.moveTo(x + r + grown, y);
      path.arc(x, y, r + grown, 0, Math.PI * 2);
    }
    path.moveTo(64 + 53 + grown, 372);
    path.ellipse(64, 372, 53 + grown, 25 + grown, -0.04, 0, Math.PI * 2);
    return path;
  };
  ctx.save();
  // 강둑은 땅 위에만 있다. 바다까지 그리면 강어귀에 모래 줄이 남는다.
  ctx.clip(coast);
  ctx.fillStyle = "#4f9152";
  ctx.fill(water(5));
  ctx.fillStyle = "#ecdcab";
  ctx.fill(water(3.4));
  ctx.fillStyle = "#3a93bf";
  ctx.fill(water(1));
  ctx.restore();
  const flow = ctx.createLinearGradient(0, 258, 0, 744);
  flow.addColorStop(0, "#a5e4f0");
  flow.addColorStop(0.24, "#74cfe4");
  flow.addColorStop(0.8, "#6fd0e2");
  flow.addColorStop(1, "#7bd6e0");
  ctx.save();
  ctx.translate(0, 0.9);
  ctx.fillStyle = flow;
  ctx.fill(water(-0.4));
  ctx.restore();
  ctx.save();
  ctx.clip(water(-1));
  soften(ctx, [84, 364], 42, 15, "#d5f7f6", 0.8);
  soften(ctx, [44, 385], 40, 12, "#3a98c4", 0.45);
  ctx.lineCap = "round";
  for (let i = 0; i < 190; i++) {
    const y = 262 + random() * 480;
    const [x, r] = riverAt(y);
    const isLake = Math.abs(y - 372) < 22;
    const px = isLake ? 64 + (random() - 0.5) * 90 : x + (random() - 0.5) * r * 1.5;
    const w = 2 + random() * 3.4;
    ctx.globalAlpha = 0.3 + random() * 0.5;
    ctx.strokeStyle = random() > 0.3 ? "#f2feff" : "#3f9fc6";
    ctx.lineWidth = 0.6 + random() * 0.6;
    ctx.beginPath();
    if (isLake) {
      ctx.moveTo(px - w, y);
      ctx.quadraticCurveTo(px, y - 1.4, px + w, y);
    } else {
      ctx.moveTo(riverAt(y)[0] + px - x, y - w);
      ctx.quadraticCurveTo(riverAt(y)[0] + px - x + 1.2, y, riverAt(y + w)[0] + px - x, y + w);
    }
    ctx.stroke();
  }
  ctx.restore();
};

const paintRoads = (ctx: CanvasRenderingContext2D, random: () => number) => {
  const roads = MAP_ROADS.map(roadOf);
  const plazas = new Path2D();
  for (const [x, y] of Object.values(MAP_SPOTS)) {
    plazas.moveTo(x + 34, y);
    plazas.ellipse(x, y, 34, 11.5, 0, 0, Math.PI * 2);
  }
  ctx.lineCap = "round";
  for (const [width, color, dy] of [[14.5, "#8d6b3f", 1.7], [13.6, "#c89f66", 0.6], [10.6, "#f6e2b4", 0]] as const) {
    ctx.save();
    ctx.translate(0, dy);
    ctx.globalAlpha = dy > 1 ? 0.45 : 1;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = width;
    for (const { path } of roads) ctx.stroke(path);
    ctx.lineWidth = Math.max(0.1, width - 10.6);
    ctx.stroke(plazas);
    ctx.fill(plazas);
    ctx.restore();
  }
  // 징검돌처럼 놓인 발자국 점이 길의 방향을 보여 준다.
  ctx.setLineDash([0.1, 8.4]);
  ctx.strokeStyle = "#dcb87f";
  ctx.lineWidth = 2.2;
  for (const { path } of roads) ctx.stroke(path);
  ctx.setLineDash([]);
  for (const [x, y] of roadDots())
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = random() > 0.5 ? "#dcb880" : "#fff6dc";
      ctx.beginPath();
      ctx.arc(x + (random() - 0.5) * 8, y + (random() - 0.5) * 6, 0.35 + random() * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.globalAlpha = 1;
};

const paintFields = (ctx: CanvasRenderingContext2D) => {
  for (const { d, color, row } of FIELDS) {
    const field = new Path2D(d);
    ctx.fillStyle = color;
    ctx.fill(field);
    ctx.save();
    ctx.clip(field);
    ctx.strokeStyle = row;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.7;
    for (let i = -10; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo(80 + i * 5, 430);
      ctx.lineTo(92 + i * 5, 530);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "#8c7a3c";
    ctx.lineWidth = 0.9;
    ctx.stroke(field);
  }
};

/** 폭포. 바위 벼랑 가운데로 물이 떨어져 강이 된다 */
const paintFalls = (ctx: CanvasRenderingContext2D, [x, y]: TPoint, random: () => number) => {
  const wall = new Path2D(`M${x - 50} ${y - 2} C${x - 54} ${y - 34} ${x - 44} ${y - 50} ${x - 26} ${y - 56} C${x - 8} ${y - 64} ${x + 14} ${y - 64} ${x + 30} ${y - 54} C${x + 48} ${y - 46} ${x + 52} ${y - 26} ${x + 46} ${y - 2} C${x + 20} ${y + 8} ${x - 26} ${y + 8} ${x - 50} ${y - 2} Z`);
  const stone = ctx.createLinearGradient(x - 46, y, x + 44, y - 50);
  stone.addColorStop(0, "#6d7590");
  stone.addColorStop(0.55, "#a3a9bb");
  stone.addColorStop(1, "#d3d6dc");
  ctx.fillStyle = stone;
  ctx.fill(wall);
  ctx.save();
  ctx.clip(wall);
  for (let i = 0; i < 46; i++) {
    const [px, py] = [x - 50 + random() * 100, y - 56 + random() * 58];
    const [w, h] = [7 + random() * 11, 6 + random() * 9];
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = random() > 0.5 ? "#5e6684" : "#c4c9d4";
    ctx.beginPath();
    ctx.roundRect(px, py, w, h, 3);
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = "#eceef2";
    ctx.fillRect(px + 1.5, py + 0.8, w - 3, 1.1);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  const water = ctx.createLinearGradient(0, y - 62, 0, y + 4);
  water.addColorStop(0, "#7fd2ee");
  water.addColorStop(0.5, "#d9f5ff");
  water.addColorStop(1, "#ffffff");
  ctx.fillStyle = water;
  ctx.fill(new Path2D(`M${x - 10} ${y - 62} C${x - 4} ${y - 66} ${x + 6} ${y - 66} ${x + 12} ${y - 62} L${x + 15} ${y + 4} L${x - 14} ${y + 4} Z`));
  ctx.lineCap = "round";
  for (let i = 0; i < 15; i++) {
    const px = x - 11 + random() * 23;
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = random() > 0.45 ? "#ffffff" : "#8fd3ee";
    ctx.lineWidth = 0.9 + random();
    ctx.beginPath();
    const from = y - 58 + random() * 34;
    ctx.moveTo(px, from);
    ctx.lineTo(px + (random() - 0.5) * 2, from + 12 + random() * 20);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i++) soften(ctx, [x - 19 + random() * 40, y + 1 + random() * 6], 8 + random() * 6, 4.5, "#ffffff", 0.75);
};

const sheets = new Map<IInk[], ReturnType<typeof sculpt>>();

/** 소품 하나를 작게 세운다. 줄여 찍으면 결이 뭉개져서 두 배로 구워 줄인다 */
const stamp = (ctx: CanvasRenderingContext2D, node: ReactNode, x: number, y: number, scale: number, turn = 0) => {
  const ratio = ctx.getTransform().a * scale * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  for (const { inks } of runsOf(node).runs) {
    let sheet = sheets.get(inks);
    if (!sheet) sheets.set(inks, (sheet = sculpt(inks, ratio)));
    const { box, image } = sheet;
    ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);
  }
  ctx.restore();
};

interface IStand {
  node: ReactNode;
  x: number;
  y: number;
  scale: number;
  turn?: number;
  /** 바닥에 닿은 자리와 상관없이 앞뒤를 정하는 높이. 비우면 y다 */
  ground?: number;
  /** 그림자의 반지름. 비우면 드리우지 않는다 */
  shadow?: number;
}

const spokes = (count: number) => Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2);

/** 장소마다 멀리서도 알아볼 상징물 */
const landmarks = (isLit: boolean): IStand[] => {
  const at = (id: keyof typeof MAP_SPOTS, node: ReactNode, dx: number, dy: number, scale: number, shadow = 0): IStand => ({ node, x: MAP_SPOTS[id][0] + dx, y: MAP_SPOTS[id][1] + dy, scale, shadow });
  const [fx, fy] = MAP_SPOTS.fair;
  const wheel = 0.17;
  const hub: TPoint = [fx + 14, fy - 4 - WHEEL_HUB * wheel];
  const [wx, wy] = [MAP_SPOTS.farm[0] - 14, MAP_SPOTS.farm[1] - 6];
  const mill = 0.2;
  return [
    at("spa", <Bathhouse isLit={isLit} />, 2, -4, 0.19, 34),
    at("spa", <Capybara />, 30, 8, 0.2, 7),
    at("snow", <Igloo isLit={false} />, -10, 0, 0.27, 26),
    at("snow", <Cabin isLit={isLit} />, 28, -16, 0.13, 20),
    at("snow", <Snowman stage={3} />, 22, 6, 0.22, 8),
    at("lookout", <Pavilion />, 0, -2, 0.24, 30),
    ...[-42, -28, 26, 41].map((dx, i) => at("falls", <Bush leaf={i % 2 ? "#8cc68f" : "#9ccf9a"} />, dx, -46 - (i === 1 || i === 2 ? 7 : 0), 0.2)),
    at("falls", <Rock />, 25, 4, 0.18, 8),
    at("falls", <Rock k={0.8} />, -24, 5, 0.18, 7),
    at("camp", <Tent isLit={isLit} />, -4, -2, 0.28, 30),
    at("camp", <Lamp isLit={isLit} />, 32, 2, 0.17, 4),
    at("forest", <GiantMushroom />, -4, 0, 0.3, 22),
    at("forest", <Mushrooms />, 26, 6, 0.32, 10),
    at("forest", <Stump />, -30, 6, 0.26, 10),
    at("lake", <Pier />, 26, 2, 0.16),
    at("lake", <><SwanBack /><SwanFront /></>, -10, 4, 0.2),
    at("lake", <Reeds k={1} />, -44, 6, 0.26),
    at("blossom", <CherryTree />, -20, -5, 0.135, 13),
    at("blossom", <CherryTree bloom="#fbdce4" />, 23, -7, 0.125, 12),
    at("blossom", <WishTree />, 2, 3, 0.14, 12),
    at("park", <BigTree />, -22, -6, 0.2, 14),
    at("park", <SwingFrame />, 14, 0, 0.21, 20),
    { node: <WindmillTower isLit={isLit} />, x: wx, y: wy, scale: mill, shadow: 13 },
    { node: <WindmillBlades />, x: wx, y: wy - WINDMILL_HUB * mill, scale: mill, turn: 0.4, ground: wy + 0.1 },
    at("farm", <Barn isLit={isLit} />, 20, -4, 0.15, 20),
    at("farm", <Sheep />, 4, 7, 0.2, 7),
    at("farm", <HayBales />, 36, 6, 0.17, 9),
    at("river", <RamenStand isLit={isLit} />, 2, 0, 0.22, 30),
    at("village", <Gate isLit={isLit} />, 0, -10, 0.2, 14),
    at("village", <Fountain />, 0, 8, 0.2, 20),
    at("market", <BunStall />, -20, -2, 0.17, 20),
    at("market", <FlowerStall />, 22, 0, 0.17, 20),
    { ...at("market", <LanternLine isLit={isLit} />, 0, -8, 0.13), ground: MAP_SPOTS.market[1] + 1 },
    at("harbor", <Lighthouse isLit={isLit} />, 14, -4, 0.22, 15),
    at("harbor", <FishingBoat isLit={isLit} />, -36, 34, 0.17),
    at("beach", <Palm />, -26, -8, 0.19, 7),
    at("beach", <Parasol />, 0, 0, 0.2, 14),
    at("beach", <Castle stage={3} />, 28, 6, 0.27, 12),
    { node: <WheelLegs />, x: hub[0], y: fy - 4, scale: wheel, shadow: 26 },
    { node: <WheelRim />, x: hub[0], y: hub[1], scale: wheel, ground: fy - 3.9 },
    ...spokes(WHEEL_CARS).map((angle, i): IStand => ({
      node: <WheelCar color={BALLOON_COLORS[i % BALLOON_COLORS.length]!} />,
      x: hub[0] + Math.cos(angle) * WHEEL_RADIUS * wheel,
      y: hub[1] + Math.sin(angle) * WHEEL_RADIUS * wheel,
      scale: wheel * 1.25,
      ground: fy - 3.8,
    })),
    { node: <Sailboat />, x: 96, y: 872, scale: 0.3 },
    { node: <Boat />, x: 338, y: 888, scale: 0.15 },
  ];
};

/** 장소와 길, 물을 비켜서 심는 나무. 곳마다 자라는 나무가 다르다 */
const trees = (random: () => number, isLand: (x: number, y: number) => boolean): IStand[] => {
  const dots = roadDots();
  const spots = Object.values(MAP_SPOTS);
  const found: IStand[] = [];
  for (let tries = 0; found.length < 190 && tries < 9000; tries++) {
    const [x, y] = [random() * MAP.width, 100 + random() * 780];
    if (!isLand(x, y) || !isLand(x, y + 9) || !isLand(x - 9, y)) continue;
    // 이름표가 붙는 아래쪽은 넓게 비운다.
    if (spots.some(([sx, sy]) => Math.abs(sx - x) < 45 && y > sy - 30 && y < sy + 40)) continue;
    if (Math.hypot(x - MAP_SPOTS.fair[0] - 14, y - MAP_SPOTS.fair[1] + 50) < 54) continue;
    if (dots.some(([dx, dy]) => Math.hypot(dx - x, (dy - y) * 1.3) < 11)) continue;
    if (((x - 64) / 62) ** 2 + ((y - 372) / 36) ** 2 < 1 || (x < 36 && y > 372) || (x > 88 && x < 156 && y > 432 && y < 526)) continue;
    const gap = y > 190 && y < 330 && x > 110 ? 11 : 15;
    if (found.some(each => Math.hypot(each.x - x, (each.y - y) * 1.4) < gap)) continue;
    const roll = random();
    const k = 0.85 + random() * 0.35;
    const stand = (node: ReactNode, scale: number, shadow: number): IStand => ({ node, x, y, scale: scale * k, shadow: shadow * k });
    if (y < 182) found.push(stand(<Pine hasSnow />, 0.115, 7));
    else if (y < 326 && x > 100) found.push(roll > 0.3 ? stand(<Pine leaf={roll > 0.65 ? "#5fa56c" : "#7cb872"} />, 0.125, 7) : stand(<BigTree leaf="#7fbf7b" />, 0.105, 8));
    else if (Math.hypot(x - 180, y - 380) < 78) found.push(stand(<CherryTree bloom={roll > 0.5 ? "#f9bccb" : "#fbdce4"} />, 0.078, 7));
    else if (y > 730 && x > 256) found.push(stand(roll > 0.4 ? <Palm /> : <Rock />, roll > 0.4 ? 0.15 : 0.16, 5));
    else if (x < 160 && y > 420 && y < 560 && roll > 0.55) found.push(stand(<Sunflower />, 0.17, 3));
    else found.push(roll > 0.38 ? stand(<BigTree leaf={roll > 0.7 ? "#a5d58a" : "#8cc68f"} />, 0.105, 8) : stand(<Bush leaf="#9ccf9a" />, 0.17, 7));
  }
  return found;
};

const paintBlooms = (ctx: CanvasRenderingContext2D, random: () => number, isLand: (x: number, y: number) => boolean) => {
  const dots = roadDots();
  const colors = ["#ffffff", "#ffb3c6", YELLOW, "#c9b4f2", "#ff9d8c"];
  for (let i = 0; i < 520; i++) {
    const [x, y] = [random() * MAP.width, 190 + random() * 660];
    if (!isLand(x, y + 8) || x < 34 || dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < 8)) continue;
    ctx.fillStyle = "#4d9452";
    ctx.fillRect(x - 0.3, y, 0.6, 1.8);
    ctx.fillStyle = colors[Math.floor(random() * colors.length)]!;
    for (const angle of spokes(5)) {
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * 0.85, y + Math.sin(angle) * 0.75, 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#f2a63c";
    ctx.beginPath();
    ctx.arc(x, y, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** 밤에 불이 켜지는 곳. 장소의 자리에서 잰 거리와 번지는 반지름이다 */
const LIGHTS: readonly (readonly [id: keyof typeof MAP_SPOTS, dx: number, dy: number, r: number])[] = [
  ["spa", 0, -16, 30],
  ["snow", 28, -24, 18],
  ["lookout", 0, -20, 24],
  ["camp", -2, -14, 28],
  ["camp", 32, -32, 14],
  ["forest", -4, -20, 20],
  ["farm", -14, -30, 14],
  ["farm", 20, -14, 18],
  ["river", 0, -20, 34],
  ["village", 0, -24, 26],
  ["market", -20, -22, 26],
  ["market", 22, -22, 26],
  ["harbor", 14, -66, 34],
  ["fair", 14, -52, 48],
  ["myHome", 0, -20, 30],
  ["ourRoom", 0, -20, 30],
  ["partnerHome", 0, -20, 30],
];

/** ctx는 지도 좌표(MAP)에 맞춰 둔 것을 받는다 */
export const paintMap = (ctx: CanvasRenderingContext2D, isNight: boolean) => {
  const random = seeded(41);
  const coast = new Path2D(COAST);
  const isLand = (x: number, y: number) => ctx.isPointInPath(coast, ...canvasAt(ctx, x, y));
  ctx.imageSmoothingQuality = "high";
  paintSea(ctx, coast, random);
  paintGround(ctx, coast, random);
  paintSnow(ctx, random);
  paintFields(ctx);
  paintBlooms(ctx, random, isLand);
  paintRoads(ctx, random);
  // 호수로 가는 길 끝이 물에 잠기게 물을 나중에 채운다.
  paintRiver(ctx, coast, random);
  paintFalls(ctx, MAP_SPOTS.falls, random);
  const stands = [...landmarks(isNight), ...trees(random, isLand)];
  for (const { x, y, shadow = 0 } of stands) if (shadow > 0) contactShadow(ctx, x - shadow * 0.16, y + 0.6, shadow * 1.15, shadow * 0.36, 0.42);
  for (const { node, x, y, scale, turn } of stands.sort((a, b) => (a.ground ?? a.y) - (b.ground ?? b.y))) stamp(ctx, node, x, y, scale, turn);
  if (!isNight) return;
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = `rgb(${MAP_NIGHT.map(v => v * 255).join(" ")})`;
  ctx.fillRect(0, 0, MAP.width, MAP.height);
  ctx.globalCompositeOperation = "screen";
  for (const [id, dx, dy, r] of LIGHTS) {
    const [x, y] = MAP_SPOTS[id];
    glow(ctx, x + dx, y + dy, r, "255, 190, 96", 0.8);
    soften(ctx, [x + dx, y + 2], r * 1.25, r * 0.42, "#ffb454", 0.4);
  }
  ctx.globalCompositeOperation = "source-over";
};
