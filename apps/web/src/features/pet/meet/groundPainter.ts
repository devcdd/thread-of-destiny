import { PROP_INK, PROP_LINE } from "@/features/pet/gpu/propLook";
import { rgbOf } from "@/features/pet/gpu/tint";
import type { TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import { canvasOf } from "./skyPainter";
import type { ISceneView } from "./venuePieces";

/**
 * 만나기 바깥 장소의 땅. 처음 그릴 때 한 장을 구워 두고 옆으로 이어 찍는다.
 * 비에 젖거나 눈이 쌓인 모습도 그때 같이 굽는다
 */

type TPen = CanvasRenderingContext2D;

/** 비나 눈이 땅과 물건에 남긴 모습 */
export type TSettled = "wet" | "snowy";

export const settledOf = (kind: TSky["kind"] | undefined): TSettled | undefined => (kind === "rain" ? "wet" : kind === "snow" ? "snowy" : undefined);

export type TSurface = "grass" | "sand" | "snow" | "stone" | "deck" | "flagstone" | "scallop";

/** 옆으로 이어 찍는 땅 한 장의 폭과, 화면 아래까지 덮는 끝 높이 */
const STRIP = { width: 1040, bottom: 1096, ratio: 1.75 };

interface IStrip {
  pen: TPen;
  random: () => number;
  top: number;
  /** 그 높이에서 사물이 보이는 크기. 지평선 가까이는 작고 발밑은 크다 */
  sizeAt: (y: number) => number;
}

/** 이어 붙인 자리가 보이지 않게, 옆 끝에 걸친 것은 맞은편에도 그린다 */
const wrapped = (x: number, reach: number, draw: (x: number) => void) => {
  draw(x);
  if (x < reach) draw(x + STRIP.width);
  else if (x > STRIP.width - reach) draw(x - STRIP.width);
};

/** 가까울수록 드물게, 멀수록 촘촘하게 흩뿌린다 */
const spreadOut = ({ random, top, sizeAt }: IStrip, count: number) =>
  Array.from({ length: count }, () => {
    const y = top + (STRIP.bottom - top) * random() ** 1.35;
    return { x: random() * STRIP.width, y, k: sizeAt(y), roll: random(), lean: random() - 0.5 };
  }).sort((a, b) => a.y - b.y);

/** 바탕과 한 톤 다른 납작한 얼룩 */
const mottle = (strip: IStrip, count: number, size: readonly [number, number], colors: readonly string[], alpha: number) => {
  const { pen, random } = strip;
  for (const { x, y, k, roll } of spreadOut(strip, count)) {
    const r = (size[0] + roll * (size[1] - size[0])) * k;
    pen.fillStyle = `rgba(${colors[Math.floor(random() * colors.length)]!}, ${alpha})`;
    wrapped(x, r * 1.4, px => pen.fill(blobPath(px, y, r, r * 0.2, roll)));
  }
};

/** 가까워질수록 넓어지는 줄. 폭을 정수로 나눠서 옆으로 이어 붙어도 어긋나지 않는다 */
const rowsOf = ({ top, sizeAt }: IStrip, height: number, width: number) => {
  const rows: { y: number; height: number; width: number; count: number }[] = [];
  for (let y = top; y < STRIP.bottom; ) {
    const k = sizeAt(y);
    const count = Math.max(1, Math.round(STRIP.width / (width * k)));
    rows.push({ y, height: height * k, width: STRIP.width / count, count });
    y += height * k;
  }
  return rows;
};

/** 돌과 널빤지의 이음매 */
const SEAM = `${PROP_INK}66`;

const PAINTERS: Record<TSurface, (strip: IStrip) => void> = {
  grass(strip) {
    const { pen } = strip;
    mottle(strip, 16, [60, 150], ["96, 140, 92", "232, 238, 176"], 0.15);
    pen.lineCap = "round";
    // 풀은 결을 채우지 않고 세 가닥씩 드문드문 긋는다.
    for (const { x, y, k, roll, lean } of spreadOut(strip, 150)) {
      pen.strokeStyle = "rgba(84, 118, 78, 0.55)";
      pen.lineWidth = 1.2 * k;
      wrapped(x, 12, px => {
        pen.beginPath();
        for (const side of [-1, 0, 1]) {
          pen.moveTo(px + side * 1.6 * k, y);
          pen.quadraticCurveTo(px + side * 2.4 * k, y - 4 * k, px + (side * 4.6 + lean * 3) * k, y - (side ? 6 + roll * 3 : 9 + roll * 4) * k);
        }
        pen.stroke();
      });
    }
    // 드문드문 핀 토끼풀. 멀리서는 흰 점으로만 보인다.
    for (const { x, y, k, roll } of spreadOut(strip, 46)) {
      pen.fillStyle = roll > 0.6 ? "#faf7ef" : roll > 0.3 ? "#f2e2a8" : "#f0cdd2";
      pen.beginPath();
      pen.arc(x, y - 5 * k, (1.5 + roll) * k, 0, Math.PI * 2);
      pen.fill();
    }
  },
  sand(strip) {
    const { pen } = strip;
    mottle(strip, 14, [60, 150], ["196, 160, 112", "255, 250, 232"], 0.16);
    for (const { x, y, k, roll } of spreadOut(strip, 240)) {
      pen.fillStyle = roll > 0.5 ? "rgba(150, 116, 82, 0.4)" : "rgba(255, 252, 240, 0.8)";
      pen.beginPath();
      pen.arc(x, y, (0.7 + roll * 0.7) * k, 0, Math.PI * 2);
      pen.fill();
    }
    pen.lineCap = "round";
    pen.strokeStyle = "rgba(160, 126, 90, 0.4)";
    for (const { x, y, k, roll } of spreadOut(strip, 54)) {
      const wide = (24 + roll * 60) * k;
      pen.lineWidth = 1.1 * k;
      wrapped(x, wide, px => {
        pen.beginPath();
        pen.moveTo(px - wide / 2, y);
        pen.quadraticCurveTo(px, y - 6 * k, px + wide / 2, y);
        pen.stroke();
      });
    }
  },
  snow(strip) {
    mottle(strip, 26, [50, 150], ["174, 186, 216", "255, 255, 255"], 0.26);
  },
  stone(strip) {
    const { pen, random } = strip;
    for (const [row, { y, height, width, count }] of rowsOf(strip, 27, 62).entries()) {
      const gap = Math.max(0.7, height * 0.055);
      for (let column = 0; column < count; column++) {
        const tone = random() > 0.5 ? `rgba(255, 252, 244, ${random() * 0.2})` : `rgba(104, 84, 92, ${random() * 0.1})`;
        wrapped((column + (row % 2) * 0.5) * width, width, x => {
          const slab = new Path2D();
          slab.roundRect(x + gap, y + gap, width - gap * 2, height - gap * 2, height * 0.2);
          pen.fillStyle = tone;
          pen.fill(slab);
          pen.lineWidth = Math.max(0.5, gap * 0.6);
          pen.strokeStyle = SEAM;
          pen.stroke(slab);
        });
      }
    }
  },
  scallop(strip) {
    const { pen, random } = strip;
    const tones = ["246, 226, 211", "247, 236, 219", "243, 217, 209"];
    for (const [row, { y, height, width, count }] of rowsOf(strip, 21, 58).entries()) {
      const line = Math.max(0.5, height * 0.045);
      for (let column = 0; column < count; column++) {
        const tone = tones[Math.floor(random() * tones.length)]!;
        const shade = random();
        wrapped((column + (row % 2) * 0.5) * width, width, x => {
          const fan = new Path2D();
          fan.ellipse(x, y + height * 1.7, width / 2, height * 1.7, 0, Math.PI, 0);
          fan.closePath();
          pen.fillStyle = `rgb(${tone})`;
          pen.fill(fan);
          pen.fillStyle = `rgba(170, 110, 96, ${shade * 0.07})`;
          pen.fill(fan);
          pen.lineWidth = line;
          pen.strokeStyle = SEAM;
          pen.stroke(fan);
        });
      }
    }
  },
  flagstone(strip) {
    const { pen, random } = strip;
    // 판석 사이의 이끼. 돌을 얹기 전에 깔아서 틈으로만 보인다.
    pen.fillStyle = "#a9bb92";
    pen.fillRect(0, strip.top, STRIP.width, STRIP.bottom - strip.top);
    const stones = ["214, 206, 192", "200, 194, 186", "222, 212, 194", "190, 188, 184"];
    for (const { y, height, width, count } of rowsOf(strip, 44, 92)) {
      const shift = random() * width;
      // 옆 돌과 맞닿는 자리를 함께 써서 틈의 폭이 고르다.
      const seams = Array.from({ length: count }, () => [random() - 0.5, random() - 0.5, random() - 0.5] as const);
      for (let column = 0; column < count; column++) {
        const [left, right] = [seams[column]!, seams[(column + 1) % count]!];
        const tone = stones[Math.floor(random() * stones.length)]!;
        const rise = random() * 0.12;
        wrapped((shift + column * width) % STRIP.width, width * 1.4, x => {
          const gap = height * 0.09;
          const corners = [
            [x + left[0] * width * 0.3 + gap, y + gap * (0.4 + rise * 4)],
            [x + width * 0.5, y + gap * (0.2 + (0.12 - rise) * 6)],
            [x + width + right[0] * width * 0.3 - gap, y + gap * (0.4 + rise * 4)],
            [x + width + right[1] * width * 0.24 - gap * 0.6, y + height * 0.5],
            [x + width + right[2] * width * 0.3 - gap, y + height - gap],
            [x + width * 0.5, y + height - gap * 0.5],
            [x + left[2] * width * 0.3 + gap, y + height - gap],
            [x + left[1] * width * 0.24 + gap * 0.6, y + height * 0.5],
          ] as const;
          const slab = new Path2D();
          corners.forEach(([cx, cy], index) => {
            const [nx, ny] = corners[(index + 1) % corners.length]!;
            if (index === 0) slab.moveTo((corners.at(-1)![0] + cx) / 2, (corners.at(-1)![1] + cy) / 2);
            slab.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
          });
          slab.closePath();
          pen.fillStyle = `rgb(${tone})`;
          pen.fill(slab);
          pen.lineWidth = Math.max(0.5, height * 0.022);
          pen.strokeStyle = SEAM;
          pen.stroke(slab);
        });
      }
    }
    pen.lineCap = "round";
    for (const { x, y, k, roll, lean } of spreadOut(strip, 90)) {
      pen.strokeStyle = roll > 0.5 ? "rgba(140, 166, 104, 0.9)" : "rgba(104, 134, 92, 0.9)";
      pen.lineWidth = 1.3 * k;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + lean * 7 * k, y - (3 + roll * 5) * k);
      pen.stroke();
    }
  },
  deck(strip) {
    const { pen, random } = strip;
    pen.lineCap = "round";
    for (const { y, height, width, count } of rowsOf(strip, 34, 330)) {
      const shift = random() * width;
      const line = Math.max(0.5, height * 0.03);
      pen.strokeStyle = pen.fillStyle = SEAM;
      pen.fillRect(0, y, STRIP.width, line);
      for (let column = 0; column < count; column++) {
        const tone = random() > 0.5 ? `rgba(255, 240, 214, ${random() * 0.2})` : `rgba(112, 78, 56, ${random() * 0.12})`;
        const grains = Array.from({ length: 2 }, () => [0.1 + random() * 0.6, 0.24 + random() * 0.56, 0.1 + random() * 0.16] as const);
        wrapped((shift + column * width) % STRIP.width, width, x => {
          pen.fillStyle = tone;
          pen.fillRect(x, y + line, width, height - line);
          pen.fillStyle = SEAM;
          pen.fillRect(x - line / 2, y, line, height);
          pen.lineWidth = line * 0.7;
          for (const [from, at, long] of grains) {
            pen.beginPath();
            pen.moveTo(x + width * from, y + height * at);
            pen.lineTo(x + width * (from + long), y + height * at);
            pen.stroke();
          }
          for (const side of [-1, 1])
            for (const at of [0.3, 0.76]) {
              pen.beginPath();
              pen.ellipse(x + side * height * 0.24, y + height * at, height * 0.045, height * 0.034, 0, 0, Math.PI * 2);
              pen.fill();
            }
        });
      }
    }
  },
};

/** 둘레가 고르지 않은 납작한 덩이. 웅덩이와 눈밭의 모양이다 */
const blobPath = (x: number, y: number, rx: number, ry: number, turn: number) => {
  const path = new Path2D();
  const STEPS = 30;
  for (let i = 0; i < STEPS; i++) {
    const angle = (i / STEPS) * Math.PI * 2;
    const reach = 1 + 0.14 * Math.sin(angle * 2 + turn * 9) + 0.1 * Math.sin(angle * 3 + turn * 23) + 0.05 * Math.sin(angle * 5 + turn * 41);
    const [px, py] = [x + Math.cos(angle) * rx * reach, y + Math.sin(angle) * ry * reach];
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  return path;
};

/** 빗물이 고이지 않고 스며드는 땅 */
const SOAKS_IN: Partial<Record<TSurface, boolean>> = { sand: true, snow: true };

/** 비에 젖은 땅. 스며들지 않는 바닥에는 하늘이 비치는 웅덩이가 고인다 */
const soak = (strip: IStrip, surface: TSurface) => {
  const { pen, random, top, sizeAt } = strip;
  pen.fillStyle = "rgba(44, 54, 92, 0.16)";
  pen.fillRect(0, top, STRIP.width, STRIP.bottom - top);
  if (SOAKS_IN[surface]) return;
  const isGrass = surface === "grass";
  const pools: { x: number; y: number; reach: number }[] = [];
  for (let tries = 0; pools.length < (isGrass ? 7 : 13) && tries < 300; tries++) {
    const y = top + 44 + (STRIP.bottom - top - 60) * random();
    const reach = (40 + random() * 66) * sizeAt(y);
    const x = random() * STRIP.width;
    if (pools.every(pool => Math.hypot(pool.x - x, (pool.y - y) * 2.6) > pool.reach + reach + 40)) pools.push({ x, y, reach });
  }
  for (const { x, y, reach } of pools) {
    const k = sizeAt(y);
    const tall = reach * 0.3;
    const turn = random();
    wrapped(x, reach * 1.4, px => {
      // 물이 스민 둘레
      pen.fillStyle = "rgba(60, 62, 92, 0.16)";
      pen.fill(blobPath(px, y, reach * 1.1, tall * 1.16, turn));
      const pool = blobPath(px, y, reach, tall, turn);
      pen.fillStyle = "#b9c8d8";
      pen.fill(pool);
      pen.save();
      pen.clip(pool);
      pen.fillStyle = "#96a8c0";
      pen.fillRect(px - reach * 1.4, y - tall * 1.5, reach * 2.8, tall * 0.95);
      // 물에 비친 구름
      pen.fillStyle = "#dde5ec";
      pen.fill(blobPath(px + reach * (-0.2 + turn * 0.4), y + tall * 0.34, reach * 0.34, tall * 0.2, turn));
      pen.restore();
      pen.lineWidth = PROP_LINE * k;
      pen.strokeStyle = PROP_INK;
      pen.globalAlpha = 0.6;
      pen.stroke(pool);
      pen.globalAlpha = 1;
    });
  }
};

/** 눈이 쌓인 땅. 덩이의 그늘을 먼저 모두 깔고 흰 면을 얹어서, 겹친 덩이가 한 장의 눈밭으로 이어지고 바깥 가장자리에만 두께가 보인다 */
const coverWithSnow = (strip: IStrip, surface: TSurface) => {
  const { pen } = strip;
  const drifts = spreadOut(strip, surface === "grass" ? 190 : 130).map(({ x, y, k, roll, lean }) => ({ x, y, k, turn: roll, reach: (46 + roll * 92) * k, tall: (15 + (lean + 0.5) * 16) * k }));
  for (const [drop, color] of [[3, "#c3cbe0"], [0, "#f7f6f6"]] as const) {
    pen.fillStyle = color;
    for (const { x, y, k, turn, reach, tall } of drifts) wrapped(x, reach * 1.4, px => pen.fill(blobPath(px, y + drop * k, reach, tall, turn)));
  }
  if (surface !== "grass") return;
  // 눈 위로 삐져나온 풀
  pen.lineCap = "round";
  for (const { x, y, k, roll, lean } of spreadOut(strip, 90)) {
    pen.strokeStyle = "rgba(104, 136, 104, 0.8)";
    pen.lineWidth = (1 + roll * 0.7) * k;
    for (const side of [-1, 0.2, 1]) {
      pen.beginPath();
      pen.moveTo(x + side * k, y);
      pen.quadraticCurveTo(x + side * 1.6 * k, y - 4 * k, x + (side * 3.4 + lean * 4) * k, y - (6 + roll * 5) * k);
      pen.stroke();
    }
  }
};

export interface IGround {
  draw: (ctx: TPen, view: ISceneView) => void;
  release: () => void;
}

/** 먼 데부터 땅의 색이 한 톤씩 바뀌는 자리 */
const BANDS = [0, 0.07, 0.2, 0.44] as const;
const mixed = (from: string, to: string, share: number) => {
  const end = rgbOf(to);
  return `rgb(${rgbOf(from).map((v, i) => Math.round((v + (end[i]! - v) * share) * 255)).join()})`;
};

/** 땅 한 장을 굽는다. 멀리는 결이 잘고 옅고, 발밑은 크고 또렷하다. 옆으로 이어 찍어서 넓은 장소도 한 장이면 된다 */
export const createGround = (surface: TSurface, [far, near]: readonly [string, string], top: number, settled?: TSettled): IGround => {
  let image: HTMLCanvasElement | undefined;
  const height = STRIP.bottom - top;
  const bake = () => {
    const canvas = canvasOf(STRIP.width * STRIP.ratio, height * STRIP.ratio);
    const pen = canvas.getContext("2d")!;
    pen.setTransform(canvas.width / STRIP.width, 0, 0, canvas.height / height, 0, 0);
    pen.translate(0, -top);
    for (const [index, at] of BANDS.entries()) {
      pen.fillStyle = mixed(far, near, index / (BANDS.length - 1));
      pen.beginPath();
      pen.moveTo(0, STRIP.bottom);
      for (let x = 0; x <= STRIP.width; x += 20) pen.lineTo(x, top + height * at + (index ? Math.sin((x / STRIP.width) * Math.PI * 2 * (index + 1)) * 5 * index : 0));
      pen.lineTo(STRIP.width, STRIP.bottom);
      pen.fill();
    }
    const strip: IStrip = { pen, random: seeded(surface.length * 13 + 7), top, sizeAt: y => 0.3 + 0.95 * Math.min(1, Math.max(0, (y - top) / 480)) };
    PAINTERS[surface](strip);
    if (settled === "wet") soak(strip, surface);
    if (settled === "snowy" && surface !== "snow") coverWithSnow(strip, surface);
    return canvas;
  };
  return {
    draw(ctx, view) {
      image ??= bake();
      for (let x = Math.floor(view.left / STRIP.width) * STRIP.width; x < view.right; x += STRIP.width) ctx.drawImage(image, x, top, STRIP.width + 0.6, height);
      if (view.bottom <= STRIP.bottom) return;
      ctx.fillStyle = near;
      ctx.fillRect(view.left, STRIP.bottom - 1, view.right - view.left, view.bottom - STRIP.bottom + 3);
    },
    release() {
      if (image) image.width = image.height = 0;
      image = undefined;
    },
  };
};
