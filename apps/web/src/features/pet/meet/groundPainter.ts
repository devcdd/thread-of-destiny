import type { TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import { canvasOf, fillWith } from "./skyPainter";
import type { ISceneView } from "./venuePieces";

/**
 * 만나기 바깥 장소의 땅. 풀과 돌처럼 결이 촘촘해서 처음 그릴 때 한 장을 구워 두고 옆으로 이어 찍는다.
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

const mottle = (strip: IStrip, count: number, size: readonly [number, number], colors: readonly string[], alpha: number) => {
  const { pen, random } = strip;
  for (const { x, y, k, roll } of spreadOut(strip, count)) {
    const r = (size[0] + roll * (size[1] - size[0])) * k;
    const color = colors[Math.floor(random() * colors.length)]!;
    wrapped(x, r, px => {
      pen.save();
      pen.translate(px, y);
      pen.scale(1, 0.36);
      pen.fillStyle = fillWith(pen.createRadialGradient(0, 0, 0, 0, 0, r), [[0, `rgba(${color}, ${alpha})`], [1, `rgba(${color}, 0)`]]);
      pen.fillRect(-r, -r, r * 2, r * 2);
      pen.restore();
    });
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

const PAINTERS: Record<TSurface, (strip: IStrip) => void> = {
  grass(strip) {
    const { pen } = strip;
    mottle(strip, 80, [50, 150], ["44, 128, 78", "222, 240, 128", "74, 160, 88"], 0.24);
    pen.lineCap = "round";
    for (const { x, y, k, roll, lean } of spreadOut(strip, 5200)) {
      const tall = (4 + roll * 9) * k;
      pen.strokeStyle = roll > 0.7 ? "rgba(230, 246, 150, 0.62)" : roll > 0.36 ? "rgba(74, 156, 84, 0.46)" : "rgba(36, 112, 74, 0.38)";
      pen.lineWidth = (0.9 + roll * 0.9) * k;
      wrapped(x, 12, px => {
        pen.beginPath();
        pen.moveTo(px, y);
        pen.quadraticCurveTo(px + lean * 2 * k, y - tall * 0.6, px + lean * 9 * k, y - tall);
        pen.stroke();
      });
    }
    // 드문드문 핀 토끼풀. 멀리서는 흰 점으로만 보인다.
    for (const { x, y, k, roll } of spreadOut(strip, 150)) {
      pen.fillStyle = roll > 0.6 ? "rgba(255, 255, 255, 0.9)" : roll > 0.3 ? "rgba(255, 238, 150, 0.9)" : "rgba(255, 206, 220, 0.9)";
      pen.beginPath();
      pen.arc(x, y - 5 * k, (1.1 + roll) * k, 0, Math.PI * 2);
      pen.fill();
    }
  },
  sand(strip) {
    const { pen } = strip;
    mottle(strip, 60, [50, 150], ["206, 156, 92", "255, 248, 220"], 0.2);
    for (const { x, y, k, roll } of spreadOut(strip, 6400)) {
      pen.fillStyle = roll > 0.5 ? "rgba(152, 106, 58, 0.32)" : "rgba(255, 253, 236, 0.66)";
      pen.fillRect(x, y, (0.6 + roll) * k * 1.4, (0.6 + roll * 0.6) * k);
    }
    pen.lineCap = "round";
    for (const { x, y, k, roll } of spreadOut(strip, 120)) {
      const wide = (24 + roll * 70) * k;
      wrapped(x, wide, px => {
        for (const [dy, color] of [[0, "rgba(168, 120, 68, 0.22)"], [2, "rgba(255, 251, 230, 0.5)"]] as const) {
          pen.strokeStyle = color;
          pen.lineWidth = (1.2 + roll) * k;
          pen.beginPath();
          pen.moveTo(px - wide / 2, y + dy * k);
          pen.quadraticCurveTo(px, y + (dy - 6) * k, px + wide / 2, y + dy * k);
          pen.stroke();
        }
      });
    }
  },
  snow(strip) {
    const { pen } = strip;
    mottle(strip, 90, [40, 150], ["132, 160, 218", "255, 255, 255", "255, 255, 255"], 0.28);
    for (const { x, y, k, roll } of spreadOut(strip, 900)) {
      pen.fillStyle = roll > 0.4 ? "rgba(255, 255, 255, 0.95)" : "rgba(140, 170, 224, 0.42)";
      pen.beginPath();
      pen.ellipse(x, y, (0.6 + roll) * k, (0.4 + roll * 0.7) * k, 0, 0, Math.PI * 2);
      pen.fill();
    }
  },
  stone(strip) {
    const { pen, random } = strip;
    for (const [row, { y, height, width, count }] of rowsOf(strip, 27, 62).entries()) {
      const gap = Math.max(0.7, height * 0.055);
      for (let column = 0; column < count; column++) {
        const tone = random() > 0.5 ? `rgba(255, 252, 244, ${random() * 0.26})` : `rgba(104, 84, 92, ${random() * 0.15})`;
        wrapped((column + (row % 2) * 0.5) * width, width, x => {
          const slab = new Path2D();
          slab.roundRect(x + gap, y + gap, width - gap * 2, height - gap * 2, height * 0.2);
          pen.fillStyle = tone;
          pen.fill(slab);
          // 볕이 닿는 위 모서리와 그늘진 아래 모서리
          pen.lineWidth = gap;
          pen.strokeStyle = "rgba(96, 74, 84, 0.24)";
          pen.stroke(slab);
          pen.strokeStyle = "rgba(255, 255, 255, 0.3)";
          pen.beginPath();
          pen.moveTo(x + gap + height * 0.2, y + gap * 2);
          pen.lineTo(x + width - gap - height * 0.2, y + gap * 2);
          pen.stroke();
        });
      }
    }
    mottle(strip, 60, [40, 130], ["88, 72, 96", "255, 250, 232"], 0.15);
  },
  scallop(strip) {
    const { pen, random } = strip;
    const tones = ["255, 229, 212", "255, 241, 220", "255, 219, 212"];
    for (const [row, { y, height, width, count }] of rowsOf(strip, 21, 58).entries()) {
      const line = Math.max(0.7, height * 0.07);
      for (let column = 0; column < count; column++) {
        const tone = tones[Math.floor(random() * tones.length)]!;
        const shade = random();
        wrapped((column + (row % 2) * 0.5) * width, width, x => {
          const fan = new Path2D();
          fan.ellipse(x, y + height * 1.7, width / 2, height * 1.7, 0, Math.PI, 0);
          fan.closePath();
          pen.fillStyle = `rgb(${tone})`;
          pen.fill(fan);
          pen.fillStyle = `rgba(170, 110, 96, ${0.03 + shade * 0.07})`;
          pen.fill(fan);
          pen.lineWidth = line;
          pen.strokeStyle = "rgba(156, 98, 92, 0.26)";
          pen.stroke(fan);
          pen.strokeStyle = "rgba(255, 255, 255, 0.55)";
          pen.beginPath();
          pen.ellipse(x, y + height * 1.7 + line * 1.4, width / 2 - line * 1.4, height * 1.7 - line * 0.6, 0, Math.PI * 1.12, Math.PI * 1.88);
          pen.stroke();
        });
      }
    }
    mottle(strip, 60, [40, 130], ["128, 84, 110", "255, 252, 238"], 0.13);
  },
  flagstone(strip) {
    const { pen, random } = strip;
    // 판석 사이의 이끼. 돌을 얹기 전에 깔아서 틈으로만 보인다.
    mottle(strip, 160, [20, 70], ["94, 138, 78", "150, 182, 96"], 0.4);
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
          pen.save();
          pen.translate(0, height * 0.07);
          pen.fillStyle = "rgba(70, 82, 58, 0.5)";
          pen.fill(slab);
          pen.restore();
          pen.fillStyle = fillWith(pen.createLinearGradient(0, y, 0, y + height), [[0, `rgb(${tone})`], [1, `rgba(${tone}, 0.86)`]]);
          pen.fill(slab);
          pen.save();
          pen.clip(slab);
          pen.lineWidth = height * 0.09;
          pen.strokeStyle = "rgba(255, 252, 240, 0.6)";
          pen.translate(0, height * 0.03);
          pen.stroke(slab);
          pen.restore();
          pen.lineWidth = Math.max(0.6, height * 0.025);
          pen.strokeStyle = "rgba(84, 78, 74, 0.34)";
          pen.stroke(slab);
        });
      }
    }
    pen.lineCap = "round";
    for (const { x, y, k, roll, lean } of spreadOut(strip, 420)) {
      pen.strokeStyle = roll > 0.5 ? "rgba(150, 190, 92, 0.7)" : "rgba(92, 142, 78, 0.6)";
      pen.lineWidth = 1.3 * k;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + lean * 7 * k, y - (3 + roll * 5) * k);
      pen.stroke();
    }
    mottle(strip, 50, [40, 120], ["70, 80, 70", "255, 250, 226"], 0.14);
  },
  deck(strip) {
    const { pen, random } = strip;
    pen.lineCap = "round";
    for (const { y, height, width, count } of rowsOf(strip, 34, 330)) {
      pen.fillStyle = random() > 0.5 ? `rgba(255, 236, 204, ${random() * 0.22})` : `rgba(96, 56, 30, ${random() * 0.15})`;
      pen.fillRect(0, y, STRIP.width, height);
      for (let i = 0; i < 40; i++) {
        const wide = 40 + random() * 160;
        const at = y + (0.12 + random() * 0.76) * height;
        pen.strokeStyle = random() > 0.4 ? "rgba(112, 66, 36, 0.18)" : "rgba(255, 238, 208, 0.24)";
        pen.lineWidth = height * 0.03 + random();
        wrapped(random() * STRIP.width, wide, x => {
          pen.beginPath();
          pen.moveTo(x - wide / 2, at);
          pen.lineTo(x + wide / 2, at);
          pen.stroke();
        });
      }
      pen.fillStyle = "rgba(84, 48, 28, 0.5)";
      pen.fillRect(0, y, STRIP.width, height * 0.07);
      pen.fillStyle = "rgba(255, 240, 214, 0.42)";
      pen.fillRect(0, y + height * 0.07, STRIP.width, height * 0.05);
      const shift = random() * width;
      for (let column = 0; column < count; column++) {
        const tone = random() > 0.5 ? `rgba(255, 238, 206, ${random() * 0.26})` : `rgba(92, 54, 30, ${random() * 0.2})`;
        wrapped((shift + column * width) % STRIP.width, width, x => {
          pen.fillStyle = tone;
          pen.fillRect(x, y + height * 0.07, width, height * 0.93);
          pen.fillStyle = "rgba(84, 48, 28, 0.5)";
          pen.fillRect(x - height * 0.03, y, height * 0.06, height);
          for (const side of [-1, 1]) {
            for (const at of [0.3, 0.76]) {
              pen.fillStyle = "rgba(74, 56, 52, 0.62)";
              pen.beginPath();
              pen.ellipse(x + side * height * 0.24, y + height * at, height * 0.055, height * 0.04, 0, 0, Math.PI * 2);
              pen.fill();
              pen.fillStyle = "rgba(255, 250, 236, 0.6)";
              pen.beginPath();
              pen.ellipse(x + side * height * 0.24 - height * 0.015, y + height * (at - 0.015), height * 0.02, height * 0.014, 0, 0, Math.PI * 2);
              pen.fill();
            }
          }
        });
      }
    }
    mottle(strip, 60, [50, 150], ["104, 66, 44", "255, 246, 220"], 0.14);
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

/** 비에 젖은 땅. 하늘빛이 길게 번지고, 스며들지 않는 바닥에는 하늘이 비치는 웅덩이가 고인다 */
const soak = (strip: IStrip, surface: TSurface) => {
  const { pen, random, top, sizeAt } = strip;
  pen.fillStyle = "rgba(44, 54, 92, 0.16)";
  pen.fillRect(0, top, STRIP.width, STRIP.bottom - top);
  if (SOAKS_IN[surface]) return;
  const isGrass = surface === "grass";
  if (!isGrass)
    for (const { x, y, k, roll } of spreadOut(strip, 150)) {
      const [wide, tall] = [(9 + roll * 26) * k, (46 + roll * 90) * k];
      wrapped(x, wide, px => {
        pen.save();
        pen.translate(px, y);
        pen.scale(wide / tall, 1);
        pen.fillStyle = fillWith(pen.createRadialGradient(0, 0, 0, 0, 0, tall), [[0, "rgba(226, 238, 255, 0.24)"], [1, "rgba(226, 238, 255, 0)"]]);
        pen.fillRect(-tall, -tall, tall * 2, tall * 2);
        pen.restore();
      });
    }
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
      // 물이 스민 둘레. 여러 겹을 옅게 겹쳐서 가장자리가 선으로 보이지 않게 한다.
      pen.fillStyle = "rgba(40, 44, 70, 0.09)";
      for (const spread of [1.16, 1.11, 1.07, 1.03]) pen.fill(blobPath(px, y - 0.6 * k, reach * spread, tall * (spread + 0.04), turn));
      const pool = blobPath(px, y, reach, tall, turn);
      pen.fillStyle = fillWith(pen.createLinearGradient(0, y - tall * 1.2, 0, y + tall * 1.2), [[0, "#6f83a3"], [0.45, "#a3b6d0"], [1, "#eaf1f9"]]);
      pen.fill(pool);
      pen.save();
      pen.clip(pool);
      // 물에 비친 구름
      for (const [at, high, wide, alpha] of [[-0.5 + turn * 0.5, -0.1, 0.46, 0.5], [0.1 + turn * 0.5, 0.3, 0.38, 0.36]] as const) {
        pen.save();
        pen.translate(px + reach * at, y + tall * high);
        pen.scale(1, 0.24);
        const cloud = reach * wide;
        pen.fillStyle = fillWith(pen.createRadialGradient(0, 0, 0, 0, 0, cloud), [[0, `rgba(255, 255, 255, ${alpha})`], [0.5, `rgba(255, 255, 255, ${alpha * 0.5})`], [1, "rgba(255, 255, 255, 0)"]]);
        pen.fillRect(-cloud, -cloud, cloud * 2, cloud * 2);
        pen.restore();
      }
      pen.lineWidth = 2.6 * k;
      pen.strokeStyle = "rgba(255, 255, 255, 0.62)";
      pen.translate(0, -0.6 * k);
      pen.stroke(pool);
      pen.restore();
      pen.save();
      pen.beginPath();
      pen.rect(px - reach * 1.4, y - tall * 1.5, reach * 2.8, tall * 1.5);
      pen.clip();
      pen.lineWidth = 1.3 * k;
      pen.strokeStyle = "rgba(52, 58, 92, 0.3)";
      pen.stroke(pool);
      pen.restore();
    });
  }
};

/** 눈이 쌓인 땅. 덩이의 그늘을 먼저 모두 깔고 흰 면을 얹어서, 겹친 덩이가 한 장의 눈밭으로 이어지고 바깥 가장자리에만 두께가 보인다 */
const coverWithSnow = (strip: IStrip, surface: TSurface) => {
  const { pen } = strip;
  const drifts = spreadOut(strip, surface === "grass" ? 190 : 130).map(({ x, y, k, roll, lean }) => ({ x, y, k, turn: roll, reach: (46 + roll * 92) * k, tall: (15 + (lean + 0.5) * 16) * k }));
  for (const [drop, color] of [[3.4, "rgba(108, 134, 186, 0.5)"], [1.8, "#c6d6ee"], [0, "#f6faff"]] as const) {
    pen.fillStyle = color;
    for (const { x, y, k, turn, reach, tall } of drifts) wrapped(x, reach * 1.4, px => pen.fill(blobPath(px, y + drop * k, reach, tall, turn)));
  }
  mottle(strip, 70, [40, 130], ["150, 176, 226", "255, 255, 255"], 0.2);
  for (const { x, y, k, roll } of spreadOut(strip, 700)) {
    pen.fillStyle = roll > 0.3 ? "rgba(255, 255, 255, 0.95)" : "rgba(140, 170, 224, 0.4)";
    pen.beginPath();
    pen.ellipse(x, y, (0.6 + roll) * k, (0.4 + roll * 0.7) * k, 0, 0, Math.PI * 2);
    pen.fill();
  }
  if (surface !== "grass") return;
  // 눈 위로 삐져나온 풀
  pen.lineCap = "round";
  for (const { x, y, k, roll, lean } of spreadOut(strip, 260)) {
    pen.strokeStyle = roll > 0.5 ? "rgba(126, 166, 112, 0.85)" : "rgba(92, 140, 104, 0.75)";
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

/** 땅 한 장을 굽는다. 멀리는 결이 잘고 옅고, 발밑은 크고 또렷하다. 옆으로 이어 찍어서 넓은 장소도 한 장이면 된다 */
export const createGround = (surface: TSurface, [far, near]: readonly [string, string], top: number, settled?: TSettled): IGround => {
  let image: HTMLCanvasElement | undefined;
  const height = STRIP.bottom - top;
  const bake = () => {
    const canvas = canvasOf(STRIP.width * STRIP.ratio, height * STRIP.ratio);
    const pen = canvas.getContext("2d")!;
    pen.setTransform(canvas.width / STRIP.width, 0, 0, canvas.height / height, 0, 0);
    pen.translate(0, -top);
    pen.fillStyle = fillWith(pen.createLinearGradient(0, top, 0, STRIP.bottom), [[0, far], [1, near]]);
    pen.fillRect(0, top, STRIP.width, height);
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
