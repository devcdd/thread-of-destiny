import { canvasOf } from "@/features/pet/gpu/lightOnce";
import type { IGlow, ISceneView } from "./venuePieces";

/**
 * 바깥 장소의 밤. 어두운 막을 덮으면 색이 회색으로 죽어서, 자리마다 받는 빛을 작은 판에 그려 장면에 곱한다.
 * 가로등과 창문 둘레에서는 나무와 집이 제 색으로 밝아진다
 */

type TPen = CanvasRenderingContext2D;

/** 빛은 번져 있어서 화면보다 이만큼 작은 판에 그려도 티가 나지 않는다 */
const SHRINK = 9;
/** 이 어둠에서 밤이 다 든 것으로 본다. meetStage가 바깥 장소에 주는 값이다 */
const FULL_DARK = 0.46;
/** 위에서부터 하늘, 먼 산과 나무 꼭대기, 발밑이 받는 달빛 */
const MOONLIGHT = [[214, 216, 255], [134, 146, 228], [62, 88, 178]] as const;
/** 하늘에서 발밑까지 빛이 바뀌는 높이의 범위 */
export const SKY_SPAN = [60, 620] as const;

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
  /** 등이 아니라 둘레를 고르게 밝히는 빛이라 굴곡을 따지지 않는다 */
  isSoft?: boolean;
}

/** 장면에 곱하는 빛. sky는 위에서부터 고르게 깔린 빛의 색이고 1이면 제 색 그대로다. GPU로 비추는 쪽(reliefLight)도 이 값으로 굴곡을 비춘다 */
export interface ISceneLight {
  sky: readonly (readonly [number, number, number])[];
  pools: IPool[];
}

const poolsOf = (glows: readonly IGlow[], { least, drop, spread, most }: { least: number; drop: number; spread: number; most: number }): IPool[] =>
  glows.filter(({ r }) => r > least).map(({ x, y, r, tint, strength, ground }) => ({ x, y: y + r * drop, r: r * spread, tint, strength: Math.min(most, strength), from: y, ground }));

/** 밤에 자리마다 받는 빛. face는 내 캐릭터의 얼굴 자리고, 그 둘레는 조금 밝다. moon은 구름에 가리지 않은 달의 자리고, water는 달빛이 비치는 물의 위아래 끝이다 */
export const nightLight = (darkness: number, face: { x: number; y: number }, glows: readonly IGlow[], moon?: { x: number; y: number; water?: readonly [top: number, bottom: number] }): ISceneLight => {
  const night = Math.min(1, darkness / FULL_DARK);
  const own = (x: number, y: number, r: number, tint: string, strength: number, squeeze?: number): IPool => ({ x, y, r, tint, strength, squeeze, from: y, isSoft: true });
  const [top, bottom] = moon?.water ?? [0, 0];
  return {
    sky: MOONLIGHT.map(color => color.map(each => 1 + (each / 255 - 1) * night) as [number, number, number]),
    pools: [
      own(face.x, face.y + 40, 380, "206, 164, 84", 0.74 * night),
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
      for (const { x, y, r, tint, strength, squeeze = 1 } of pools) {
        pen.save();
        pen.translate(x, y);
        pen.scale(squeeze, 1);
        shineOn(pen, 0, 0, r, tint, strength);
        pen.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sheet, view.left, view.top, width, height);
      ctx.restore();
    },
  };
};

/** 곱한 어둠과 비슷해 보이도록 덮는 막의 세기. 얼굴 둘레와 먼 자리다 */
export const VEIL = [0.2, 1.36] as const;

/** 캐릭터 앞에 따로 그린 그림을 어둡게 한다. 비어 있는 자리가 있는 canvas에는 곱할 수 없어서, 곱한 것과 비슷한 짙은 남색을 그림 위에만 덮는다 */
export const veilNight = (ctx: TPen, view: ISceneView, darkness: number, face: { x: number; y: number }) => {
  const dusk = ctx.createRadialGradient(face.x, face.y, 40, face.x, face.y, 420);
  dusk.addColorStop(0, `rgba(10, 16, 82, ${darkness * VEIL[0]})`);
  dusk.addColorStop(1, `rgba(10, 16, 82, ${darkness * VEIL[1]})`);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = dusk;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  ctx.restore();
};
