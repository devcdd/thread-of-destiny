import { boxOf, pathOf, type IBox, type IInk, type TWarp } from "@/features/pet/ink";
import type { ISheet } from "./bake";
import { lineOf } from "./tint";

/** 얼굴은 크게 보이는 자리라서 점과 선만 있는 그림을 그대로 굽지 않고, 자리와 표정만 읽어 눈동자와 볼을 새로 칠한다 */

const INK = "#2d2b28";
const FACE_LINE = "#4a2a2a";
const PUPIL = "#2a1a1c";
const TEAR_LINE = "#7cc0e8";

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

/** 눈동자를 키운 가로 반지름. 점 눈은 많이, 원래 큰 눈은 조금만 키워서 표정끼리 크기가 너무 벌어지지 않게 한다 */
const reachOf = (r: number) => 6.1 + (r - 4.8) * 0.9;

/** 눈동자 하나. 까만 눈에 반사광 하나만 찍는다. 홍채와 결까지 그리면 선 하나인 입과 그림체가 갈린다 */
const drawPupil = (ctx: CanvasRenderingContext2D, pupil: IInk, isLashed: boolean) => {
  const { left, right, top, bottom } = boxOf([pupil]);
  const cx = (left + right) / 2;
  const isOpen = bottom - top > (right - left) * 0.8;
  const r = (right - left) / 2;
  // 반쯤 감은 눈은 눈꺼풀 선이 제자리에 있게 위쪽을 붙잡고 키운다. 뜬 눈은 앞머리에 가리지 않게 조금 내린다.
  const base = isOpen ? (top + bottom) / 2 : top;
  const cy = isOpen ? base + 1.4 : top;
  const kx = isOpen ? reachOf(r) / r : 1.2;
  const ky = isOpen ? kx * 1.16 : 1.34;
  const grow: TWarp = (x, y, out) => {
    out.x = cx + (x - cx) * kx;
    out.y = cy + (y - base) * ky;
  };
  const rx = r * kx;
  const ry = isOpen ? ((bottom - top) / 2) * ky : (bottom - top) * ky;
  ctx.fillStyle = PUPIL;
  ctx.fill(pathOf(pupil, grow));
  ctx.fillStyle = "#ffffff";
  if (isOpen) oval(ctx, cx + rx * 0.26, cy - ry * 0.36, rx * 0.34, ry * 0.3);
  else oval(ctx, cx + rx * 0.26, cy + ry * 0.36, rx * 0.22, ry * 0.18);
  ctx.fill();
  if (!isOpen || !isLashed) return;

  // 속눈썹은 바깥 눈꼬리에 한 가닥만 단다. 위로 치켜들면 화난 눈썹처럼 보인다.
  const side = cx < 100 ? -1 : 1;
  ctx.strokeStyle = PUPIL;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(cx + side * rx * 0.8, cy - ry * 0.4);
  ctx.quadraticCurveTo(cx + side * rx * 1.15, cy - ry * 0.36, cx + side * rx * 1.42, cy - ry * 0.62);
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
  return flatSheet({ left: box.left - 11, right: box.right + 11, top: box.top - 11, bottom: box.bottom + 11 }, ratio, ctx => {
    for (const ink of inks) if (ink.fill === INK) drawPupil(ctx, ink, isLashed);
  });
};

const drawBlush = (ctx: CanvasRenderingContext2D, ink: IInk, strength: number) => {
  const { left, right, top, bottom } = boxOf([ink]);
  ctx.fillStyle = `rgba(255, 138, 150, ${strength})`;
  oval(ctx, (left + right) / 2, (top + bottom) / 2, ((right - left) / 2) * 1.05, ((bottom - top) / 2) * 1.05);
  ctx.fill();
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
  ctx.fillStyle = "#96323f";
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = "#ff9c93";
  oval(ctx, (left + right) / 2, bottom - (bottom - top) * 0.12, (right - left) * 0.34, (bottom - top) * 0.36);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = FACE_LINE;
  ctx.lineWidth = 2;
  ctx.stroke(path);
};

/** 눈썹, 눈물, 입처럼 얼굴에 얹힌 선. 굵은 검은 선을 가는 밤색 선으로 바꾼다 */
export const faceSheet = (inks: IInk[], ratio: number) =>
  flatSheet(boxOf(inks), ratio, ctx => {
    for (const ink of inks) {
      const path = pathOf(ink);
      ctx.save();
      // 눈동자를 키운 만큼 눈 밑에 고인 눈물도 내려야 눈을 가로지르지 않는다.
      if (ink.part === "eye" && ink.stroke === TEAR_LINE && !ink.fill) ctx.translate(0, 3);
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
          ctx.lineWidth = ink.width * (isInk ? (ink.part === "eye" ? 0.85 : 0.8) : 0.85);
          ctx.lineCap = ink.cap;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    }
  });
