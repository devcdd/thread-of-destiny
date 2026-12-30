import { createElement } from "react";
import type { IWeather } from "@/features/map/api";
import { Floor, furnitureArtOf, GLASS, ROOM_LIFT, skyOf, Wall, WindowFrame, WindowGlass } from "./components/Scenery";
import { springTo, type ISpot, type ISpring, type IWorld, type TMark } from "./actor";
import { CURTAINS, FLOORS, FURNITURE_ZONES, inDrawOrder, isSameHome, WALLS, type IHome, type TFurnitureZone } from "./home";
import { FROM_WINDOW } from "./gpu/light";
import { boxOf, drawInks, inkOfNode, inkOfSvg, pathOf, type IBox, type IInk } from "./ink";
import { sculpt } from "./meet/sculpt";

/** 창밖에 보일 하늘 */
export type TSky = Pick<IWeather, "kind" | "night">;

/** 벽과 바닥을 그려 둘 범위와 화소 배율. 범위는 방 그림(360 x 330) 좌표다 */
export interface IBackdrop {
  box: IBox;
  ratio: number;
}

interface ISprite {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

const ROOM_WIDTH = 3;
export const FURNITURE_SHADE = "rgba(48, 38, 82, 0.12)";
/** 벽을 그려 두는 끝. 그 아래는 바닥이 덮는다 */
const WALL_END = 232;
/** 바닥을 그려 두는 끝. 크게 보기에서 보이는 데보다 조금 더 그려서 시트보다 방이 먼저 움직여도 끝이 보이지 않는다 */
export const FLOOR_END = 490;

/** 움직이지 않는 그림은 한 번만 그려 두고 옮겨 찍는다 */
export const bake = (box: IBox, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void): ISprite => {
  const left = Math.floor(box.left - 2);
  const top = Math.floor(box.top - 2);
  const width = Math.ceil(box.right + 2) - left;
  const height = Math.ceil(box.bottom + 2) - top;
  const image = document.createElement("canvas");
  image.width = Math.max(1, Math.round(width * ratio));
  image.height = Math.max(1, Math.round(height * ratio));
  const ctx = image.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
  draw(ctx);
  return { image, left, top, width: image.width / ratio, height: image.height / ratio };
};

const stamp = (ctx: CanvasRenderingContext2D, sprite: ISprite) => ctx.drawImage(sprite.image, sprite.left, sprite.top, sprite.width, sprite.height);

export type TLayer = "wall" | "rug" | "back" | "floor" | "ceiling";

/** 그림에서 따로 움직이는 조각. 물고기, 촛불, 시계추 같은 것이다 */
interface IMovingPart {
  part: string;
  inks: IInk[];
  box: IBox;
}

export interface IItem {
  name: string;
  layer: TLayer;
  /** 움직이지 않는 부분의 선. 화면 배율이 바뀌면 이것으로 sprite를 다시 굽는다 */
  still: IInk[];
  /** canvas 2D로 그릴 때만 굽는다 */
  sprite?: ISprite;
  moving: IMovingPart[];
  box: IBox;
  /** 걸려 있는 것은 위, 바닥에 놓인 것은 아래가 고정되어 흔들린다 */
  pivotX: number;
  pivotY: number;
  isHung: boolean;
  swing: ISpring;
  squash: ISpring;
  /** 새로 놓은 가구가 위에서 떨어지는 높이 */
  drop: ISpring;
  /** 불을 켜고 끄는 가구만 쓴다. 누른 적이 없으면 밤에 저절로 켜진다 */
  isLit?: boolean;
  playing: number;
}

const ZONE_LAYERS: Record<TFurnitureZone, TLayer> = {
  wall: "wall",
  art: "wall",
  sill: "wall",
  rug: "rug",
  stand: "back",
  shelf: "back",
  green: "back",
  under: "back",
  left: "floor",
  right: "floor",
  ceiling: "ceiling",
  corner: "ceiling",
};
const HUNG_ZONES = new Set<TFurnitureZone>(["wall", "art", "ceiling", "corner"]);
/** 바닥 가구의 밑변. 캐릭터가 이보다 뒤에 서면 가구에 가린다 */
const FLOOR_BASE = 300;

/** 시계마다 바늘이 도는 가운데와 시침, 분침 길이 */
export const CLOCKS: Record<string, readonly [x: number, y: number, hour: number, minute: number]> = {
  clock: [202, 90, 8, 13],
  cuckoo: [292, 83, 4, 6.6],
  longclock: [268, 143, 4.4, 7.4],
};

/** 조각을 옮기고 돌리는 데 쓰는 만큼만 추린 canvas. GPU로 그릴 때는 행렬만 쌓는 것을 넘긴다 */
export type TMover = Pick<CanvasRenderingContext2D, "translate" | "rotate" | "scale" | "globalAlpha">;
type TMotion = (ctx: TMover, box: IBox, time: number, isPlaying: boolean) => void;

const turnAt = (ctx: TMover, x: number, y: number, angle: number) => {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
};
const middleOf = (box: IBox) => (box.left + box.right) / 2;

/** 촛불마다 박자를 달리해서 여럿이 한꺼번에 일렁이지 않게 한다 */
const flicker =
  (phase: number): TMotion =>
  (ctx, box, time) => {
    const x = middleOf(box);
    ctx.translate(x, box.bottom);
    ctx.rotate(Math.sin(time * 5.1 + phase) * 0.07);
    ctx.scale(1 + Math.sin(time * 8.3 + phase * 2) * 0.05, 1 + Math.sin(time * 6.7 + phase) * 0.13);
    ctx.translate(-x, -box.bottom);
  };

/** data-part마다 움직이는 방법. 여기 없는 조각은 움직이지 않는 그림에 같이 굽는다 */
export const MOTIONS: Record<string, TMotion> = {
  // 바늘은 그림 대신 지금 시각으로 직접 긋는다.
  hands: () => {},
  fish: (ctx, _box, time, isPlaying) => {
    const speed = isPlaying ? 3.4 : 0.9;
    ctx.translate(54 + Math.sin(time * speed) * 9, 246 + Math.sin(time * speed * 2.3) * 2.4 - (isPlaying ? 5 : 0));
    ctx.scale(Math.cos(time * speed) >= 0 ? 1 : -1, 1);
    ctx.translate(-52, -246);
  },
  tail: (ctx, _box, time, isPlaying) => turnAt(ctx, 322, 286, Math.sin(time * (isPlaying ? 9 : 1.6)) * 0.16),
  steam: (ctx, _box, time) => {
    ctx.globalAlpha = 0.6;
    ctx.translate(Math.sin(time * 2) * 1.6, -((time * 5) % 5));
  },
  flame: flicker(0),
  "flame-b": flicker(1.7),
  "flame-c": flicker(3.1),
  "flame-d": flicker(4.6),
  pendulum: (ctx, box, time) => turnAt(ctx, middleOf(box), box.top, Math.sin(time * 3.1) * 0.12),
  sway: (ctx, box, time, isPlaying) => turnAt(ctx, middleOf(box), box.top, Math.sin(time * (isPlaying ? 4.4 : 1.1)) * (isPlaying ? 0.13 : 0.045)),
  blob: (ctx, box, time) => {
    ctx.translate(middleOf(box), box.bottom);
    ctx.scale(1 + Math.sin(time * 1.3) * 0.1, 1 - Math.sin(time * 0.9) * 0.13);
    ctx.translate(-middleOf(box), -box.bottom);
  },
  snow: (ctx, _box, time, isPlaying) => ctx.translate(Math.sin(time * (isPlaying ? 7 : 0.9)) * (isPlaying ? 2.6 : 1.4), Math.sin(time * (isPlaying ? 9.4 : 0.6)) * (isPlaying ? 3 : 1.6)),
  spin: (ctx, _box, time, isPlaying) => ctx.translate(Math.sin(time * (isPlaying ? 2.6 : 0.6)) * 3.4, -Math.abs(Math.sin(time * (isPlaying ? 5.2 : 1.2))) * 1.8),
  paw: (ctx, box, time, isPlaying) => turnAt(ctx, box.left + 4, box.bottom, Math.sin(time * (isPlaying ? 9 : 2.2)) * 0.13),
  wag: (ctx, box, time, isPlaying) => turnAt(ctx, box.left, box.bottom, Math.sin(time * (isPlaying ? 13 : 2.4)) * (isPlaying ? 0.24 : 0.12)),
  twinkle: (ctx, _box, time) => {
    ctx.globalAlpha = 0.35 + Math.abs(Math.sin(time * 1.8)) * 0.65;
  },
  blink: (ctx, _box, time, isPlaying) => {
    ctx.globalAlpha = Math.sin(time * (isPlaying ? 9 : 2.4)) > -0.5 ? 1 : 0.35;
  },
  bird: (ctx, box, time, isPlaying) => {
    if (isPlaying) ctx.translate(Math.sin(time * 4) * 3, -Math.abs(Math.sin(time * 8)) * 4);
    else turnAt(ctx, middleOf(box), box.bottom, Math.sin(time * 1.4) * 0.06);
  },
  pop: (ctx, _box, time, isPlaying) => ctx.translate(0, isPlaying ? -Math.abs(Math.sin(time * 9)) * 7 + 3 : 0),
};
/** 몸통 뒤에 붙어서 몸통보다 먼저 그리는 조각 */
export const BEHIND = new Set(["tail", "wag", "paw", "bird"]);

interface ILight {
  x: number;
  y: number;
  r: number;
  /** 빛 색(rgb). 없으면 전구색이다 */
  tint?: string;
}
const PINK = "255, 140, 178";
const BLUE = "140, 190, 255";

export const LIGHTS: Record<string, ILight[]> = {
  lamp: [{ x: 40, y: 128, r: 86 }],
  pendant: [{ x: 204, y: 42, r: 120 }],
  moon: [{ x: 56, y: 237, r: 78 }],
  lights: [31, 61, 91, 150, 180, 211, 269, 299, 329].map(x => ({ x, y: 33, r: 26 })),
  tree: [{ x: 42, y: 278, r: 22 }, { x: 60, y: 281, r: 22 }, { x: 76, y: 276, r: 22 }, { x: 48, y: 250, r: 22 }, { x: 66, y: 249, r: 22 }, { x: 56, y: 176, r: 34 }],
  mushroom: [{ x: 97, y: 124, r: 54 }, { x: 97, y: 138, r: 22 }],
  lava: [{ x: 97, y: 125, r: 44, tint: PINK }, { x: 97, y: 126, r: 20 }],
  candles: [{ x: 84, y: 111, r: 24 }, { x: 97, y: 121, r: 24 }, { x: 110, y: 128, r: 24 }],
  goose: [{ x: 102, y: 218, r: 60 }, { x: 98, y: 224, r: 30 }, { x: 116, y: 192, r: 18 }],
  heater: [{ x: 102, y: 213, r: 54 }],
  neon: [{ x: 292, y: 76, r: 66, tint: PINK }, { x: 292, y: 76, r: 36, tint: PINK }],
  disco: [
    { x: 204, y: 31, r: 48 }, { x: 150, y: 74, r: 20, tint: PINK }, { x: 178, y: 104, r: 16 }, { x: 236, y: 88, r: 20, tint: BLUE }, { x: 266, y: 128, r: 18, tint: PINK },
    { x: 118, y: 34, r: 18, tint: BLUE }, { x: 294, y: 26, r: 18 }, { x: 96, y: 262, r: 18, tint: PINK }, { x: 258, y: 254, r: 18, tint: BLUE },
  ],
  paperlamp: [{ x: 204, y: 31, r: 116 }, { x: 204, y: 30, r: 42 }],
  chandelier: [{ x: 171, y: 9, r: 40 }, { x: 187, y: 6, r: 40 }, { x: 221, y: 6, r: 40 }, { x: 237, y: 9, r: 40 }],
  petallamp: [{ x: 204, y: 47, r: 112 }, { x: 204, y: 45, r: 26 }],
  washi: [{ x: 40, y: 164, r: 84 }, { x: 40, y: 136, r: 30 }, { x: 40, y: 164, r: 30 }, { x: 40, y: 192, r: 30 }],
  kokeshi: [{ x: 40, y: 137, r: 66 }, { x: 40, y: 137, r: 28 }],
  tuliplamp: [{ x: 40, y: 130, r: 52 }, { x: 25, y: 148, r: 34 }, { x: 56, y: 160, r: 34 }],
  vanity: [{ x: 34, y: 236, r: 30 }, { x: 56, y: 208, r: 34 }, { x: 78, y: 236, r: 30 }],
  fireplace: [{ x: 300, y: 282, r: 74 }],
};
/** 불꽃이 있는 것. 낮에도 켜져 있고, 끄면 불꽃까지 사라진다 */
const BURNING = new Set(["candles", "heater", "chandelier", "fireplace"]);
/** 불빛이 반짝이는 조명. 나머지는 거의 일정하게 빛난다 */
export const TWINKLING = new Set(["tree", "lights", "candles", "heater", "disco", "chandelier", "fireplace"]);
/** 누르면 연주하고, 그동안 캐릭터가 춤춘다 */
const MUSIC = new Set(["turntable", "guitar", "musicbox", "cassette", "piano", "drums"]);
const MUSIC_SECONDS = 9;
/** 누르면 잠깐 신나게 움직이는 시간(초) */
const PLAY_SECONDS: Record<string, number> = {
  fishbowl: 2.4,
  cat: 1.6,
  dachshund: 1.8,
  luckycat: 2,
  snowglobe: 2.6,
  birdcage: 1.8,
  popcorn: 2.2,
  mobile: 2.4,
  dreamcatcher: 2.4,
  windchime: 2.4,
  retrotv: 1.6,
  arcade: 1.8,
};
/** 앉거나 안을 만큼 푹신해서 더 깊이 눌리는 것 */
const SOFT = new Set(["beanbag", "sofa", "teddy", "armchair"]);
/** 누르면 튀어나오는 것. 여기 없으면 반짝이다 */
const REPLIES: Partial<Record<TMark, string[]>> = {
  heart: ["cat", "teddy", "calendar", "frame", "photos", "sofa", "balloons", "dachshund", "luckycat", "bigbear", "quilt", "map", "balloondog", "lpframe", "glassdome", "bouquet", "armchair", "fridge", "retrotv"],
  leaf: ["plant", "hanging", "monstera", "olive", "bigcactus", "cacti", "pampas"],
  flower: ["tulips", "berryvase", "giantflower"],
  note: ["clock", "cuckoo", "longclock", "windchime", "birdcage", "lpbox"],
  star: ["telescope", "moons", "starfall", "arcade", "dart", "cranes", "board"],
  crumb: ["popcorn", "vending", "cafecart", "gumball"],
};
const REPLY_OF = Object.fromEntries(Object.entries(REPLIES).flatMap(([mark, names]) => names.map(name => [name, mark as TMark])));
/** 둘 이상을 양옆으로 흩뿌리는 것 */
const SCATTERED = new Set<TMark>(["leaf", "flower", "crumb"]);
/** 캐릭터가 올라앉는 가구 */
export const SEATS: Record<string, Pick<ISpot, "x" | "ground" | "seat" | "faces">> = {
  beanbag: { x: 56, ground: 303, seat: 5, faces: 1 },
  armchair: { x: 56, ground: 303, seat: 6, faces: 1 },
  sofa: { x: 274, ground: 303, seat: 4, faces: -1 },
};

const bakeItem = ({ box, still }: Pick<IItem, "box" | "still">, ratio: number) => bake(box, ratio, ctx => drawInks(ctx, still, { shade: FURNITURE_SHADE }));

/** 가구를 창에서 드는 빛으로 입체감 있게 굽는다. 그냥 그리는 것보다 오래 걸려서 한 프레임에 하나씩만 굽는다 */
export const sculptItem = ({ still }: Pick<IItem, "still">, ratio: number): ISprite => {
  const { box, image } = sculpt(still, ratio, { sunFrom: FROM_WINDOW });
  return { image, left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top };
};

export const buildItem = (name: string): IItem | undefined => {
  const zone = FURNITURE_ZONES[name];
  const node = furnitureArtOf(name);
  if (!zone || !node) return undefined;
  const inks = inkOfNode(node, { width: ROOM_WIDTH, seed: 7, wobble: 1.4 });
  // 불빛 번짐은 drawLights가 켜졌을 때만 그린다.
  const still = inks.filter(ink => !MOTIONS[ink.part] && ink.part !== "glow");
  const isHung = HUNG_ZONES.has(zone);
  // 걸린 것은 아래쪽 장식이 통째로 흔들리는 조각이라, 그것까지 재야 장식을 눌러도 반응한다.
  const box = boxOf(isHung ? inks.filter(ink => ink.part !== "glow") : still);
  const isWide = name === "garland" || name === "lights";
  const parts = [...new Set(inks.filter(ink => MOTIONS[ink.part]).map(ink => ink.part))];
  return {
    name,
    layer: ZONE_LAYERS[zone],
    still,
    moving: parts.map(part => {
      const own = inks.filter(ink => ink.part === part);
      return { part, inks: own, box: boxOf(own) };
    }),
    box,
    pivotX: isWide ? 180 : (box.left + box.right) / 2,
    pivotY: isHung ? Math.max(box.top, -60) : box.bottom,
    isHung,
    swing: { p: 0, v: 0 },
    squash: { p: 0, v: 0 },
    drop: { p: 0, v: 0 },
    playing: 0,
  };
};

// 한 번 내려가는 높이. 같은 무늬를 위아래로 두 벌 두고 이만큼 내리면 처음과 똑같아져서 끊김 없이 되풀이된다.
const FALL = 96;
const RAIN_DROPS: [number, number][] = [
  [40, 6], [58, 30], [72, 70], [92, 16], [110, 52], [124, 84], [48, 60], [100, 88], [66, 4], [118, 22], [84, 44], [36, 90],
];
const SNOW_FLAKES: [number, number, number][] = [
  [42, 10, 2.4], [62, 40, 1.8], [80, 72, 2.6], [98, 20, 2], [116, 54, 2.4], [52, 86, 2], [108, 90, 1.8], [72, 8, 2], [126, 30, 2.2], [88, 50, 1.6],
];

const LIGHT_PATCH = inkOfSvg('<path d="M58 214 L112 213 L140 262 L62 264 Z M66 238 h64 M92 214 L104 263" fill="none"/>', { wobble: 0 });
const GLASS_INK = inkOfSvg(`<path d="${GLASS}"/>`, { wobble: 0 })[0]!;
const WALL_HEART = inkOfSvg('<path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" fill="#f7b2c4" stroke-width="2.4"/>', { wobble: 0.6 });
export const WALL_HEARTS: readonly (readonly [number, number, number])[] = [
  [200, 50, 1],
  [240, 150, 0.8],
  [168, 120, 0.7],
  [330, 160, 0.9],
  [20, 190, 0.8],
  [150, 30, 0.6],
  [-30, 110, 0.8],
  [392, 96, 0.8],
  [96, -34, 0.8],
  [286, -28, 1],
  [196, -62, 0.7],
  [40, -92, 0.9],
  [330, -96, 0.7],
];

export const isItemLit = (item: IItem, isNight: boolean) => !!LIGHTS[item.name] && (item.isLit ?? (isNight || BURNING.has(item.name)));

/** 시계는 지금 시각을 가리킨다 */
const drawHands = (ctx: CanvasRenderingContext2D, [x, y, hourLength, minuteLength]: (typeof CLOCKS)[string]) => {
  const now = new Date();
  const minute = (now.getMinutes() / 60) * Math.PI * 2;
  const hour = ((now.getHours() % 12) / 12) * Math.PI * 2 + minute / 12;
  ctx.strokeStyle = "#5b4644";
  ctx.lineCap = "round";
  for (const [angle, length, width] of [
    [hour, hourLength, 3],
    [minute, minuteLength, 2.2],
  ] as const) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(angle) * length, y - Math.cos(angle) * length);
    ctx.stroke();
  }
};

/** 가구 하나를 그릴 때의 지금 상태 */
export interface IItemView {
  time: number;
  isNight: boolean;
  /** 크게 키워 그리는 가구의 선이 굵어지지 않게 줄이는 배율 */
  lines?: number;
  /** 좌우를 뒤집어 그리는 중인지. 시계는 뒤집어도 바늘이 바로 돈다 */
  isFlipped?: boolean;
}

const drawMoving = (ctx: CanvasRenderingContext2D, item: IItem, isBehind: boolean, { time, isNight, lines = 1, isFlipped }: IItemView) => {
  for (const { part, inks, box } of item.moving) {
    if (BEHIND.has(part) !== isBehind || (part.startsWith("flame") && !isItemLit(item, isNight))) continue;
    ctx.save();
    const clock = CLOCKS[item.name];
    if (part === "hands" && clock) {
      if (isFlipped) {
        ctx.translate(clock[0] * 2, 0);
        ctx.scale(-1, 1);
      }
      drawHands(ctx, clock);
    } else {
      MOTIONS[part]!(ctx, box, time, item.playing > 0);
      drawInks(ctx, inks, { scale: lines });
    }
    ctx.restore();
  }
};

/** 가구 하나를 제자리(360 x 330 방 그림의 좌표)에 그린다 */
export const drawItem = (ctx: CanvasRenderingContext2D, item: IItem, view: IItemView) => {
  ctx.save();
  ctx.translate(item.pivotX, item.pivotY - item.drop.p);
  ctx.rotate(item.swing.p);
  ctx.scale(1 - item.squash.p * 0.7, 1 + item.squash.p);
  ctx.translate(-item.pivotX, -item.pivotY);
  drawMoving(ctx, item, true, view);
  if (item.sprite) stamp(ctx, item.sprite);
  drawMoving(ctx, item, false, view);
  ctx.restore();
};

/** 가구 하나의 흔들림과 연주를 dt만큼 나아가게 한다. 떨어지는 가구는 바닥에 닿으면 먼지를 낸다 */
export const updateItem = (item: IItem, dt: number, time: number, world: IWorld) => {
  const wasPlaying = item.playing;
  item.playing = Math.max(0, item.playing - dt);
  if (item.drop.p > 0) {
    item.drop.v -= 1500 * dt;
    item.drop.p += item.drop.v * dt;
    if (item.drop.p <= 0) {
      item.squash.v = Math.max(-4.4, item.drop.v / 90);
      item.drop.p = 0;
      item.drop.v = 0;
      world.haptic("soft");
      for (const side of [-1, 1]) world.emit("dust", item.pivotX + side * 26, item.box.bottom - 2, { vx: side * 44 });
    }
  }
  if (wasPlaying > 0 && MUSIC.has(item.name)) {
    item.squash.p += (Math.abs(Math.sin(time * 6.6)) * 0.05 - 0.025 - item.squash.p) * Math.min(1, dt * 14);
    if (Math.floor(time / 0.42) !== Math.floor((time - dt) / 0.42)) world.emit("note", item.pivotX + (world.random() - 0.5) * 50, item.box.top + 14);
    return;
  }
  if (wasPlaying > 0 && item.name === "fishbowl" && Math.floor(time / 0.24) !== Math.floor((time - dt) / 0.24)) world.emit("bubble", item.pivotX + (world.random() - 0.5) * 24, 226, { size: 0.5 });
  springTo(item.swing, 0, item.isHung ? 1.15 : 3, item.isHung ? 0.1 : 0.2, dt);
  springTo(item.squash, 0, 3.6, 0.2, dt);
};

export const isPlayingMusic = (item: IItem) => item.playing > 0 && MUSIC.has(item.name);

/** 켜 둔 조명 하나의 번짐 */
export const lightItem = (ctx: CanvasRenderingContext2D, item: IItem, time: number, darkness: number) => {
  for (const [i, light] of LIGHTS[item.name]!.entries()) {
    const twinkle = TWINKLING.has(item.name) ? 0.72 + Math.sin(time * 3 + i * 1.9) * 0.28 : 0.94 + Math.sin(time * 1.7) * 0.06;
    const glow = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r);
    const strength = (0.26 + darkness * 0.42) * twinkle;
    const tint = light.tint ?? "255, 210, 126";
    glow.addColorStop(0, `rgba(${tint}, ${strength})`);
    glow.addColorStop(0.45, `rgba(${tint}, ${strength * 0.42})`);
    glow.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
  }
};

/** 누른 가구가 저마다 다르게 답한다 */
export const pokeItem = (item: IItem, isNight: boolean, world: IWorld) => {
  world.haptic("light");
  if (item.isHung) item.swing.v += (world.random() < 0.5 ? -1 : 1) * (item.name === "garland" || item.name === "lights" ? 0.5 : 2);
  else item.squash.v -= SOFT.has(item.name) ? 3 : 1.9;
  const x = item.pivotX;
  const top = Math.max(0, item.box.top) + 8;
  if (LIGHTS[item.name]) {
    item.isLit = !isItemLit(item, isNight);
    if (item.isLit) world.emit("sparkle", x, top);
    return;
  }
  if (MUSIC.has(item.name)) {
    item.playing = item.playing > 0 ? 0 : MUSIC_SECONDS;
    return;
  }
  item.playing = PLAY_SECONDS[item.name] ?? 0;
  const mark = REPLY_OF[item.name] ?? "sparkle";
  if (item.name === "fishbowl") return;
  if (SCATTERED.has(mark)) for (let i = 0; i < 3; i++) world.emit(mark, x + (i - 1) * 12, top + 14, { vx: (i - 1) * 46, vy: -50 });
  else if (mark === "note") for (const side of [-1, 1]) world.emit("note", x + side * 24, top);
  else world.emit(mark, item.name === "cat" ? x - 14 : x, top, { size: 0.95 });
};

export type TRoomSpot = { kind: "item"; name: string } | { kind: "window" };

/** 창문을 낼 자리. 벽 그림에 있는 창에서 옆으로 벗어난 거리다 */
const ONE_WINDOW: readonly number[] = [0];

/** 바닥에 놓인 가구의 그림자. half는 가구 폭의 절반이고, 창이 왼쪽에 있어서 오른쪽으로 번진다 */
export const shadeUnder = (ctx: CanvasRenderingContext2D, x: number, y: number, half: number, strength: number) => {
  for (const [dx, rx, ry, alpha] of [
    [2, half * 1.02, 6, 0.42],
    [half * 0.3 + 6, half * 1.2, 11, 0.2],
  ] as const) {
    ctx.save();
    ctx.translate(x + dx, y);
    ctx.scale(rx, ry);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, `rgba(58, 36, 66, ${alpha * strength})`);
    shade.addColorStop(0.62, `rgba(58, 36, 66, ${alpha * 0.62 * strength})`);
    shade.addColorStop(1, "rgba(58, 36, 66, 0)");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
};

export const createRoom = () => {
  let backdrop: IBackdrop | undefined;
  let home: IHome | undefined;
  let weather: TSky | null | undefined;
  let isNight = false;
  let items: IItem[] = [];
  let wall: ISprite | undefined;
  let floor: ISprite | undefined;
  let back: IInk[] = [];
  let glass: IInk[] = [];
  let ground: IInk[] = [];
  let frame: IInk[] = [];
  let sky: IInk[] = [];
  let wallColor = "";
  let falling: "rain" | "snow" | undefined;
  let curtainSway: ISpring = { p: 0, v: 0 };
  let time = 0;
  /** 벽지나 바닥을 바꾸면 앞 그림을 위에 겹쳐 흐려지게 한다 */
  let fading: { wall?: ISprite; floor?: ISprite; left: number } | undefined;
  /** canvas 2D로 그릴 그림을 구워 두는지 */
  let isBaked = true;
  /** 아직 입체로 굽지 못해 평평한 그림으로 그리는 가구 */
  const rough = new Set<IItem>();

  const readWalls = (next: IHome) => {
    wallColor = WALLS[next.wall].color;
    const node = skyOf(isNight, weather?.kind);
    sky = inkOfNode(node.scenery, { width: ROOM_WIDTH, wobble: 0.8 });
    falling = node.falling;
    frame = inkOfNode(createElement(WindowFrame, { curtain: CURTAINS[next.curtain].color }), { width: ROOM_WIDTH, seed: 7, wobble: 1.4 });
    glass = inkOfNode(createElement(WindowGlass, { sky: node }), { width: ROOM_WIDTH, wobble: 0 });
    back = [...inkOfNode(createElement(Wall, { home: next }), { width: ROOM_WIDTH, wobble: 0.6 }), ...glass];
    ground = inkOfNode(createElement(Floor, { y: 224 - ROOM_LIFT, bottom: FLOOR_END, ...FLOORS[next.floor] }), { width: ROOM_WIDTH, wobble: 0.8 });
  };

  /** 창에서 퍼지는 빛과, 창에서 멀어질수록 짙어지는 그늘 */
  const spread = (ctx: CanvasRenderingContext2D, box: IBox, top: number, bottom: number, from: { x: number; y: number }, shade: number) => {
    const reach = Math.max(420, (box.right - box.left) * 0.8);
    const light = ctx.createRadialGradient(from.x, from.y, 0, from.x, from.y, reach * 0.62);
    const color = isNight ? "150, 170, 255" : "255, 243, 206";
    for (const [stop, alpha] of [[0, 1], [0.25, 0.72], [0.5, 0.36], [0.75, 0.11], [1, 0]] as const) light.addColorStop(stop, `rgba(${color}, ${alpha * (isNight ? 0.1 : 0.34)})`);
    const dusk = ctx.createRadialGradient(from.x, from.y, reach * 0.3, from.x, from.y, reach);
    dusk.addColorStop(0, "rgba(92, 58, 96, 0)");
    dusk.addColorStop(1, `rgba(92, 58, 96, ${shade})`);
    for (const fill of [light, dusk]) {
      ctx.fillStyle = fill;
      ctx.fillRect(box.left, top, box.right - box.left, bottom - top);
    }
  };

  const paintWalls = ({ box, ratio }: IBackdrop) => {
    wall = bake({ ...box, bottom: WALL_END }, ratio, ctx => {
      // 벽 그림은 정해 둔 높이까지만 있어서, 세로로 긴 화면에서는 그 위를 벽 색으로 채운다.
      ctx.fillStyle = wallColor;
      ctx.fillRect(box.left - 4, box.top - 4, box.right - box.left + 8, WALL_END - box.top);
      drawInks(ctx, back);
      const width = box.right - box.left;
      // 천장 쪽이 살짝 어두워야 방이 깊어 보인다.
      const depth = ctx.createLinearGradient(0, box.top, 0, 200);
      depth.addColorStop(0, "rgba(72, 52, 96, 0.2)");
      depth.addColorStop(0.6, "rgba(72, 52, 96, 0)");
      ctx.fillStyle = depth;
      ctx.fillRect(box.left, box.top, width, 210 - box.top);
      // 창에서 멀수록 어둡고, 걸레받이는 벽에 그늘을 드리운다.
      spread(ctx, box, box.top, 210, { x: 81, y: 108 }, 0.14);
      const base = ctx.createLinearGradient(0, 186, 0, 196);
      base.addColorStop(0, "rgba(72, 52, 96, 0)");
      base.addColorStop(1, "rgba(72, 52, 96, 0.16)");
      ctx.fillStyle = base;
      ctx.fillRect(box.left, 186, width, 10);
    });
    floor = bake({ ...box, top: 196 }, ratio, ctx => {
      drawInks(ctx, ground);
      const width = box.right - box.left;
      const depth = ctx.createLinearGradient(0, 206, 0, FLOOR_END);
      depth.addColorStop(0, "rgba(72, 44, 60, 0.26)");
      depth.addColorStop(0.14, "rgba(72, 44, 60, 0.05)");
      depth.addColorStop(0.5, "rgba(255, 240, 214, 0.12)");
      depth.addColorStop(1, "rgba(72, 44, 60, 0.12)");
      ctx.fillStyle = depth;
      ctx.fillRect(box.left, 207, width, FLOOR_END - 207);
      spread(ctx, box, 207, FLOOR_END, { x: 100, y: 250 }, 0.13);
    });
  };

  const bakeSprite = (item: IItem, { ratio }: IBackdrop) => {
    if (!isBaked) return;
    item.sprite = bakeItem(item, ratio);
    if (item.still.length) rough.add(item);
  };

  const drawShadow = (ctx: CanvasRenderingContext2D, item: IItem) => {
    shadeUnder(ctx, item.pivotX, item.box.bottom - 1, ((item.box.right - item.box.left) / 2) * 0.96, 1 / (1 + item.drop.p / 60));
  };

  const drawLayer = (ctx: CanvasRenderingContext2D, layer: TLayer) => {
    for (const item of items) {
      if (item.layer !== layer) continue;
      if (layer === "back" || layer === "floor") drawShadow(ctx, item);
      drawItem(ctx, item, { time, isNight });
    }
  };

  const drawSky = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.translate(81, 108);
    ctx.scale(0.96, 0.96);
    ctx.translate(-81, -108);
    ctx.clip(pathOf(GLASS_INK));
    for (const ink of sky) {
      ctx.save();
      if (ink.part === "rays") {
        ctx.translate(104, 90);
        ctx.rotate(time * 0.26);
        ctx.translate(-104, -90);
      } else if (ink.part === "cloud") ctx.translate(Math.sin(time * 0.45) * 6, 0);
      else if (ink.part === "cloud-slow") ctx.translate(-Math.sin(time * 0.31) * 7, 0);
      drawInks(ctx, [ink], { alpha: ink.part === "star" ? 0.65 + Math.sin(time * 2.4) * 0.35 : ink.part === "star-late" ? 0.65 + Math.sin(time * 2.4 + 2.4) * 0.35 : 1 });
      ctx.restore();
    }
    if (falling === "rain") {
      ctx.strokeStyle = isNight ? "#a9c8ef" : "#5b7fa6";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      const fall = (time * 175) % FALL;
      for (const [x, y] of RAIN_DROPS)
        for (const dy of [0, -FALL]) {
          ctx.moveTo(x, y + 60 + dy + fall);
          ctx.lineTo(x - 2, y + 67 + dy + fall);
        }
      ctx.stroke();
    } else if (falling === "snow") {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = isNight ? "#9aa5c4" : "#8a96a8";
      ctx.lineWidth = 1;
      const fall = (time * 19) % FALL;
      for (const [x, y, r] of SNOW_FLAKES)
        for (const dy of [0, -FALL]) {
          ctx.beginPath();
          ctx.arc(x + Math.sin(time * 1.3 + y) * 3, y + 60 + dy + fall, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
    }
    ctx.restore();
  };

  return {
    get isNight() {
      return isNight;
    },
    get isBusy() {
      return (
        !!fading ||
        Math.abs(curtainSway.p) + Math.abs(curtainSway.v) > 0.02 ||
        items.some(item => item.playing > 0 || Math.abs(item.swing.v) + Math.abs(item.squash.v) + Math.abs(item.drop.p) + Math.abs(item.swing.p) + Math.abs(item.squash.p) > 0.01)
      );
    },
    /** GPU로 그리는 쪽이 읽는 지금 상태 */
    get state() {
      return { items, time, kind: weather?.kind ?? "clear", curtain: curtainSway.p, fade: Math.max(0, fading?.left ?? 0) };
    },
    isLit: (item: IItem) => isItemLit(item, isNight),
    /** 방을 GPU로 그리는 동안에는 canvas 2D용 그림을 굽지 않는다 */
    setBaked(next: boolean) {
      if (isBaked === next) return;
      isBaked = next;
      wall = floor = fading = undefined;
      if (next && home && backdrop) {
        readWalls(home);
        paintWalls(backdrop);
      }
      for (const item of items) {
        item.sprite = undefined;
        if (backdrop) bakeSprite(item, backdrop);
      }
    },
    get hasMusic() {
      return items.some(isPlayingMusic);
    },
    /** 방이나 날씨, 화면 크기가 바뀌면 다시 그려 둔다. 새로 놓은 가구는 위에서 떨어진다 */
    set(next: IBackdrop, nextHome: IHome, nextWeather: TSky | null | undefined, isAnimated: boolean) {
      const isSameView = !!backdrop && backdrop.ratio === next.ratio && (["left", "top", "right", "bottom"] as const).every(side => backdrop!.box[side] === next.box[side]);
      const isSameWeather = weather?.kind === nextWeather?.kind && isNight === !!nextWeather?.night;
      const isSameRoom = !!home && isSameHome(home, nextHome);
      if (isSameView && isSameWeather && isSameRoom) return;
      const before = home;
      const hasNewWalls = !before || before.wall !== nextHome.wall || before.pattern !== nextHome.pattern || before.floor !== nextHome.floor || before.curtain !== nextHome.curtain;
      if (isAnimated && before && isSameView && hasNewWalls) {
        fading = { wall, floor, left: 1 };
        if (before.curtain !== nextHome.curtain) curtainSway.v += 5;
      }
      weather = nextWeather;
      isNight = !!nextWeather?.night;
      if (isBaked && (!isSameWeather || hasNewWalls)) readWalls(nextHome);
      if (isBaked && (!isSameView || !isSameWeather || hasNewWalls)) paintWalls(next);
      const kept = new Map(items.map(item => [item.name, item]));
      items = inDrawOrder(nextHome.furniture).flatMap(name => {
        const old = kept.get(name);
        if (old) {
          if (!isSameView) bakeSprite(old, next);
          return [old];
        }
        const item = buildItem(name);
        if (!item) return [];
        bakeSprite(item, next);
        if (isAnimated && before) {
          if (item.isHung) {
            item.swing.v = 3.4;
            item.squash.p = -0.5;
          } else item.drop.p = 90;
        }
        return [item];
      });
      backdrop = next;
      home = nextHome;
    },
    update(dt: number, world: IWorld) {
      time += dt;
      const [next] = rough;
      if (next && backdrop) {
        rough.delete(next);
        if (isBaked && items.includes(next)) next.sprite = sculptItem(next, backdrop.ratio);
      }
      if (fading) {
        fading.left -= dt / 0.32;
        if (fading.left <= 0) fading = undefined;
      }
      springTo(curtainSway, 0, 0.9, 0.16, dt);
      for (const item of items) updateItem(item, dt, time, world);
    },
    /** windows는 창문을 낼 자리다. 넓은 방은 같은 창을 여럿 낸다 */
    drawBack(ctx: CanvasRenderingContext2D, isLove: boolean, windows = ONE_WINDOW) {
      if (!wall || !floor) return;
      stamp(ctx, wall);
      if (fading?.wall) {
        ctx.globalAlpha = Math.max(0, fading.left);
        stamp(ctx, fading.wall);
        ctx.globalAlpha = 1;
      }
      if (isLove)
        for (const [i, [x, y, k]] of WALL_HEARTS.entries()) {
          const beat = k * (1 + Math.max(0, Math.sin(time * 5.2 + i)) * 0.2);
          ctx.save();
          ctx.translate(x, y + Math.sin(time * 1.6 + i) * 4);
          ctx.scale(beat, beat);
          drawInks(ctx, WALL_HEART);
          ctx.restore();
        }
      for (const dx of windows) {
        ctx.save();
        ctx.translate(dx, 0);
        // 제자리 창의 유리는 벽에 같이 구워 두었다.
        if (dx !== 0) drawInks(ctx, glass);
        drawSky(ctx);
        for (const ink of frame)
          drawInks(ctx, [ink], {
            warp:
              ink.part === "curtain"
                ? (x, y, out) => {
                    const hem = Math.max(0, (y - 58) / 98);
                    out.x = x + (Math.sin(time * 0.8 + y * 0.045) * 1.3 + curtainSway.p * 7) * hem;
                    out.y = y;
                  }
                : undefined,
          });
        ctx.restore();
      }
      drawLayer(ctx, "wall");
      stamp(ctx, floor);
      if (fading?.floor) {
        ctx.globalAlpha = Math.max(0, fading.left);
        stamp(ctx, fading.floor);
        ctx.globalAlpha = 1;
      }
      if (!isNight && !falling && weather?.kind !== "cloudy") {
        ctx.fillStyle = "rgba(255, 249, 214, 0.42)";
        for (const dx of windows) {
          ctx.save();
          ctx.translate(dx, 0);
          ctx.fill(pathOf(LIGHT_PATCH[0]!));
          ctx.restore();
        }
      }
      drawLayer(ctx, "rug");
      drawLayer(ctx, "back");
    },
    /** 바닥 가구. 캐릭터와 앞뒤를 견줘 그리게 밑변을 같이 준다 */
    floorBase: FLOOR_BASE,
    drawFloorItems: (ctx: CanvasRenderingContext2D) => drawLayer(ctx, "floor"),
    drawCeiling: (ctx: CanvasRenderingContext2D) => drawLayer(ctx, "ceiling"),
    /** 켜 둔 조명의 번짐. 어두울수록 진하다. 그림이 있는 데만 밝힐 때는 blend를 source-atop으로 넘긴다 */
    drawLights(ctx: CanvasRenderingContext2D, darkness: number, blend: GlobalCompositeOperation = "screen") {
      ctx.save();
      ctx.globalCompositeOperation = blend;
      for (const item of items) {
        if (isItemLit(item, isNight)) lightItem(ctx, item, time, darkness);
      }
      ctx.restore();
    },
    hit(x: number, y: number): TRoomSpot | undefined {
      const order: TLayer[] = ["floor", "ceiling", "back", "wall"];
      for (const layer of order)
        for (const item of items)
          if (item.layer === layer && x > item.box.left - 6 && x < item.box.right + 6 && y > Math.max(item.box.top, -40) - 6 && y < item.box.bottom + 6) return { kind: "item", name: item.name };
      return x > 18 && x < 146 && y > 52 && y < 160 ? { kind: "window" } : undefined;
    },
    poke(spot: TRoomSpot, world: IWorld) {
      if (spot.kind === "window") {
        curtainSway.v += 6;
        world.haptic("light");
        world.emit(isNight ? "sparkle" : falling === "rain" ? "sweat" : "leaf", 82, 120, { vx: 40, vy: isNight ? -40 : -60 });
        return;
      }
      const item = items.find(each => each.name === spot.name);
      if (item) pokeItem(item, isNight, world);
    },
    /** 캐릭터가 밟거나 앉으면 가구도 눌린다 */
    press(name: string) {
      const item = items.find(each => each.name === name);
      if (item) item.squash.v -= 3.2;
    },
    spots(world: IWorld): ISpot[] {
      const spots: ISpot[] = [];
      // 캐릭터가 혼자 구경하는 것이라 휴대폰을 울리지 않고, 사용자가 켜고 끈 조명도 바꾸지 않는다.
      const quiet = { ...world, haptic: () => {} };
      const visit = (name: string) => (LIGHTS[name] ? this.press(name) : this.poke({ kind: "item", name }, quiet));
      for (const zone of ["left", "right"] as const) {
        const item = items.find(each => FURNITURE_ZONES[each.name] === zone);
        if (!item) continue;
        const seat = SEATS[item.name];
        if (seat) spots.push({ ...seat, act: "sit", onArrive: () => this.press(item.name) });
        else spots.push({ x: zone === "left" ? 126 : 234, ground: 298, faces: zone === "left" ? -1 : 1, act: "admire", onArrive: () => visit(item.name) });
      }
      if (items.some(item => item.layer === "rug")) spots.push({ x: 180, ground: 290, seat: -9, faces: 1, act: "sit" });
      spots.push({ x: 108, ground: world.back + 3, faces: -1, act: "admire" });
      return spots;
    },
  };
};

export type TRoom = ReturnType<typeof createRoom>;
