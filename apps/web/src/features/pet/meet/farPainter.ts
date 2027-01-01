import { faded, PROP_FINE, PROP_INK, PROP_LINE, PROP_SHADE } from "@/features/pet/gpu/propLook";
import { isGreen, rgbOf, shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { seeded } from "./random";

/** 만나기의 먼 산과 도시, 절벽을 칠한다. 바위의 굴곡은 잡음으로 높이를 만들고, 해를 등진 왼쪽 아래를 그늘 한 톤으로 가른다 */

/** 멀리 있는 것에 두르는 잉크 선의 진하기. 가까운 것보다 옅어야 뒤로 물러나 보인다 */
export const FAR_LINE = 0.55;

type TPen = CanvasRenderingContext2D;
type TRgb = readonly [number, number, number];

/** 바위 결을 셈하는 화소 배율. 화소마다 셈하는 값이라 낮춰야 빨리 끝나고, 더 낮추면 그늘의 경계가 뭉개진다 */
const GRAIN = 0.8;
/** 그늘과 눈의 경계가 바뀌는 폭. 화소 하나쯤이라 또렷하면서 각지지 않는다 */
const cut = (value: number, soft: number) => clamp(value / soft + 0.5);

const hashOf = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const noise = (x: number, y: number) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = hashOf(ix, iy) * (1 - u) + hashOf(ix + 1, iy) * u;
  const low = hashOf(ix, iy + 1) * (1 - u) + hashOf(ix + 1, iy + 1) * u;
  return top * (1 - v) + low * v;
};

/** 산줄기처럼 가운데가 날카롭게 선 잡음. 0에서 1 사이다 */
const ridged = (x: number, y: number, octaves: number) => {
  let sum = 0;
  let size = 0.56;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(2 * noise(x, y) - 1);
    sum += n * n * size;
    size *= 0.5;
    x = x * 2.03 + 17.3;
    y = y * 2.03 + 9.1;
  }
  return sum;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: TRgb, b: TRgb, t: number): TRgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 그림의 윗선. 칸마다 가장 위에 있는 높이다 */
const skylineOf = (ink: IInk, { left, right, bottom }: IBox) => {
  const line = new Float32Array(Math.ceil(right - left) + 2).fill(bottom);
  let [px, py] = [ink.points[0]!, ink.points[1]!];
  for (let i = 0, at = 0; i < ink.ops.length; i++) {
    const op = ink.ops[i]!;
    if (op === 2) continue;
    const steps = op === 1 ? 24 : 0;
    const [cx, cy, dx, dy] = [ink.points[at]!, ink.points[at + 1]!, ink.points[at + 2]!, ink.points[at + 3]!];
    at += op === 1 ? 6 : 2;
    const [x, y] = [ink.points[at - 2]!, ink.points[at - 1]!];
    let [fromX, fromY] = [px, py];
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const s = 1 - t;
      const toX = s * s * s * px + 3 * s * s * t * cx + 3 * s * t * t * dx + t * t * t * x;
      const toY = s * s * s * py + 3 * s * s * t * cy + 3 * s * t * t * dy + t * t * t * y;
      const [a, b] = fromX < toX ? [fromX, toX] : [toX, fromX];
      for (let column = Math.max(0, Math.floor(a - left)); column <= Math.min(line.length - 1, Math.ceil(b - left)); column++) {
        const share = toX === fromX ? 0 : clamp((column + left - fromX) / (toX - fromX));
        line[column] = Math.min(line[column]!, fromY + (toY - fromY) * share);
      }
      [fromX, fromY] = [toX, toY];
    }
    [px, py] = [x, y];
  }
  return line;
};

/** 화소마다 색을 정해 칠한 판을 그림 모양으로 잘라 얹는다. colorOf가 undefined를 주면 비워 둔다 */
const paintField = (ctx: TPen, ink: IInk, area: IBox, colorOf: (x: number, y: number) => TRgb | undefined) => {
  const sheet = canvasOf((area.right - area.left) * GRAIN, (area.bottom - area.top) * GRAIN);
  const pen = sheet.getContext("2d")!;
  const pixels = pen.createImageData(sheet.width, sheet.height);
  for (let row = 0, at = 0; row < sheet.height; row++)
    for (let column = 0; column < sheet.width; column++, at += 4) {
      const color = colorOf(area.left + (column + 0.5) / GRAIN, area.top + (row + 0.5) / GRAIN);
      if (!color) continue;
      pixels.data[at] = color[0] * 255;
      pixels.data[at + 1] = color[1] * 255;
      pixels.data[at + 2] = color[2] * 255;
      pixels.data[at + 3] = 255;
    }
  pen.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.clip(pathOf(ink), ink.rule);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sheet, area.left, area.top, sheet.width / GRAIN, sheet.height / GRAIN);
  ctx.restore();
  sheet.width = sheet.height = 0;
};

/** 먼 산비탈에 드문드문 선 나무 */
const plantSlope = (ctx: TPen, own: IBox, topAt: (x: number) => number, seed: number, color: string) => {
  const random = seeded(seed * 71 + 5);
  const trees = Array.from({ length: 420 }, () => {
    const x = own.left + random() * (own.right - own.left);
    const depth = random() ** 1.7 * 90;
    return { x, y: topAt(x) + depth, depth, wood: noise(x / 86 + seed * 5, depth / 44 + seed) - 0.4 };
  }).filter(({ wood }) => wood > 0);
  ctx.fillStyle = color;
  for (const { x, y, depth } of trees.sort((a, b) => a.y - b.y)) {
    const size = (2.4 + random() * 1.8) * (1 + depth / 190);
    ctx.beginPath();
    ctx.moveTo(x - size, y + size * 0.9);
    ctx.quadraticCurveTo(x - size * 0.4, y - size * 0.4, x, y - size * 2.1);
    ctx.quadraticCurveTo(x + size * 0.4, y - size * 0.4, x + size, y + size * 0.9);
    ctx.fill();
  }
};

/** 산줄기 한 겹. 뾰족한 산(peak)에는 눈이 덮이고, 눈 언덕(drift)은 굴곡이 완만하다 */
export const paintRidge = (ctx: TPen, ink: IInk, seed: number, look: "peak" | "ridge" | "drift") => {
  const own = boxOf([ink]);
  const line = skylineOf(ink, own);
  const area = { ...own, top: own.top - 4, bottom: Math.min(own.bottom, own.top + 250) };
  const path = pathOf(ink);
  const [base, shade] = [ink.fill!, shiftOf(ink.fill!, look === "drift" ? -0.035 : -0.055, 1.1, 4)].map(rgbOf) as [TRgb, TRgb];
  const [snow, coldSnow] = ["#f4f4f6", "#cdd3e4"].map(rgbOf) as [TRgb, TRgb];
  const isSnowy = look === "peak";
  let lowest = own.top;
  for (let i = 0; i < line.length; i++) if (line[i]! < own.bottom) lowest = Math.max(lowest, line[i]!);
  const snowLine = own.top + (lowest - own.top) * 0.5;
  const topAt = (x: number) => line[Math.min(line.length - 1, Math.max(0, Math.round(x - own.left)))]!;
  const heightAt = (x: number, depth: number) => {
    const bend = (noise(x / 90 + seed, depth / 80) - 0.5) * 60 * clamp(depth / 60);
    if (!isSnowy) return ridged((x + bend) / 190 + seed * 3.7, depth / 150 + seed, 1);
    // 뾰족한 산은 등줄기가 꼭대기에서 양옆으로 갈라져 내려와야 바위산으로 보인다.
    const fall = Math.max(-1, Math.min(1, (topAt(x + 60) - topAt(x - 60)) / 70));
    return ridged((x - fall * depth * 0.85 + bend * 0.7) / 92 + seed * 3.7, (depth + bend) / 250 + seed, 1);
  };
  paintField(ctx, ink, area, (x, y) => {
    const top = topAt(x);
    if (y < top - 3) return undefined;
    const depth = Math.max(0, y - top);
    const here = heightAt(x, depth);
    const across = (heightAt(x + 3, Math.max(0, y - topAt(x + 3))) - here) * 11;
    // 능선이 오른쪽으로 내려가는 비탈이 해를 받는다.
    const slope = Math.max(-1, Math.min(1, (topAt(x + 26) - topAt(x - 26)) / 44)) * Math.exp(-depth / 120);
    const dark = cut(-0.22 - (slope * 0.5 - across * 0.7), 0.1) * cut(150 - depth - here * 70, 3);
    if (isSnowy) {
      const reach = Math.max(0, snowLine - top) * (0.62 + here * 0.9);
      if (reach > 2 && depth < reach) return mix(snow, coldSnow, dark);
    }
    return mix(base, shade, dark);
  });
  ctx.save();
  ctx.clip(path, ink.rule);
  if (look === "ridge") plantSlope(ctx, own, topAt, seed, shiftOf(ink.fill!, -0.075, 1.15, 4));
  ctx.fillStyle = ink.fill!;
  if (own.bottom > area.bottom) ctx.fillRect(own.left, area.bottom - 1, own.right - own.left, own.bottom - area.bottom + 1);
  ctx.restore();
  ctx.strokeStyle = PROP_INK;
  ctx.globalAlpha = FAR_LINE;
  ctx.lineWidth = PROP_LINE;
  ctx.stroke(path);
  ctx.globalAlpha = 1;
};

/** 먼 겹인지에 따라 산과 언덕을 가른다. 초록은 숲이 있는 언덕이라 부르는 쪽이 칠한다 */
export const isRidge = (ink: IInk) => !!ink.fill && !isGreen(ink.fill) && (ink.material === "peak" || ink.material === "ridge" || ink.material === "drift");

/** 옥상에 얹은 것. 물탱크, 첨탑, 뾰족지붕, 정원 가운데 하나라 건물마다 윗선이 다르다 */
const crownTower = (ctx: TPen, own: IBox, face: string, random: () => number) => {
  const [middle, width, top] = [(own.left + own.right) / 2, own.right - own.left, own.top];
  const kind = Math.floor(random() * 5);
  ctx.fillStyle = face;
  if (kind === 0) {
    ctx.fillRect(own.left + width * 0.16, top - 9, width * 0.36, 10);
    ctx.fillRect(own.left + width * 0.62, top - 15, width * 0.2, 16);
  } else if (kind === 1) {
    ctx.fillRect(middle - width * 0.28, top - 12, width * 0.56, 13);
    ctx.fillRect(middle - width * 0.14, top - 22, width * 0.28, 11);
    ctx.fillRect(middle - 1.4, top - 46, 2.8, 26);
    ctx.fillStyle = faded("#f08a7c");
    ctx.beginPath();
    ctx.arc(middle, top - 47, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 2) {
    ctx.beginPath();
    ctx.moveTo(own.left, top + 1);
    ctx.lineTo(middle, top - width * 0.34);
    ctx.lineTo(own.right, top + 1);
    ctx.fill();
  } else if (kind === 3) {
    for (const [share, size] of [[0.2, 6], [0.42, 8], [0.66, 7], [0.84, 5]] as const) {
      ctx.fillStyle = faded("#a5cfae");
      ctx.beginPath();
      ctx.arc(own.left + width * share, top - size * 0.4, size, Math.PI, 0);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(middle, top + 1, width * 0.34, Math.PI, 0);
    ctx.fill();
  }
};

const BANK = [faded("#8fc3a4"), faded("#abd8ae")] as const;
/** 강가에 줄지어 선 나무. 도시 발치를 덮는다 */
const lineBank = (ctx: TPen, { left, right }: IBox, foot: number) => {
  const random = seeded(133);
  for (let x = left + 26; x < right - 26; x += 9 + random() * 15) {
    const size = 6 + random() * 7;
    for (const [dx, dy, r, color] of [[0, 0, 1, BANK[0]], [0.24, -0.3, 0.62, BANK[1]]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + size * dx, foot - size * 0.66 + size * dy, size * r, size * 0.92 * r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/** 강 건너 도시. 건물마다 왼쪽에 그늘진 면을 두고, 뒤에 옅은 건물을 한 줄 더 세운다 */
export const paintCity = (ctx: TPen, inks: IInk[]) => {
  const box = boxOf(inks);
  const random = seeded(71);
  const foot = 478;
  for (let x = box.left + 20; x < box.right - 60; ) {
    const [width, height] = [34 + random() * 46, 60 + random() * 130];
    ctx.fillStyle = "#cfdbe6";
    ctx.fillRect(x, foot - height, width, height);
    if (random() > 0.6) ctx.fillRect(x + width * 0.4, foot - height - 16, 3, 16);
    x += width + random() * 34;
  }
  for (const ink of inks) {
    const path = pathOf(ink);
    const own = boxOf([ink]);
    const [width, height] = [own.right - own.left, own.bottom - own.top];
    if (ink.fill && ink.area > 2600 && height > 50 && width < 160 && !isGreen(ink.fill)) {
      const face = ink.fill;
      crownTower(ctx, own, face, random);
      ctx.fillStyle = face;
      ctx.fill(path);
      ctx.save();
      ctx.clip(path);
      ctx.fillStyle = PROP_SHADE.color;
      ctx.globalAlpha = PROP_SHADE.amount * 0.7;
      ctx.fillRect(own.left, own.top, width * 0.3, height);
      ctx.restore();
      ctx.strokeStyle = PROP_INK;
      ctx.globalAlpha = FAR_LINE;
      ctx.lineWidth = PROP_FINE;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
      continue;
    }
    if (ink.fill) {
      ctx.globalAlpha = ink.fillOpacity;
      ctx.fillStyle = ink.fill;
      ctx.fill(path, ink.rule);
      ctx.globalAlpha = 1;
    } else if (ink.stroke) {
      ctx.globalAlpha = ink.strokeOpacity;
      ctx.strokeStyle = PROP_INK;
      ctx.lineWidth = PROP_FINE;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
    }
  }
  lineBank(ctx, box, foot);
};

/** 절벽. 첫 면은 바위, 그다음 면은 물이 흘러 젖은 골이고, 선은 위에 덮인 풀이다 */
export const paintCliff = (ctx: TPen, inks: IInk[]) => {
  const [rock, ...rest] = inks;
  if (!rock?.fill) return;
  const own = boxOf([rock]);
  const line = skylineOf(rock, own);
  const topAt = (x: number) => line[Math.min(line.length - 1, Math.max(0, Math.round(x - own.left)))]!;
  const base = rgbOf(rock.fill) as TRgb;
  const [shade, warm, moss] = [shiftOf(rock.fill, -0.085, 1.05, 10), shiftOf(rock.fill, 0.03, 1, 6), faded("#9dbd84")].map(rgbOf) as [TRgb, TRgb, TRgb];
  const ink = rgbOf(PROP_INK) as TRgb;
  const LEDGE = 54;
  /** 켜켜이 쌓인 바위 층. 층마다 앞으로 불룩하고 그 아래가 움푹하다 */
  const layerAt = (x: number, y: number) => (y + noise(x / 170, y / 120) * 74 + noise(x / 46, y / 60) * 16) / LEDGE;
  const heightAt = (x: number, y: number) => {
    const layer = layerAt(x, y);
    const at = layer - Math.floor(layer);
    const bulge = Math.sin(Math.PI * Math.min(1, at * 1.1)) ** 0.7;
    const column = Math.floor((x + hashOf(Math.floor(layer), 3) * 90) / 82 + noise(x / 60, y / 34) * 0.5);
    return bulge * 0.62 + hashOf(column, Math.floor(layer)) * 0.5 + ridged(x / 74, y / 54, 1) * 0.4;
  };
  paintField(ctx, rock, own, (x, y) => {
    const depth = y - topAt(x);
    if (depth < -3) return undefined;
    const here = heightAt(x, y);
    const across = heightAt(x + 3, y) - here;
    const down = heightAt(x, y + 3) - here;
    const light = -across * 1.5 + down * 1.5;
    const layer = layerAt(x, y);
    const at = layer - Math.floor(layer);
    let color = hashOf(Math.floor(layer), 11) > 0.6 ? warm : base;
    if (at < 0.16 && noise(x / 74, Math.floor(layer) * 7.7) > 0.58) color = moss;
    color = mix(color, shade, Math.max(cut(-0.2 - light, 0.06), cut(26 - depth, 2)));
    const gap = Math.abs(2 * noise((x + noise(x / 30, y / 26) * 22) / 64, y / 210 + 4) - 1);
    return mix(color, ink, cut(0.012 - gap, 0.012) * 0.5);
  });
  ctx.strokeStyle = PROP_INK;
  ctx.globalAlpha = FAR_LINE;
  ctx.lineWidth = PROP_LINE;
  ctx.stroke(pathOf(rock));
  ctx.globalAlpha = 1;

  for (const ink of rest) {
    const path = pathOf(ink);
    if (ink.fill) {
      ctx.fillStyle = `rgb(${shade.map(each => Math.round(each * 255)).join()})`;
      ctx.fill(path);
    } else if (ink.stroke) drapeTurf(ctx, ink, path);
  }
};

/** 절벽 위에서 늘어진 풀. 두툼한 떼를 깔고 아래로 둥근 자락을 늘어뜨린다 */
const drapeTurf = (ctx: TPen, ink: IInk, path: Path2D) => {
  const random = seeded(Math.round(ink.points[0]!) + 97);
  const own = boxOf([ink]);
  const line = skylineOf(ink, own);
  const drape = new Path2D();
  for (let x = own.left; x < own.right; x += 9) {
    const y = line[Math.min(line.length - 1, Math.max(0, Math.round(x - own.left)))]!;
    if (y >= own.bottom && own.bottom - own.top > 1) continue;
    const long = 7 + random() * 11;
    drape.moveTo(x - 7, y);
    drape.quadraticCurveTo(x - 5, y + long, x, y + long);
    drape.quadraticCurveTo(x + 5, y + long, x + 7, y);
  }
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_LINE * 2;
  ctx.stroke(drape);
  ctx.lineWidth = ink.width + PROP_LINE * 2;
  ctx.stroke(path);
  ctx.fillStyle = shiftOf(ink.stroke!, -0.05);
  ctx.fill(drape);
  ctx.strokeStyle = ink.stroke!;
  ctx.lineWidth = ink.width;
  ctx.stroke(path);
};
