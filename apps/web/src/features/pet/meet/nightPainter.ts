import { canvasOf, smoothstep } from "@/features/pet/gpu/lightOnce";
import type { IGlow, ISceneView } from "./venuePieces";

/**
 * 바깥 장소의 밤. 어두운 막을 덮으면 색이 회색으로 죽어서, 자리마다 받는 빛을 작은 판에 그려 장면에 곱한다.
 * 가로등과 창문 둘레에서는 나무와 집이 제 색으로 밝아진다
 */

type TPen = CanvasRenderingContext2D;

/** 빛은 화면보다 이만큼 작은 판에 그린다. 더 줄이면 불빛의 층이 뭉개진다 */
const SHRINK = 4;
/** 이 어둠에서 밤이 다 든 것으로 본다. meetStage가 바깥 장소에 주는 값이다 */
const FULL_DARK = 0.46;
/** 위에서부터 하늘, 먼 산과 나무 꼭대기, 발밑이 받는 달빛 */
const MOONLIGHT = [[216, 220, 242], [148, 159, 196], [103, 119, 157]] as const;
/** 하늘에서 발밑까지 빛이 바뀌는 높이의 범위 */
export const SKY_SPAN = [60, 620] as const;

/**
 * 등불은 밝기를 네제곱으로 합쳐 이 자리에서 끊어 두 층으로 밝힌다. 하나씩 끊으면 동그라미가 엇갈려 겹치고, 그냥 더하면 떨어진 등 사이가 목처럼 이어진다.
 * reliefLight의 셰이더도 이 값을 쓴다
 */
export const RINGS = [
  { from: 0.13, light: 0.17 },
  { from: 0.44, light: 0.3 },
] as const;
/** 층의 경계가 바뀌는 폭. 좁으면 등불이 오려 붙인 원처럼 보여서 경계를 조금 풀어 둔다 */
export const RING_EDGE = 0.1;
/** 기둥에 달린 등은 갓이 위를 가려서, 빛의 가운데보다 위는 이만큼 눌러 낮춘다. 누르지 않으면 하늘에 둥근 빛이 비친다 */
export const HOOD = 1.8;

/** 판에 더하는 불빛 하나. 가운데에서 멀어질수록 옅어져 r에서 사라진다 */
export interface IPool {
  x: number;
  y: number;
  r: number;
  tint: string;
  strength: number;
  /** 빛이 나오는 높이. 등은 아래를 비춰서 빛의 가운데(y)보다 위다 */
  from: number;
  /** 등이 선 자리의 깊이. 모르면 비운다 */
  ground?: number;
  /** 물에 비친 달빛처럼 옆으로 눌린 정도 */
  squeeze?: number;
  /** 바닥에 놓인 등의 빛이 바닥을 따라 눕느라 위아래로 눌린 정도. 비우면 동그랗다 */
  flat?: number;
  /** 등이 아니라 둘레를 고르게 밝히는 빛이라 굴곡을 따지지 않는다 */
  isSoft?: boolean;
}

/** 장면에 곱하는 빛. sky는 위에서부터 고르게 깔린 빛의 색이고 1이면 제 색 그대로다. GPU로 비추는 쪽(reliefLight)도 이 값으로 굴곡을 비춘다 */
export interface ISceneLight {
  sky: readonly (readonly [number, number, number])[];
  pools: IPool[];
}

/** 이보다 바닥에 가까이 놓인 등은 둘레의 바닥을 비춘다. 높이 걸린 등은 기둥과 나무까지 동그랗게 밝힌다 */
const LOW_LAMP = 90;
/** 바닥에 누운 빛의 세로 길이를 가로로 나눈 값. 걸어 다니는 바닥이 눌려 보이는 만큼이다 */
const LYING = 0.62;

const poolsOf = (glows: readonly IGlow[], { least, drop, spread, most }: { least: number; drop: number; spread: number; most: number }): IPool[] =>
  glows
    .filter(({ r }) => r > least)
    .map(({ x, y, r, tint, strength, ground }) => {
      const pool = { x, y: y + r * drop, r: r * spread, tint, strength: Math.min(most, strength), from: y, ground };
      return ground !== undefined && ground - y < LOW_LAMP ? { ...pool, y: ground, flat: LYING } : pool;
    });

/** 밤에 자리마다 받는 빛. face는 내 캐릭터의 얼굴 자리고, 그 둘레는 조금 밝다. moon은 구름에 가리지 않은 달의 자리고, water는 달빛이 비치는 물의 위아래 끝이다 */
export const nightLight = (darkness: number, face: { x: number; y: number }, glows: readonly IGlow[], moon?: { x: number; y: number; water?: readonly [top: number, bottom: number] }): ISceneLight => {
  const night = Math.min(1, darkness / FULL_DARK);
  const own = (x: number, y: number, r: number, tint: string, strength: number, squeeze?: number): IPool => ({ x, y, r, tint, strength, squeeze, from: y, isSoft: true });
  const [top, bottom] = moon?.water ?? [0, 0];
  return {
    sky: MOONLIGHT.map(color => color.map(each => 1 + (each / 255 - 1) * night) as [number, number, number]),
    pools: [
      own(face.x, face.y + 40, 380, "206, 176, 128", 0.34 * night),
      ...(moon ? [own(moon.x, moon.y, 170, "120, 112, 72", night)] : []),
      ...(moon?.water ? [own(moon.x, (top + bottom) / 2, (bottom - top) * 0.72, "206, 186, 104", night, 0.62)] : []),
      // 빛의 가운데를 조금 내려야 뒤의 먼 산보다 발밑이 밝다.
      ...poolsOf(glows, { least: 40, drop: 0.4, spread: 2.2, most: 0.9 }),
    ],
  };
};

/** 비 오는 낮에 자리마다 받는 빛. gloom은 구름을 지나온 빛의 색이고, 켜 둔 불 둘레만 제 색을 찾는다 */
export const gloomLight = (gloom: string, glows: readonly IGlow[]): ISceneLight => {
  const color = [1, 3, 5].map(at => parseInt(gloom.slice(at, at + 2), 16) / 255) as [number, number, number];
  return { sky: [color, color, color], pools: poolsOf(glows, { least: 24, drop: 0.1, spread: 1.5, most: 0.75 }) };
};

/** 칸마다 등불의 색과 밝기를 네제곱으로 합친다 */
export const sumPools = (sums: Float32Array, pools: readonly IPool[], view: ISceneView, columns: number, rows: number) => {
  sums.fill(0);
  const [across, down] = [(view.right - view.left) / columns, (view.bottom - view.top) / rows];
  for (const { x, y, r, tint, strength, ground, flat = 1 } of pools) {
    const isHooded = ground !== undefined && flat === 1;
    const [red = 0, green = 0, blue = 0] = tint.split(",").map(Number);
    const [cx, cy] = [x - view.left, y - view.top];
    for (let row = Math.max(0, Math.floor((cy - r * flat) / down)); row < Math.min(rows, (cy + r * flat) / down); row++) {
      const below = (row + 0.5) * down - cy;
      const high = ((isHooded && below < 0 ? below * HOOD : below) / flat) ** 2;
      for (let column = Math.max(0, Math.floor((cx - r) / across)); column < Math.min(columns, (cx + r) / across); column++) {
        const wide = (column + 0.5) * across - cx;
        const near = 1 - (wide * wide + high) / (r * r);
        if (near <= 0) continue;
        const squared = (near * near * strength) ** 2;
        const light = squared * squared;
        const at = (row * columns + column) * 4;
        sums[at]! += light * red;
        sums[at + 1]! += light * green;
        sums[at + 2]! += light * blue;
        sums[at + 3]! += light;
      }
    }
  }
};

/** 합친 빛을 층(RINGS)으로 끊어 화소에 적는다 */
export const cutRings = (data: Uint8ClampedArray, sums: Float32Array) => {
  data.fill(0);
  for (let at = 0; at < sums.length; at += 4) {
    const total = sums[at + 3]!;
    if (total === 0) continue;
    const level = Math.sqrt(Math.sqrt(total));
    if (level <= RINGS[0].from - RING_EDGE) continue;
    let light = 0;
    for (const ring of RINGS) light += ring.light * smoothstep(ring.from - RING_EDGE, ring.from + RING_EDGE, level);
    data[at] = (sums[at]! / total) * light;
    data[at + 1] = (sums[at + 1]! / total) * light;
    data[at + 2] = (sums[at + 2]! / total) * light;
    data[at + 3] = 255;
  }
};

/** 자리마다 받는 빛을 그려 장면에 곱하는 판 */
export const createNight = () => {
  let sheet: HTMLCanvasElement | undefined;

  const shineOn = (pen: TPen, x: number, y: number, r: number, tint: string, strength: number) => {
    const light = pen.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `rgba(${tint}, ${strength})`);
    light.addColorStop(0.35, `rgba(${tint}, ${strength * 0.62})`);
    light.addColorStop(0.7, `rgba(${tint}, ${strength * 0.18})`);
    light.addColorStop(1, `rgba(${tint}, 0)`);
    pen.fillStyle = light;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  };

  let lamps: HTMLCanvasElement | undefined;
  let sums = new Float32Array(0);
  let pixels: ImageData | undefined;
  /** 등불을 칸마다 더한 다음 층으로 끊어 그린 판. 칸이 3만 개라 프레임마다 배열을 새로 만들지 않는다 */
  const ringsOf = (pools: readonly IPool[], view: ISceneView, columns: number, rows: number) => {
    lamps ??= canvasOf(columns, rows);
    if (lamps.width !== columns || lamps.height !== rows) [lamps.width, lamps.height] = [columns, rows];
    const pen = lamps.getContext("2d")!;
    if (pixels?.width !== columns || pixels.height !== rows) {
      pixels = pen.createImageData(columns, rows);
      sums = new Float32Array(columns * rows * 4);
    }
    sumPools(sums, pools, view, columns, rows);
    cutRings(pixels.data, sums);
    pen.putImageData(pixels, 0, 0);
    return lamps;
  };

  return {
    /** 고르게 깔린 빛 위에 불빛을 더해서 장면에 곱한다 */
    cover(ctx: TPen, view: ISceneView, { sky, pools }: ISceneLight) {
      const [width, height] = [view.right - view.left, view.bottom - view.top];
      const [columns, rows] = [Math.ceil(width / SHRINK), Math.ceil(height / SHRINK)];
      sheet ??= canvasOf(columns, rows);
      if (sheet.width !== columns || sheet.height !== rows) [sheet.width, sheet.height] = [columns, rows];
      const pen = sheet.getContext("2d")!;
      pen.setTransform(columns / width, 0, 0, rows / height, (-view.left * columns) / width, (-view.top * rows) / height);
      pen.globalCompositeOperation = "source-over";
      const fill = pen.createLinearGradient(0, SKY_SPAN[0], 0, SKY_SPAN[1]);
      for (const [at, color] of sky.entries()) fill.addColorStop(at / (sky.length - 1), `rgb(${color.map(each => Math.round(each * 255)).join()})`);
      pen.fillStyle = fill;
      pen.fillRect(view.left, view.top, width, height);
      pen.globalCompositeOperation = "lighter";
      for (const { x, y, r, tint, strength, squeeze = 1, isSoft } of pools) {
        if (!isSoft) continue;
        pen.save();
        pen.translate(x, y);
        pen.scale(squeeze, 1);
        shineOn(pen, 0, 0, r, tint, strength);
        pen.restore();
      }
      const lit = pools.filter(({ isSoft }) => !isSoft);
      if (lit.length > 0) pen.drawImage(ringsOf(lit, view, columns, rows), view.left, view.top, width, height);
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sheet, view.left, view.top, width, height);
      ctx.restore();
    },
  };
};

/** 곱한 어둠과 비슷해 보이도록 덮는 막의 세기. 얼굴 둘레와 먼 자리다 */
export const VEIL = [0.2, 1.24] as const;
/** 덮는 막의 색. 캐릭터를 얹는 셰이더(meetGpu)도 쓴다 */
export const VEIL_COLOR = [26, 34, 58] as const;

/** 캐릭터 앞에 따로 그린 그림을 어둡게 한다. 비어 있는 자리가 있는 canvas에는 곱할 수 없어서, 곱한 것과 비슷한 짙은 남색을 그림 위에만 덮는다 */
export const veilNight = (ctx: TPen, view: ISceneView, darkness: number, face: { x: number; y: number }) => {
  const dusk = ctx.createRadialGradient(face.x, face.y, 40, face.x, face.y, 420);
  dusk.addColorStop(0, `rgba(${VEIL_COLOR.join()}, ${darkness * VEIL[0]})`);
  dusk.addColorStop(1, `rgba(${VEIL_COLOR.join()}, ${darkness * VEIL[1]})`);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = dusk;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  ctx.restore();
};
