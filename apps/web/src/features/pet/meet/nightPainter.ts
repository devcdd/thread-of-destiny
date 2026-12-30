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
const MOONLIGHT = [[0, 214, 216, 255], [0.5, 134, 146, 228], [1, 62, 88, 178]] as const;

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

  /** 고르게 깔린 빛(fill) 위에 불빛을 더해서 장면에 곱한다 */
  const multiply = (ctx: TPen, view: ISceneView, fill: (pen: TPen) => string | CanvasGradient, addLights: (pen: TPen) => void) => {
    const [width, height] = [view.right - view.left, view.bottom - view.top];
    const [columns, rows] = [Math.ceil(width / SHRINK), Math.ceil(height / SHRINK)];
    sheet ??= canvasOf(columns, rows);
    if (sheet.width !== columns || sheet.height !== rows) [sheet.width, sheet.height] = [columns, rows];
    const pen = sheet.getContext("2d")!;
    pen.setTransform(columns / width, 0, 0, rows / height, (-view.left * columns) / width, (-view.top * rows) / height);
    pen.globalCompositeOperation = "source-over";
    pen.fillStyle = fill(pen);
    pen.fillRect(view.left, view.top, width, height);
    pen.globalCompositeOperation = "lighter";
    addLights(pen);
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sheet, view.left, view.top, width, height);
    ctx.restore();
  };

  return {
    /** face는 내 캐릭터의 얼굴 자리고, 그 둘레는 조금 밝다. moon은 구름에 가리지 않은 달의 자리고, water는 달빛이 비치는 물의 위아래 끝이다 */
    cover(ctx: TPen, view: ISceneView, darkness: number, face: { x: number; y: number }, glows: readonly IGlow[], moon?: { x: number; y: number; water?: readonly [top: number, bottom: number] }) {
      const night = Math.min(1, darkness / FULL_DARK);
      multiply(
        ctx,
        view,
        pen => {
          const sky = pen.createLinearGradient(0, 60, 0, 620);
          for (const [at, ...color] of MOONLIGHT) sky.addColorStop(at, `rgb(${color.map(each => Math.round(255 + (each - 255) * night)).join()})`);
          return sky;
        },
        pen => {
          shineOn(pen, face.x, face.y + 40, 380, "206, 164, 84", 0.74 * night);
          if (moon) shineOn(pen, moon.x, moon.y, 170, "120, 112, 72", night);
          if (moon?.water) {
            const [top, bottom] = moon.water;
            pen.save();
            pen.translate(moon.x, (top + bottom) / 2);
            pen.scale(0.62, 1);
            shineOn(pen, 0, 0, (bottom - top) * 0.72, "206, 186, 104", night);
            pen.restore();
          }
          // 등은 아래를 비춘다. 빛의 가운데를 조금 내려야 뒤의 먼 산보다 발밑이 밝다.
          for (const { x, y, r, tint, strength } of glows) if (r > 40) shineOn(pen, x, y + r * 0.4, r * 2.2, tint, Math.min(0.9, strength));
        },
      );
    },
    /** 비 오는 낮. gloom은 구름을 지나온 빛의 색이고, 켜 둔 불 둘레만 제 색을 찾는다 */
    soak(ctx: TPen, view: ISceneView, gloom: string, glows: readonly IGlow[]) {
      multiply(
        ctx,
        view,
        () => gloom,
        pen => {
          for (const { x, y, r, tint, strength } of glows) if (r > 24) shineOn(pen, x, y + r * 0.1, r * 1.5, tint, Math.min(0.75, strength));
        },
      );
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
