import type { IWeather } from "@/features/map/api";
import { GLASS } from "./components/Scenery";
import { FROM_WINDOW } from "./gpu/light";
import { canvasOf } from "./gpu/lightOnce";
import { CURTAIN_ROD, curtainInks, WINDOW_FRAME } from "./gpu/windowInks";
import type { IInk } from "./ink";
import { seeded } from "./meet/random";
import { sculpt } from "./meet/sculpt";
import { paintCloud, paintMoon, paintSky, paintSun, type TDaylight } from "./meet/skyPainter";

/** canvas 2D로 그리는 방의 창문. 창밖 하늘은 만나기의 바깥 하늘과 같은 붓으로 그린다. 좌표는 방 그림(360 x 330)이고 창은 왼쪽 위에 있다 */

interface IPiece {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface IWindowArt {
  frame: IPiece;
  curtain: IPiece;
  rod: IPiece;
}

interface IOutside {
  kind: IWeather["kind"];
  isNight: boolean;
  time: number;
}

const ART_LIMIT = 6;
const arts = new Map<string, IWindowArt>();

/** 입체로 굽고, 벽에 지는 그림자까지 한 장에 담는다 */
const pieceOf = (inks: IInk[], ratio: number, roundness: number): IPiece => {
  const { box, image } = sculpt(inks, ratio, { sunFrom: FROM_WINDOW, roundness, isPlain: true });
  const pad = 10;
  const [left, top, width, height] = [box.left - pad, box.top - pad, box.right - box.left + pad * 2, box.bottom - box.top + pad * 2];
  const canvas = canvasOf(Math.round(width * ratio), Math.round(height * ratio));
  const ctx = canvas.getContext("2d")!;
  ctx.shadowColor = "rgba(70, 40, 84, 0.34)";
  ctx.shadowBlur = 4 * ratio;
  ctx.shadowOffsetX = 1.8 * ratio;
  ctx.shadowOffsetY = 3.2 * ratio;
  ctx.drawImage(image, pad * ratio, pad * ratio, (box.right - box.left) * ratio, (box.bottom - box.top) * ratio);
  image.width = image.height = 0;
  return { image: canvas, left, top, width, height };
};

const keyOf = (color: string, ratio: number) => `${color} ${ratio.toFixed(2)}`;

export const hasWindowArt = (color: string, ratio: number) => arts.has(keyOf(color, ratio));

/** 그 색 커튼을 단 창문. 같은 색과 배율은 한 번만 굽는다 */
export const windowArtOf = (color: string, ratio: number) => {
  const key = keyOf(color, ratio);
  const made = arts.get(key) ?? { frame: pieceOf(WINDOW_FRAME, ratio, 6), curtain: pieceOf(curtainInks(color), ratio, 9), rod: pieceOf(CURTAIN_ROD, ratio, 5) };
  arts.delete(key);
  arts.set(key, made);
  for (const old of arts.keys()) {
    if (arts.size <= ART_LIMIT) break;
    arts.delete(old);
  }
  return made;
};

const stamp = (ctx: CanvasRenderingContext2D, { image, left, top, width, height }: IPiece) => ctx.drawImage(image, left, top, width, height);

/** 하늘은 이 배율로 줄여 그린다. 창 안에서 0부터 420까지가 보인다 */
const SKY_SCALE = 0.24;
const SKY_VIEW = { left: -20, right: 440, top: -20, bottom: 440 };
const STARS = (() => {
  const random = seeded(29);
  return Array.from({ length: 22 }, () => ({ x: random() * 420, y: random() * 290, r: 2.4 + random() * 3.4, beat: random() * 6.3 }));
})();
const DROPS = (() => {
  const random = seeded(53);
  return Array.from({ length: 34 }, () => ({ x: random() * 440, y: random() * 420, k: 0.6 + random() * 0.6 }));
})();
/** 구름마다 자리(x, y), 크기, 생김새, 떠다니는 폭 */
const CLOUDS: Record<IWeather["kind"], readonly (readonly [number, number, number, number, number])[]> = {
  clear: [[96, 262, 0.72, 1, 26], [316, 338, 0.58, 2, -20]],
  partly: [[120, 190, 0.96, 0, 26], [320, 262, 0.84, 1, -22], [130, 352, 0.66, 2, 16]],
  cloudy: [[110, 116, 1.1, 0, 22], [320, 176, 1.16, 1, -20], [130, 270, 1, 2, 18], [330, 330, 0.8, 0, -16]],
  rain: [[100, 74, 1.24, 0, 16], [310, 96, 1.3, 1, -14], [200, 170, 1.1, 2, 12]],
  snow: [[100, 80, 1.2, 2, 16], [320, 110, 1.2, 0, -14]],
};
const HILLS = [["M-20 440 V356 C70 306 150 330 230 356 C310 326 380 318 440 344 V440 Z", "#a9d7a2", "#7f97b0", "#2f3b6b"], ["M-20 440 V398 C60 366 170 378 250 398 C320 380 390 378 440 392 V440 Z", "#86c47f", "#6f8a92", "#26325c"]] as const;

let paths: { glass: Path2D; moon: Path2D; hills: Path2D[] } | undefined;
const pathsOf = () => (paths ??= { glass: new Path2D(GLASS), moon: new Path2D("M316 58 A50 50 0 1 0 366 138 A42 42 0 0 1 316 58 Z"), hills: HILLS.map(([d]) => new Path2D(d)) });

/** 창밖. 유리 모양으로 잘라 그린다 */
const drawOutside = (ctx: CanvasRenderingContext2D, { kind, isNight, time }: IOutside) => {
  const { glass, moon, hills } = pathsOf();
  const light: TDaylight = isNight ? "night" : kind === "clear" || kind === "partly" ? "day" : "cloudy";
  ctx.save();
  ctx.clip(glass);
  ctx.translate(32, 60);
  ctx.scale(SKY_SCALE, SKY_SCALE);
  paintSky(ctx, SKY_VIEW, 380, light);
  if (isNight && (kind === "clear" || kind === "partly")) {
    ctx.fillStyle = "#fff8e4";
    for (const { x, y, r, beat } of STARS) {
      ctx.globalAlpha = 0.6 + Math.sin(time * 1.7 + beat) * 0.36;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    paintMoon(ctx, 322, 106, moon);
  } else if (light === "day") paintSun(ctx, 318, 92, time, false);
  for (const [x, y, k, shape, drift] of CLOUDS[kind]) paintCloud(ctx, x + Math.sin(time * 0.3 + shape) * drift, y, k, shape, light);
  for (const [index, hill] of hills.entries()) {
    ctx.fillStyle = HILLS[index]![light === "day" ? 1 : light === "cloudy" ? 2 : 3];
    ctx.fill(hill);
  }
  if (kind === "rain" || kind === "snow") {
    const isRain = kind === "rain";
    ctx.strokeStyle = isNight ? "rgba(190, 214, 255, 0.75)" : "rgba(238, 247, 255, 0.9)";
    ctx.fillStyle = "#ffffff";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const { x, y, k } of DROPS) {
      const fallen = (y + time * (isRain ? 700 : 76) * k) % 460;
      if (isRain) {
        ctx.moveTo(x, fallen - 20);
        ctx.lineTo(x - 7, fallen + 14 * k);
      } else {
        const side = x + Math.sin(time * 1.2 + y) * 12;
        ctx.moveTo(side + 8 * k, fallen);
        ctx.arc(side, fallen, 8 * k, 0, Math.PI * 2);
      }
    }
    ctx.lineWidth = 5;
    if (isRain) ctx.stroke();
    else ctx.fill();
  }
  // 유리에 비스듬히 비치는 윤기
  ctx.fillStyle = `rgba(255, 255, 255, ${isNight ? 0.07 : 0.16})`;
  ctx.beginPath();
  for (const [x, wide] of [[40, 74], [138, 26]] as const) {
    ctx.moveTo(x + 150, -20);
    ctx.lineTo(x + 150 + wide, -20);
    ctx.lineTo(x + wide - 60, 440);
    ctx.lineTo(x - 60, 440);
  }
  ctx.fill();
  ctx.restore();
};

/** sway는 커튼 밑단이 옆으로 밀린 거리다 */
export const drawWindow = (ctx: CanvasRenderingContext2D, { frame, curtain, rod }: IWindowArt, outside: IOutside, sway = 0) => {
  drawOutside(ctx, outside);
  stamp(ctx, frame);
  ctx.save();
  const lean = sway / 98;
  ctx.transform(1, 0, lean, 1, -lean * 58, 0);
  stamp(ctx, curtain);
  ctx.restore();
  stamp(ctx, rod);
};

const PATCH = { left: 40, top: 200, width: 120, height: 80, ratio: 1.5 };
let patch: HTMLCanvasElement | undefined;

/** 창살 그림자가 진 볕. 가장자리는 그림자 번짐으로 흐린다 */
const patchOf = () => {
  if (patch) return patch;
  patch = canvasOf(PATCH.width * PATCH.ratio, PATCH.height * PATCH.ratio);
  const ctx = patch.getContext("2d")!;
  const away = 1000;
  ctx.shadowColor = "#fff6cf";
  ctx.shadowBlur = 5 * PATCH.ratio;
  ctx.shadowOffsetX = away * PATCH.ratio;
  ctx.scale(PATCH.ratio, PATCH.ratio);
  ctx.translate(-PATCH.left - away, -PATCH.top);
  const at = (u: number, t: number) => [58 + 8 * t + (54 + 26 * t) * u, 212 + 54 * t] as const;
  ctx.beginPath();
  for (const [u0, u1] of [[0.02, 0.47], [0.53, 0.98]] as const)
    for (const [t0, t1] of [[0.02, 0.46], [0.55, 0.98]] as const) {
      ctx.moveTo(...at(u0, t0));
      ctx.lineTo(...at(u1, t0));
      ctx.lineTo(...at(u1, t1));
      ctx.lineTo(...at(u0, t1));
      ctx.closePath();
    }
  ctx.fill();
  return patch;
};

/** 창으로 들어와 바닥에 떨어진 볕 */
export const drawSunPatch = (ctx: CanvasRenderingContext2D) => {
  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.drawImage(patchOf(), PATCH.left, PATCH.top, PATCH.width, PATCH.height);
  ctx.restore();
};
