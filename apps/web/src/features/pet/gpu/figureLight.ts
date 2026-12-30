import { SHADE_SUN, SHINE, SHINE_STRENGTH, TONES } from "./figureLook";
import type { ICells } from "./gl";
import { blendLight, canvasOf, smoothstep, toScreen, type TSunFrom } from "./lightOnce";

/** 멈춰 있는 캐릭터의 부위에 WebGL 없이 빛을 비춘다. 셈은 figureShaders와 같다 */

const SHADE = [0.6, 0.6, 0.8] as const;
/** 살갗의 그늘은 피가 비쳐 붉다 */
const SKIN_SHADE = [0.86, 0.63, 0.6] as const;
const SUNLIT = [1.07, 1.05, 1.02] as const;
const GLEAM = [0.3, 0.28, 0.27] as const;
/** 윤기의 가장자리가 풀리는 폭 */
const SOFT = 0.35;

const shineAt = (x: number, y: number) => {
  const radius = Math.hypot(x - SHINE.x, y - SHINE.y);
  if (Math.abs(radius - SHINE.radius) > SHINE.half + SOFT) return 0;
  const angle = Math.atan2(SHINE.y - y, x - SHINE.x);
  const away = Math.min(...SHINE.strokes.map(([middle, spread]) => Math.hypot(radius - SHINE.radius, Math.max(Math.abs(angle - middle) - spread, 0) * SHINE.radius)));
  return 1 - smoothstep(SHINE.half - SOFT, SHINE.half + SOFT, away);
};

interface IFigureLight {
  sunFrom: TSunFrom;
  /** 굴곡을 세우는 정도 */
  puff: number;
  hasShine: boolean;
  /** 그림이 놓인 왼쪽과 위, 폭. 윤기는 머리 가운데에서 잰 자리에 긋는다 */
  from: { left: number; top: number; width: number };
}

/** 색에 빛을 입힌 새 그림을 준다. 넘긴 색 그림은 메모리를 돌려주려고 비운다 */
export const lightFigure = (paint: HTMLCanvasElement, { width, height, data }: ICells<Float32Array>, { sunFrom, puff, hasShine, from }: IFigureLight) => {
  const multiply = new ImageData(width, height);
  const add = new ImageData(width, height);
  const cell = from.width / width;
  for (let i = 0; i < width * height; i++) {
    const skin = data[i * 4 + 2]!;
    const hair = data[i * 4 + 3]!;
    const sx = data[i * 4]! * puff;
    const sy = data[i * 4 + 1]! * puff;
    const facing = (-sx * sunFrom[0] - sy * sunFrom[1] + sunFrom[2]) / Math.hypot(sx, sy, 1);
    const onCloth = smoothstep(...TONES.cloth, facing);
    const sun = SHADE_SUN + (1 - SHADE_SUN) * (onCloth + (smoothstep(...TONES.skin, facing) - onCloth) * skin);
    const gleam = hasShine && hair > 0.01 ? shineAt(from.left + ((i % width) + 0.5) * cell, from.top + (Math.floor(i / width) + 0.5) * cell) * hair * SHINE_STRENGTH : 0;
    for (let c = 0; c < 3; c++) {
      const shade = SHADE[c]! + (SKIN_SHADE[c]! - SHADE[c]!) * skin;
      multiply.data[i * 4 + c] = Math.min(255, toScreen(shade + (SUNLIT[c]! - shade) * sun) * 255);
      add.data[i * 4 + c] = gleam * GLEAM[c]! * 255;
    }
    multiply.data[i * 4 + 3] = 255;
    add.data[i * 4 + 3] = 255;
  }
  const [many, more] = [multiply, add].map(image => {
    const canvas = canvasOf(width, height);
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    return canvas;
  });
  return blendLight(paint, many!, more!);
};
