import type { ICells } from "./gl";

/**
 * 구운 그림(bake)에 WebGL 없이 빛을 한 번 비춘다. 움직이지 않는 그림은 한 번 비춘 것을 그대로 찍으면 되어서,
 * 만나기의 배경과 가구, 아이콘, 캐릭터 썸네일이 GPU를 못 쓰는 기기에서도 입체로 보인다
 */

export type TSunFrom = readonly [number, number, number];
type TColor = readonly [number, number, number];

const SHADE: TColor = [0.6, 0.6, 0.8];
/** 살갗의 그늘은 피가 비쳐 붉다 */
const SKIN_SHADE: TColor = [0.86, 0.63, 0.6];
const SUNLIT: TColor = [1.1, 1.07, 0.99];

export const smoothstep = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 빛의 밝기는 2를 넘지 않는다. 화소마다 거듭제곱을 하면 큰 그림을 굽는 동안 화면이 멈춰서 표로 찾는다 */
const SCREEN_STEPS = 2048;
const SCREEN = Float32Array.from({ length: SCREEN_STEPS * 2 + 1 }, (_, i) => (i / SCREEN_STEPS) ** (1 / 2.2));
/** 빛은 선형으로 셈하고 그림에는 화면 색으로 곱한다 */
const toScreen = (v: number) => SCREEN[Math.min(SCREEN_STEPS * 2, Math.max(0, Math.round(v * SCREEN_STEPS)))]!;
const BOUNCE: TColor = [1, 0.86, 0.6];
const RIM: TColor = [0.1, 0.13, 0.18];
const GLEAM: TColor = [0.42, 0.36, 0.29];

export const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
};

/** 셰이더(shaders의 COMMON)와 같은 잡음 */
const hash = (x: number, y: number) => {
  const n = Math.imul(Math.imul(x | 0, 1597334673) ^ Math.imul(y | 0, 3812015801 | 0), 1597334673);
  return (n >>> 8) / 16777215;
};
const noise = (x: number, y: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = (x - ix) ** 2 * (3 - 2 * (x - ix));
  const fy = (y - iy) ** 2 * (3 - 2 * (y - iy));
  const upper = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
  const lower = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
  return upper + (lower - upper) * fy;
};

/** 정수리에서 흘러내리는 머릿결과 윤기. SPRITE_FRAGMENT의 머리카락과 같은 셈이다. x, y는 그림 좌표다 */
const strandAt = (x: number, y: number) => {
  const dy = y - 18;
  const across = (x - 100) / (14 + 48 * smoothstep(-6, 74, dy));
  const along = Math.hypot((x - 100) * 0.72, dy);
  const broad = noise(across * 6 + 40, along * 0.022);
  const fine = noise(across * 22 + 90, along * 0.03);
  const lock = across * 4.6 + (noise(across * 2.1 + 9, along * 0.018) - 0.5) * 1.1 + 0.5;
  const place = lock - Math.floor(lock);
  const own = noise(Math.floor(lock) * 3.7 + 20, 0.5);
  const parted = smoothstep(16, 62, along);
  const crease = (1 - smoothstep(0, 0.13, Math.min(place, 1 - place))) * parted;
  const bow = 1 - (2 * place - 1) ** 2;
  const middle = along - 37 - (own - 0.5) * 3.6 - (1 - bow) * 1.4 + across * across * 6;
  const reach = 1.4 + (5.4 + 2 * own) * Math.sqrt(Math.max(0, bow));
  const crown = (1 - smoothstep(0.05, 1, Math.abs(middle) / reach)) * (1 - smoothstep(0.5, 1.14, Math.abs(across + 0.06))) * (0.5 + 0.5 * bow) * (0.66 + 0.4 * fine);
  const sheen = Math.exp(-(((along - 36) / 17) ** 2)) * 0.16;
  const tips = Math.exp(-(((along - 122 - (own - 0.5) * 22) / 12) ** 2)) * 0.26 * bow;
  return {
    tone: (0.88 + 0.14 * broad + 0.1 * fine) * (0.92 + 0.16 * own) * (1 - 0.3 * crease) * (0.9 + 0.32 * smoothstep(10, 150, along)),
    lean: (0.5 - place) * 0.7 * parted + (broad - 0.5) * 0.24 + (fine - 0.5) * 0.2,
    gleam: crown * 0.95 + sheen + tips,
  };
};

interface ILightOptions {
  sunFrom: TSunFrom;
  /** 굴곡을 세우는 정도 */
  puff?: number;
  /** 머리카락에 도는 윤기 */
  shine?: number;
  /** 그림이 놓인 왼쪽과 위. 머릿결은 정수리에서 잰 자리로 정해져서 캐릭터를 비출 때 넘긴다 */
  from?: { left: number; top: number; width: number };
}

/** 기울기마다 받는 빛. 곱할 몫과 더할 몫을 따로 담는다 */
const lightMapsOf = ({ width, height, data }: ICells<Float32Array>, { sunFrom, puff = 0.92, shine = 0, from }: ILightOptions) => {
  const multiply = new ImageData(width, height);
  const add = new ImageData(width, height);
  const side = Math.sign(sunFrom[0]) || 1;
  const many = new Uint32Array(multiply.data.buffer);
  const more = new Uint32Array(add.data.buffer);
  /** 굴곡이 없는 화소를 처음 비춘 자리. 큰 그림은 절반 넘게 비어 있어서 그 값을 옮겨 적는다 */
  let level = -1;
  for (let i = 0; i < width * height; i++) {
    const isLevel = data[i * 4] === 0 && data[i * 4 + 1] === 0 && data[i * 4 + 2] === 0 && data[i * 4 + 3] === 0;
    if (isLevel && level >= 0) {
      many[i] = many[level]!;
      more[i] = more[level]!;
      continue;
    }
    if (isLevel) level = i;
    const skin = data[i * 4 + 2]!;
    const hair = data[i * 4 + 3]!;
    const strand = from && hair > 0.01 ? strandAt(from.left + (((i % width) + 0.5) * from.width) / width, from.top + ((Math.floor(i / width) + 0.5) * from.width) / width) : undefined;
    const sx = data[i * 4]! * puff + (strand ? strand.lean * hair : 0);
    const sy = data[i * 4 + 1]! * puff;
    const size = Math.hypot(sx, sy, 1);
    const nx = -sx / size;
    const ny = -sy / size;
    const nz = 1 / size;
    const sun = smoothstep(-0.35, 0.86, nx * sunFrom[0] + ny * sunFrom[1] + nz * sunFrom[2]);
    const edge = 1 - nz;
    // 뒤에서 넘어온 하늘빛이 해의 반대쪽 테두리에 맺힌다.
    const rim = smoothstep(0.3, 0.85, edge) * smoothstep(0.1, 0.9, nx * -side * 0.78 + ny * -0.62);
    const spec = Math.max(0, nx * side * 0.254 + ny * -0.343 + nz * 0.904) ** 38 * (0.05 + skin * 0.03);
    // 땅에서 되비친 빛이 아래쪽 그늘을 데운다.
    const bounce = Math.max(0, ny) * (1 - sun) * 0.16;
    const tone = strand ? 1 + (strand.tone - 1) * hair : 1;
    const gleam = strand ? strand.gleam * hair * shine : 0;
    for (let c = 0; c < 3; c++) {
      const shade = SHADE[c]! + (SKIN_SHADE[c]! - SHADE[c]!) * skin;
      const light = (shade + (SUNLIT[c]! - shade) * sun) * tone + edge * edge * 0.16 * (1 - hair * 0.7) + bounce * BOUNCE[c]!;
      const shown = toScreen(light);
      multiply.data[i * 4 + c] = Math.min(255, shown * 255);
      add.data[i * 4 + c] = Math.min(255, (Math.max(0, shown - 1) * 0.7 + spec + rim * RIM[c]! + gleam * GLEAM[c]!) * 255);
    }
    multiply.data[i * 4 + 3] = 255;
    add.data[i * 4 + 3] = 255;
  }
  return [multiply, add].map(image => {
    const canvas = canvasOf(width, height);
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    return canvas;
  }) as [HTMLCanvasElement, HTMLCanvasElement];
};

/** 색에 빛을 입힌 새 그림을 준다. 넘긴 색 그림은 메모리를 돌려주려고 비운다 */
export const lightOnce = (paint: HTMLCanvasElement, relief: ICells<Float32Array>, options: ILightOptions) => {
  const image = canvasOf(paint.width, paint.height);
  const ctx = image.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const [multiply, add] = lightMapsOf(relief, options);
  // 반투명한 가장자리에 빛 그림의 흰색이 섞이면 밝은 테가 남아서, 겹쳐 그려 제 색으로 채워 둔다.
  for (let i = 0; i < 4; i++) ctx.drawImage(paint, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(multiply, 0, 0, image.width, image.height);
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(add, 0, 0, image.width, image.height);
  // 곱하고 더한 빛은 그림이 없는 자리에도 칠해져서 그림 모양대로 다시 잘라 낸다.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(paint, 0, 0);
  for (const each of [paint, multiply, add]) each.width = each.height = 0;
  return image;
};
