import type { ICells } from "./gl";
import { PROP_SHADE } from "./propLook";
import { rgbOf } from "./tint";

/**
 * 구운 그림(bake)에 WebGL 없이 그늘을 한 번 넣는다. 움직이지 않는 그림은 한 번 넣은 것을 그대로 찍으면 되어서,
 * 만나기의 배경과 가구, 아이콘이 GPU를 못 쓰는 기기에서도 GPU로 그린 것과 같은 그늘을 받는다. 캐릭터는 그늘을 그려 넣은 그림이라 넣지 않는다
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

/** 표시(stageMarks)처럼 볼록한 그림에 빛과 윤기를 비춘다 */
export const lightOnce = (paint: HTMLCanvasElement, relief: ICells<Float32Array>, options: ILightOptions) => blendLight(paint, ...lightMapsOf(relief, options));

/** 그늘의 경계를 재는 칸이 그림의 화소보다 이만큼 성기면 기울기를 두 배로 촘촘히 이어서 잰다 */
const COARSE = 1.6;

/** 해를 등진 면에만 경계가 또렷한 그늘 한 톤을 얹는다. 넘긴 그림에 바로 그린다 */
export const shadeOnce = (paint: HTMLCanvasElement, { width, height, data }: ICells<Float32Array>, { sunFrom: [lx, ly, lz] }: ILightOptions) => {
  const fine = paint.width / width > COARSE ? 2 : 1;
  const [columns, rows] = [width * fine, height * fine];
  const mask = new ImageData(columns, rows);
  const tone = rgbOf(PROP_SHADE.color).map(v => Math.round(v * 255));
  const facingOf = (sx: number, sy: number) => (-sx * lx - sy * ly + lz) / Math.hypot(sx, sy, 1);
  let isShaded = false;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const [right, below] = [x < width - 1 ? 4 : 0, y < height - 1 ? width * 4 : 0];
      const [ax, ay, bx, by, cx, cy] = [data[at]!, data[at + 1]!, data[at + right]!, data[at + right + 1]!, data[at + below]!, data[at + below + 1]!];
      if (ax === 0 && ay === 0 && bx === 0 && by === 0 && cx === 0 && cy === 0) continue;
      const here = facingOf(ax, ay);
      const steep = Math.max(0.04, (Math.abs(facingOf(bx, by) - here) + Math.abs(facingOf(cx, cy) - here)) / fine);
      const [dx, dy] = [data[at + right + below]!, data[at + right + below + 1]!];
      for (let row = 0; row < fine; row++)
        for (let column = 0; column < fine; column++) {
          const [u, v] = [column / fine, row / fine];
          const sx = (ax * (1 - u) + bx * u) * (1 - v) + (cx * (1 - u) + dx * u) * v;
          const sy = (ay * (1 - u) + by * u) * (1 - v) + (cy * (1 - u) + dy * u) * v;
          const dark = 0.5 + (PROP_SHADE.edge - facingOf(sx, sy)) / steep;
          if (dark <= 0) continue;
          const to = ((y * fine + row) * columns + x * fine + column) * 4;
          mask.data[to] = tone[0]!;
          mask.data[to + 1] = tone[1]!;
          mask.data[to + 2] = tone[2]!;
          mask.data[to + 3] = Math.round(Math.min(1, dark) * PROP_SHADE.amount * 255);
          isShaded = true;
        }
    }
  if (!isShaded) return;
  const sheet = canvasOf(columns, rows);
  sheet.getContext("2d")!.putImageData(mask, 0, 0);
  const ctx = paint.getContext("2d")!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-atop";
  ctx.imageSmoothingQuality = "high";
  // 두 배로 이은 칸은 원래 칸의 가운데에서 시작해서 반 칸 비껴 있다.
  const shift = fine === 2 ? (0.25 * paint.width) / width : 0;
  ctx.drawImage(sheet, shift, shift, paint.width, paint.height);
  ctx.restore();
  sheet.width = sheet.height = 0;
};
