import type { ICells } from "./gl";

/**
 * 구운 그림(bake)에 WebGL 없이 빛을 한 번 비춘다. 움직이지 않는 그림은 한 번 비춘 것을 그대로 찍으면 되어서,
 * 만나기의 배경과 가구, 아이콘이 GPU를 못 쓰는 기기에서도 입체로 보인다. 캐릭터는 그늘을 그려 넣은 그림이라 비추지 않는다
 */

export type TSunFrom = readonly [number, number, number];
type TColor = readonly [number, number, number];

const SHADE: TColor = [0.6, 0.6, 0.8];
const SUNLIT: TColor = [1.1, 1.07, 0.99];

export const smoothstep = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 빛의 밝기는 2를 넘지 않는다. 화소마다 거듭제곱을 하면 큰 그림을 굽는 동안 화면이 멈춰서 표로 찾는다 */
const SCREEN_STEPS = 2048;
const SCREEN = Float32Array.from({ length: SCREEN_STEPS * 2 + 1 }, (_, i) => (i / SCREEN_STEPS) ** (1 / 2.2));
/** 빛은 선형으로 셈하고 그림에는 화면 색으로 곱한다 */
export const toScreen = (v: number) => SCREEN[Math.min(SCREEN_STEPS * 2, Math.max(0, Math.round(v * SCREEN_STEPS)))]!;
const BOUNCE: TColor = [1, 0.86, 0.6];
const RIM: TColor = [0.1, 0.13, 0.18];

export const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
};

interface ILightOptions {
  sunFrom: TSunFrom;
}

/** 굴곡을 세우는 정도 */
const PUFF = 0.92;

/** 기울기마다 받는 빛. 곱할 몫과 더할 몫을 따로 담는다 */
const lightMapsOf = ({ width, height, data }: ICells<Float32Array>, { sunFrom }: ILightOptions) => {
  const multiply = new ImageData(width, height);
  const add = new ImageData(width, height);
  const side = Math.sign(sunFrom[0]) || 1;
  const many = new Uint32Array(multiply.data.buffer);
  const more = new Uint32Array(add.data.buffer);
  /** 굴곡이 없는 화소를 처음 비춘 자리. 큰 그림은 절반 넘게 비어 있어서 그 값을 옮겨 적는다 */
  let level = -1;
  for (let i = 0; i < width * height; i++) {
    const isLevel = data[i * 4] === 0 && data[i * 4 + 1] === 0;
    if (isLevel && level >= 0) {
      many[i] = many[level]!;
      more[i] = more[level]!;
      continue;
    }
    if (isLevel) level = i;
    const sx = data[i * 4]! * PUFF;
    const sy = data[i * 4 + 1]! * PUFF;
    const size = Math.hypot(sx, sy, 1);
    const nx = -sx / size;
    const ny = -sy / size;
    const nz = 1 / size;
    const sun = smoothstep(-0.35, 0.86, nx * sunFrom[0] + ny * sunFrom[1] + nz * sunFrom[2]);
    const edge = 1 - nz;
    // 뒤에서 넘어온 하늘빛이 해의 반대쪽 테두리에 맺힌다.
    const rim = smoothstep(0.3, 0.85, edge) * smoothstep(0.1, 0.9, nx * -side * 0.78 + ny * -0.62);
    const spec = Math.max(0, nx * side * 0.254 + ny * -0.343 + nz * 0.904) ** 38 * 0.05;
    // 땅에서 되비친 빛이 아래쪽 그늘을 데운다.
    const bounce = Math.max(0, ny) * (1 - sun) * 0.16;
    for (let c = 0; c < 3; c++) {
      const light = SHADE[c]! + (SUNLIT[c]! - SHADE[c]!) * sun + edge * edge * 0.16 + bounce * BOUNCE[c]!;
      const shown = toScreen(light);
      multiply.data[i * 4 + c] = Math.min(255, shown * 255);
      add.data[i * 4 + c] = Math.min(255, (Math.max(0, shown - 1) * 0.7 + spec + rim * RIM[c]!) * 255);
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

/** 색에 빛을 곱하고 더한 새 그림을 준다. 넘긴 그림은 모두 메모리를 돌려주려고 비운다 */
export const blendLight = (paint: HTMLCanvasElement, multiply: HTMLCanvasElement, add: HTMLCanvasElement) => {
  const image = canvasOf(paint.width, paint.height);
  const ctx = image.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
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

export const lightOnce = (paint: HTMLCanvasElement, relief: ICells<Float32Array>, options: ILightOptions) => blendLight(paint, ...lightMapsOf(relief, options));
