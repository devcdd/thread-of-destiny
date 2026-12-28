import { boxOf, pathOf, type IBox, type IInk, type TWarp } from "@/features/pet/ink";
import type { ISheet } from "./bake";
import { lineOf } from "./tint";

/** 얼굴은 크게 보이는 자리라서 점과 선만 있는 그림을 그대로 굽지 않고, 자리와 표정만 읽어 눈동자와 볼을 새로 칠한다 */

const INK = "#2d2b28";
const FACE_LINE = "#6d3533";
const BLUSH = "255, 122, 142";

/** 빛을 따로 받지 않는 납작한 텍스처. 높이는 얼굴 것을 같이 쓴다 */
const flatSheet = (box: IBox, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void): ISheet => {
  const own: IBox = { left: Math.floor(box.left - 3), top: Math.floor(box.top - 3), right: Math.ceil(box.right + 3), bottom: Math.ceil(box.bottom + 3) };
  const width = own.right - own.left;
  const height = own.bottom - own.top;
  const paint = document.createElement("canvas");
  paint.width = Math.round(width * ratio);
  paint.height = Math.round(height * ratio);
  const ctx = paint.getContext("2d")!;
  ctx.setTransform(paint.width / width, 0, 0, paint.height / height, 0, 0);
  ctx.translate(-own.left, -own.top);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw(ctx);
  return { box: own, paint, relief: { width: 1, height: 1, data: new Float32Array(4) }, soft: { width: 1, height: 1, data: new Uint8Array(1) } };
};

const oval = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, angle = 0) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
};

/** 눈동자 하나. 위는 짙고 아래로 갈수록 밝아지다가 바닥에 빛이 고인다 */
const drawPupil = (ctx: CanvasRenderingContext2D, pupil: IInk, isLashed: boolean) => {
  const { left, right, top, bottom } = boxOf([pupil]);
  const cx = (left + right) / 2;
  const isOpen = bottom - top > (right - left) * 0.8;
  // 반쯤 감은 눈은 눈꺼풀 선이 제자리에 있게 위쪽을 붙잡고 키운다.
  const cy = isOpen ? (top + bottom) / 2 : top;
  const [kx, ky] = isOpen ? [1.38, 1.7] : [1.38, 1.5];
  const grow: TWarp = (x, y, out) => {
    out.x = cx + (x - cx) * kx;
    out.y = cy + (y - cy) * ky;
  };
  const path = pathOf(pupil, grow);
  const rx = ((right - left) / 2) * kx;
  const ry = isOpen ? ((bottom - top) / 2) * ky : (bottom - top) * ky;
  const from = isOpen ? cy - ry : cy - ry * 0.5;
  const to = cy + ry;

  const iris = ctx.createLinearGradient(0, from, 0, to);
  iris.addColorStop(0, "#1c1012");
  iris.addColorStop(0.42, "#2f1a1a");
  iris.addColorStop(1, "#7d4a39");
  ctx.fillStyle = iris;
  ctx.fill(path);

  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const pool = ctx.createRadialGradient(cx, to - ry * 0.28, 0, cx, to - ry * 0.28, rx * 1.05);
  pool.addColorStop(0, "rgba(255, 190, 140, 0.85)");
  pool.addColorStop(0.55, "rgba(222, 130, 92, 0.42)");
  pool.addColorStop(1, "rgba(160, 84, 60, 0)");
  ctx.fillStyle = pool;
  ctx.fillRect(cx - rx, from, rx * 2, to - from);
  ctx.strokeStyle = "#1c1012";
  ctx.lineWidth = 1.3;
  ctx.stroke(path);
  ctx.fillStyle = "#ffffff";
  if (isOpen) {
    oval(ctx, cx - rx * 0.26, cy - ry * 0.4, rx * 0.36, ry * 0.27, -0.35);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    oval(ctx, cx + rx * 0.36, cy + ry * 0.36, rx * 0.15, ry * 0.12);
    ctx.fill();
  } else {
    oval(ctx, cx - rx * 0.3, cy + ry * 0.3, rx * 0.22, ry * 0.16);
    ctx.fill();
  }
  ctx.restore();

  if (!isLashed || !isOpen) return;
  // 바깥 눈꼬리로 살짝 빠지는 속눈썹 한 가닥
  const side = cx < 100 ? -1 : 1;
  ctx.strokeStyle = "#1c1012";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(cx - side * rx * 0.55, cy - ry * 0.86);
  ctx.quadraticCurveTo(cx + side * rx * 0.5, cy - ry * 1.16, cx + side * rx * 1.02, cy - ry * 0.42);
  ctx.lineTo(cx + side * (rx * 1.02 + 2.5), cy - ry * 0.62);
  ctx.stroke();
};

/** 옷 색으로 어깨선을 덮는 선처럼, 굴곡 없이 색만 칠하는 조각 */
export const plainSheet = (inks: IInk[], ratio: number) =>
  flatSheet(boxOf(inks), ratio, ctx => {
    for (const { stroke, width, cap, ...ink } of inks) {
      if (!stroke) continue;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = cap;
      ctx.stroke(pathOf({ stroke, width, cap, ...ink }));
    }
  });

export const eyeSheet = (inks: IInk[], ratio: number, isLashed: boolean) => {
  const box = boxOf(inks);
  return flatSheet({ left: box.left - 6, right: box.right + 6, top: box.top - 6, bottom: box.bottom + 6 }, ratio, ctx => {
    for (const ink of inks) if (ink.fill === INK) drawPupil(ctx, ink, isLashed);
  });
};

const drawBlush = (ctx: CanvasRenderingContext2D, ink: IInk, strength: number) => {
  const { left, right, top, bottom } = boxOf([ink]);
  const rx = ((right - left) / 2) * 1.5;
  const ry = ((bottom - top) / 2) * 1.6;
  ctx.save();
  ctx.translate((left + right) / 2, (top + bottom) / 2);
  ctx.scale(1, ry / rx);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  glow.addColorStop(0, `rgba(${BLUSH}, ${strength})`);
  glow.addColorStop(0.45, `rgba(${BLUSH}, ${strength * 0.62})`);
  glow.addColorStop(1, `rgba(${BLUSH}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
};

export const cheekSheet = (inks: IInk[], ratio: number) => {
  const box = boxOf(inks);
  return flatSheet({ left: box.left - 6, right: box.right + 6, top: box.top - 5, bottom: box.bottom + 5 }, ratio, ctx => {
    for (const ink of inks) drawBlush(ctx, ink, 0.62);
  });
};

const drawMouth = (ctx: CanvasRenderingContext2D, ink: IInk) => {
  const path = pathOf(ink);
  const { left, right, top, bottom } = boxOf([ink]);
  const inside = ctx.createLinearGradient(0, top, 0, bottom);
  inside.addColorStop(0, "#7e2734");
  inside.addColorStop(1, "#b23f48");
  ctx.fillStyle = inside;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = "#ff9c93";
  oval(ctx, (left + right) / 2, bottom - (bottom - top) * 0.12, (right - left) * 0.34, (bottom - top) * 0.36);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = FACE_LINE;
  ctx.lineWidth = 1.7;
  ctx.stroke(path);
};

/** 눈썹, 눈물, 입처럼 얼굴에 얹힌 선. 굵은 검은 선을 가는 밤색 선으로 바꾼다 */
export const faceSheet = (inks: IInk[], ratio: number) =>
  flatSheet(boxOf(inks), ratio, ctx => {
    for (const ink of inks) {
      const path = pathOf(ink);
      ctx.save();
      if (ink.fill && ink.part === "mouth" && ink.fill === "#e8695a") drawMouth(ctx, ink);
      else if (ink.fill && !ink.stroke && ink.fillOpacity < 0.9) drawBlush(ctx, ink, ink.fillOpacity);
      else {
        if (ink.fill) {
          ctx.globalAlpha = ink.fillOpacity;
          ctx.fillStyle = ink.fill;
          ctx.fill(path, ink.rule);
        }
        if (ink.stroke) {
          const isInk = ink.stroke === INK;
          ctx.globalAlpha = ink.strokeOpacity;
          ctx.strokeStyle = isInk ? (ink.fill ? lineOf(ink.fill) : FACE_LINE) : ink.stroke;
          ctx.lineWidth = ink.width * (isInk ? 0.68 : 0.85);
          ctx.lineCap = ink.cap;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    }
  });
