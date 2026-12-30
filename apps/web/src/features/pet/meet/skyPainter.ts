import { whenOf, type TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import type { ISceneView } from "./venuePieces";

/**
 * 만나기 바깥 장소의 하늘과 땅. 구름과 잔디처럼 결이 촘촘한 것은 처음 그릴 때 한 번 구워 두고 이어 찍는다.
 * 색과 무늬를 고르는 일은 장면(venueScene)이 한다
 */

type TPen = CanvasRenderingContext2D;
type TStops = readonly (readonly [at: number, color: string])[];

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas;
};

const fillWith = (gradient: CanvasGradient, stops: TStops) => {
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
};

export const daylightOf = (sky: TSky | null | undefined): TDaylight => {
  const when = whenOf(sky);
  return when === "day" && sky && sky.kind !== "clear" ? "cloudy" : when;
};

export type TDaylight = "day" | "golden" | "cloudy" | "night";

const SKIES: Record<TDaylight, TStops> = {
  day: [[0, "#4fa8ec"], [0.38, "#7cc4f5"], [0.72, "#b9e4fb"], [0.9, "#e6f6fb"], [1, "#fdf6e2"]],
  golden: [[0, "#5f6cb8"], [0.3, "#9a86c8"], [0.55, "#e79aa8"], [0.78, "#ffb27a"], [0.93, "#ffd58c"], [1, "#fff0c4"]],
  cloudy: [[0, "#8fa5b8"], [0.45, "#b4c5d2"], [0.8, "#d9e3e8"], [1, "#eef0ec"]],
  night: [[0, "#141a45"], [0.4, "#283170"], [0.75, "#4b4f97"], [0.93, "#7a6fae"], [1, "#a487b4"]],
};

export const paintSky = (ctx: TPen, view: ISceneView, horizon: number, light: TDaylight) => {
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, Math.min(view.top, horizon - 620), 0, horizon + 40), SKIES[light]);
  ctx.fillRect(view.left, view.top, view.right - view.left, horizon + 60 - view.top);
};

/** 지평선에 걸린 해. 낮의 해보다 크고 붉고, 빛이 옆으로 길게 번진다 */
export const paintLowSun = (ctx: TPen, x: number, y: number, time: number) => {
  const breath = 1 + Math.sin(time * 0.7) * 0.02;
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.scale(1.7 * breath, 1);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 380);
  fillWith(halo, [[0, "rgba(255, 236, 170, 0.95)"], [0.16, "rgba(255, 196, 112, 0.62)"], [0.42, "rgba(255, 142, 96, 0.26)"], [1, "rgba(255, 130, 110, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(-380, -380, 760, 760);
  ctx.restore();
  const disc = ctx.createRadialGradient(0, -8, 4, 0, 0, 58);
  fillWith(disc, [[0, "#fffbe6"], [0.5, "#ffe9a4"], [0.86, "#ffb45c"], [1, "rgba(255, 158, 84, 0)"]]);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/** 해. 테두리 없이 가운데가 하얗게 타고 둘레로 빛이 번진다 */
export const paintSun = (ctx: TPen, x: number, y: number, time: number, isHazy: boolean) => {
  const breath = 1 + Math.sin(time * 0.8) * 0.02;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, 330 * breath);
  const strength = isHazy ? 0.5 : 1;
  fillWith(halo, [[0, `rgba(255, 246, 206, ${0.95 * strength})`], [0.13, `rgba(255, 238, 178, ${0.6 * strength})`], [0.34, `rgba(255, 232, 170, ${0.22 * strength})`], [1, "rgba(255, 236, 190, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 330, y - 330, 660, 660);
  if (isHazy) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.035);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    const length = (i % 2 ? 128 : 176) * (1 + Math.sin(time * 0.7 + i * 1.7) * 0.07);
    const ray = ctx.createLinearGradient(0, 0, length, 0);
    fillWith(ray, [[0, "rgba(255, 247, 214, 0)"], [0.3, "rgba(255, 247, 214, 0.26)"], [1, "rgba(255, 247, 214, 0)"]]);
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(30, -4);
    ctx.lineTo(length, -13);
    ctx.lineTo(length, 13);
    ctx.lineTo(30, 4);
    ctx.fill();
  }
  ctx.restore();
  const disc = ctx.createRadialGradient(x - 8, y - 10, 2, x, y, 42);
  fillWith(disc, [[0, "#ffffff"], [0.55, "#fff6cf"], [0.88, "#ffe48f"], [1, "rgba(255, 224, 130, 0)"]]);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x, y, 42, 0, Math.PI * 2);
  ctx.fill();
};

export const paintMoon = (ctx: TPen, x: number, y: number, path: Path2D) => {
  const halo = ctx.createRadialGradient(x, y, 10, x, y, 210);
  fillWith(halo, [[0, "rgba(222, 226, 255, 0.5)"], [0.3, "rgba(196, 204, 255, 0.2)"], [1, "rgba(180, 190, 255, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 210, y - 210, 420, 420);
  const face = ctx.createLinearGradient(x - 34, y - 20, x + 24, y + 34);
  fillWith(face, [[0, "#fffdf0"], [0.6, "#fff1c2"], [1, "#f3d79a"]]);
  ctx.fillStyle = face;
  ctx.fill(path);
};

const CLOUD = { width: 300, height: 150, kinds: 3, ratio: 1.4 };
const clouds = new Map<string, HTMLCanvasElement>();

/** 뭉게구름. 둥근 덩어리를 겹쳐 모양을 잡고, 덩어리마다 볕이 든 이마만 희게 띄운다. 그늘은 한 덩어리로 칠해야 비눗방울처럼 보이지 않는다 */
const cloudOf = (kind: number, light: TDaylight) => {
  const key = `${light}${kind}`;
  const made = clouds.get(key);
  if (made) return made;
  const canvas = canvasOf(CLOUD.width * CLOUD.ratio, CLOUD.height * CLOUD.ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(CLOUD.ratio, CLOUD.ratio);
  const random = seeded(kind * 97 + 5);
  const base = CLOUD.height * 0.76;
  const [lit, body, under] = light === "night" ? ["176, 184, 232", "120, 128, 194", "82, 88, 156"] : light === "golden" ? ["255, 232, 196", "250, 190, 176", "168, 122, 186"] : light === "cloudy" ? ["252, 253, 254", "224, 231, 237", "184, 197, 210"] : ["255, 255, 255", "240, 247, 255", "188, 214, 243"];
  const puffs = Array.from({ length: 30 }, (_, index) => {
    const across = (index / 29) * 2 - 1 + (random() - 0.5) * 0.16;
    const dome = Math.sqrt(Math.max(0, 1 - across * across));
    const r = 13 + dome * 25 * (0.6 + random() * 0.5);
    return { x: CLOUD.width / 2 + across * (CLOUD.width / 2 - 40), y: base - r * 0.55 - dome * 46 * random(), r };
  }).sort((a, b) => a.y - b.y);
  const soften = (x: number, y: number, r: number, color: string, alpha: number, core: number) => {
    ctx.fillStyle = fillWith(ctx.createRadialGradient(x, y, r * core, x, y, r), [[0, `rgba(${color}, ${alpha})`], [1, `rgba(${color}, 0)`]]);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (const { x, y, r } of puffs) soften(x, y, r * 1.06, body, 1, 0.78);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, base - 66, 0, base + 4), [[0, `rgba(${under}, 0)`], [0.55, `rgba(${under}, 0.34)`], [1, `rgba(${under}, 0.95)`]]);
  ctx.fillRect(0, 0, CLOUD.width, CLOUD.height);
  for (const { x, y, r } of puffs) {
    soften(x - r * 0.1, y + r * 0.5, r * 0.95, under, 0.26, 0);
    soften(x + r * 0.2, y - r * 0.34, r * 0.82, lit, 0.92, 0.1);
  }
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, base - 12, 0, base + 16), [[0, "rgba(0, 0, 0, 0)"], [1, "#000"]]);
  ctx.fillRect(0, base - 12, CLOUD.width, CLOUD.height);
  clouds.set(key, canvas);
  return canvas;
};

export const paintCloud = (ctx: TPen, x: number, y: number, scale: number, kind: number, light: TDaylight) => {
  const [width, height] = [CLOUD.width * scale, CLOUD.height * scale];
  ctx.drawImage(cloudOf(kind % CLOUD.kinds, light), x - width / 2, y - height * 0.76, width, height);
};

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

export interface IGround {
  draw: (ctx: TPen, view: ISceneView) => void;
  release: () => void;
}

/** 땅 한 장을 굽는다. 멀리는 결이 잘고 옅고, 발밑은 크고 또렷하다. 옆으로 이어 찍어서 넓은 장소도 한 장이면 된다 */
export const createGround = (surface: TSurface, [far, near]: readonly [string, string], top: number): IGround => {
  let image: HTMLCanvasElement | undefined;
  const height = STRIP.bottom - top;
  const bake = () => {
    const canvas = canvasOf(STRIP.width * STRIP.ratio, height * STRIP.ratio);
    const pen = canvas.getContext("2d")!;
    pen.setTransform(canvas.width / STRIP.width, 0, 0, canvas.height / height, 0, 0);
    pen.translate(0, -top);
    pen.fillStyle = fillWith(pen.createLinearGradient(0, top, 0, STRIP.bottom), [[0, far], [1, near]]);
    pen.fillRect(0, top, STRIP.width, height);
    PAINTERS[surface]({ pen, random: seeded(surface.length * 13 + 7), top, sizeAt: y => 0.3 + 0.95 * Math.min(1, Math.max(0, (y - top) / 480)) });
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

/** 지평선에 깔린 옅은 안개. 먼 언덕과 땅이 만나는 줄을 푼다 */
export const paintHaze = (ctx: TPen, view: ISceneView, y: number, light: TDaylight) => {
  const color = light === "night" ? "126, 122, 190" : light === "golden" ? "255, 206, 150" : light === "cloudy" ? "226, 233, 236" : "240, 248, 236";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, y - 90, 0, y + 70), [[0, `rgba(${color}, 0)`], [0.55, `rgba(${color}, 0.5)`], [1, `rgba(${color}, 0)`]]);
  ctx.fillRect(view.left, y - 90, view.right - view.left, 160);
};
