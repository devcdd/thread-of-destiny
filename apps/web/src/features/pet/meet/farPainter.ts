import { isGreen, lineOf, rgbOf, shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { seeded } from "./random";

/** 만나기의 먼 산과 도시, 절벽을 칠한다. 바위의 굴곡은 잡음으로 높이를 만들고 해가 드는 오른쪽 위를 밝혀서 낸다 */

type TPen = CanvasRenderingContext2D;
type TRgb = readonly [number, number, number];

/** 바위 결을 셈하는 화소 배율. 멀리 있어서 촘촘할 필요가 없고, 화소마다 셈하는 값이라 낮춰야 빨리 끝난다 */
const GRAIN = 0.5;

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

/** 먼 산비탈을 덮은 숲. 능선 가까이는 촘촘하고 아래로 갈수록 안개에 묻혀 사라진다 */
const plantSlope = (ctx: TPen, own: IBox, topAt: (x: number) => number, seed: number, [shade, middle, light]: readonly [string, string, string]) => {
  const random = seeded(seed * 71 + 5);
  const trees: { x: number; y: number; depth: number; wood: number }[] = [];
  for (let i = 0; i < 3400; i++) {
    const x = own.left + random() * (own.right - own.left);
    const depth = random() ** 1.7 * 105;
    const wood = noise(x / 86 + seed * 5, depth / 44 + seed) - 0.36;
    if (wood > 0) trees.push({ x, y: topAt(x) + depth, depth, wood });
  }
  trees.sort((a, b) => a.y - b.y);
  for (const { x, y, depth, wood } of trees) {
    const size = (1.7 + random() * 1.9) * (0.7 + Math.min(0.5, wood * 1.6)) * (1 + depth / 190);
    ctx.globalAlpha = (1 - depth / 112) * Math.min(1, wood * 5) * 0.8;
    ctx.fillStyle = random() > 0.5 ? shade : middle;
    ctx.beginPath();
    ctx.moveTo(x - size, y + size * 0.9);
    ctx.quadraticCurveTo(x - size * 0.4, y - size * 0.4, x, y - size * 2.1);
    ctx.quadraticCurveTo(x + size * 0.4, y - size * 0.4, x + size, y + size * 0.9);
    ctx.fill();
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(x + size * 0.34, y - size * 0.4, size * 0.3, size * 0.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/** 산줄기 한 겹. 뾰족한 산(peak)에는 눈이 덮이고, 눈 언덕(drift)은 굴곡이 완만하다. 아래로 갈수록 안개에 묻힌다 */
export const paintRidge = (ctx: TPen, ink: IInk, seed: number, look: "peak" | "ridge" | "drift") => {
  const own = boxOf([ink]);
  const line = skylineOf(ink, own);
  const area = { ...own, top: own.top - 4, bottom: Math.min(own.bottom, own.top + 250) };
  const [base, lit, shade, haze] = [ink.fill!, shiftOf(ink.fill!, 0.075, 0.8, -14), shiftOf(ink.fill!, look === "drift" ? -0.1 : -0.17, look === "drift" ? 1.7 : 1.5, 8), shiftOf(ink.fill!, 0.07, 0.6)].map(rgbOf) as [TRgb, TRgb, TRgb, TRgb];
  const [snow, coldSnow] = [[1, 1, 1] as TRgb, rgbOf("#b4c8ea") as TRgb];
  const relief = look === "drift" ? 0.5 : look === "ridge" ? 0.34 : 0.7;
  const isSnowy = look === "peak";
  let lowest = own.top;
  for (let i = 0; i < line.length; i++) if (line[i]! < own.bottom) lowest = Math.max(lowest, line[i]!);
  const snowLine = own.top + (lowest - own.top) * 0.5;
  const topAt = (x: number) => line[Math.min(line.length - 1, Math.max(0, Math.round(x - own.left)))]!;
  const heightAt = (x: number, y: number, depth: number) => {
    const bend = (noise(x / 90 + seed, y / 80) - 0.5) * 60 * clamp(depth / 60);
    if (!isSnowy) return ridged((x + bend) / 150 + seed * 3.7, depth / 120 + seed, 2);
    // 뾰족한 산은 등줄기가 꼭대기에서 양옆으로 갈라져 내려와야 바위산으로 보인다.
    const fall = Math.max(-1, Math.min(1, (topAt(x + 60) - topAt(x - 60)) / 70));
    return ridged((x - fall * depth * 0.85 + bend * 0.7) / 84 + seed * 3.7, (depth + bend) / 230 + seed, 3);
  };
  paintField(ctx, ink, area, (x, y) => {
    const top = topAt(x);
    if (y < top - 3) return undefined;
    const depth = Math.max(0, y - top);
    const here = heightAt(x, y, depth);
    const across = (heightAt(x + 3, y, Math.max(0, y - topAt(x + 3))) - here) * 11;
    const down = (heightAt(x, y + 3, depth + 3) - here) * 11;
    // 능선이 오른쪽으로 내려가는 비탈이 해를 받는다.
    const slope = Math.max(-1, Math.min(1, (topAt(x + 26) - topAt(x - 26)) / 44)) * Math.exp(-depth / 120);
    const light = clamp(0.5 + slope * 0.42 + (-across * 0.62 + down * 0.4) * relief);
    let color = light < 0.5 ? mix(shade, base, light * 2) : mix(base, lit, light * 2 - 1);
    if (isSnowy) {
      const reach = Math.max(0, snowLine - top) * (0.62 + here * 0.9);
      const cover = clamp((reach - depth) / 7 + 0.5) * (reach > 2 ? 1 : 0);
      if (cover > 0) color = mix(color, mix(coldSnow, snow, clamp(light * 1.5 - 0.12)), cover);
    }
    return mix(color, haze, clamp(depth / (look === "ridge" ? 150 : 190)) ** (look === "ridge" ? 0.9 : 1.3) * (look === "ridge" ? 0.95 : 0.8));
  });
  ctx.save();
  ctx.clip(pathOf(ink), ink.rule);
  if (look === "ridge") plantSlope(ctx, own, topAt, seed, [shiftOf(ink.fill!, -0.13, 1.5, 6), shiftOf(ink.fill!, -0.07, 1.35, 2), shiftOf(ink.fill!, 0.05, 1, -10)]);
  ctx.fillStyle = `rgb(${haze.map(each => Math.round(each * 255)).join()})`;
  if (own.bottom > area.bottom) ctx.fillRect(own.left, area.bottom - 1, own.right - own.left, own.bottom - area.bottom + 1);
  ctx.restore();
};

/** 먼 겹인지에 따라 산과 언덕을 가른다. 초록은 숲이 있는 언덕이라 부르는 쪽이 칠한다 */
export const isRidge = (ink: IInk) => !!ink.fill && !isGreen(ink.fill) && (ink.material === "peak" || ink.material === "ridge" || ink.material === "drift");

/** 옥상에 얹은 것. 물탱크, 첨탑, 뾰족지붕, 정원 가운데 하나라 건물마다 윗선이 다르다 */
const crownTower = (ctx: TPen, own: IBox, face: CanvasGradient, random: () => number) => {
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
    ctx.fillStyle = "#f08a7c";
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
      ctx.fillStyle = "#a5cfae";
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

/** 강가에 줄지어 선 나무. 도시 발치를 덮는다 */
const lineBank = (ctx: TPen, { left, right }: IBox, foot: number) => {
  const random = seeded(133);
  for (let x = left + 26; x < right - 26; x += 9 + random() * 15) {
    const size = 6 + random() * 7;
    for (const [dx, dy, r, color] of [[0, 0, 1, "#8fc3a4"], [0.24, -0.3, 0.68, "#abd8ae"], [0.4, -0.52, 0.32, "#cdeab8"]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + size * dx, foot - size * 0.66 + size * dy, size * r, size * 0.92 * r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/** 강 건너 도시. 건물마다 해가 드는 오른쪽 면과 그늘진 왼쪽 면을 가르고, 뒤에 흐린 건물을 한 줄 더 세운다 */
export const paintCity = (ctx: TPen, inks: IInk[]) => {
  const box = boxOf(inks);
  const random = seeded(71);
  const foot = 478;
  for (let x = box.left + 20; x < box.right - 60; ) {
    const [width, height] = [34 + random() * 46, 60 + random() * 130];
    const color = ctx.createLinearGradient(0, foot - height, 0, foot);
    color.addColorStop(0, "rgba(176, 200, 232, 0.78)");
    color.addColorStop(1, "rgba(222, 236, 246, 0.5)");
    ctx.fillStyle = color;
    ctx.fillRect(x, foot - height, width, height);
    if (random() > 0.6) ctx.fillRect(x + width * 0.4, foot - height - 16, 3, 16);
    x += width + random() * 34;
  }
  for (const ink of inks) {
    const path = pathOf(ink);
    const own = boxOf([ink]);
    const [width, height] = [own.right - own.left, own.bottom - own.top];
    if (ink.fill && ink.area > 2600 && height > 50 && width < 160 && !isGreen(ink.fill)) {
      const face = ctx.createLinearGradient(0, own.top, 0, own.bottom);
      face.addColorStop(0, shiftOf(ink.fill, -0.05, 1.55));
      face.addColorStop(0.7, shiftOf(ink.fill, 0.02, 1));
      face.addColorStop(1, shiftOf(ink.fill, 0.06, 0.7));
      ctx.fillStyle = face;
      ctx.fill(path);
      ctx.save();
      ctx.clip(path);
      const side = ctx.createLinearGradient(own.left, 0, own.right, 0);
      side.addColorStop(0, "rgba(64, 84, 146, 0.34)");
      side.addColorStop(0.34, "rgba(64, 84, 146, 0.1)");
      side.addColorStop(0.36, "rgba(255, 255, 255, 0)");
      side.addColorStop(1, "rgba(255, 250, 226, 0.5)");
      ctx.fillStyle = side;
      ctx.fillRect(own.left, own.top, width, height);
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      ctx.fillRect(own.left, own.top, width, 3);
      ctx.fillStyle = "rgba(64, 84, 146, 0.2)";
      ctx.fillRect(own.left, own.top + 3, width, 3.5);
      ctx.restore();
      crownTower(ctx, own, face, random);
      continue;
    }
    if (ink.fill) {
      ctx.globalAlpha = ink.fillOpacity;
      ctx.fillStyle = ink.fill === "#eef3fa" ? "#e3f2ff" : ink.fill;
      ctx.fill(path, ink.rule);
      if (isGreen(ink.fill)) {
        const turf = ctx.createLinearGradient(0, own.top, 0, own.bottom);
        turf.addColorStop(0, "rgba(240, 250, 180, 0.4)");
        turf.addColorStop(1, "rgba(48, 120, 104, 0.24)");
        ctx.fillStyle = turf;
        ctx.fill(path, ink.rule);
      }
      ctx.globalAlpha = 1;
    } else if (ink.stroke) {
      ctx.globalAlpha = ink.strokeOpacity;
      ctx.strokeStyle = lineOf("#b6c6de");
      ctx.lineWidth = Math.min(2, ink.width);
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
  const [lit, shade, crack, warm, moss] = [shiftOf(rock.fill, 0.1, 0.8, -20), shiftOf(rock.fill, -0.2, 1.25, 30), shiftOf(rock.fill, -0.34, 1.4, 40), "#d3c3a2", "#86b566"].map(rgbOf) as [TRgb, TRgb, TRgb, TRgb, TRgb];
  const LEDGE = 54;
  /** 켜켜이 쌓인 바위 층. 층마다 앞으로 불룩하고 그 아래가 움푹하다 */
  const layerAt = (x: number, y: number) => (y + noise(x / 170, y / 120) * 74 + noise(x / 46, y / 60) * 16) / LEDGE;
  const heightAt = (x: number, y: number) => {
    const layer = layerAt(x, y);
    const at = layer - Math.floor(layer);
    const bulge = Math.sin(Math.PI * Math.min(1, at * 1.1)) ** 0.7;
    const column = Math.floor((x + hashOf(Math.floor(layer), 3) * 90) / 82 + noise(x / 60, y / 34) * 0.5);
    return bulge * 0.62 + hashOf(column, Math.floor(layer)) * 0.5 + ridged(x / 58, y / 42, 3) * 0.55;
  };
  paintField(ctx, rock, own, (x, y) => {
    const depth = y - topAt(x);
    if (depth < -3) return undefined;
    const here = heightAt(x, y);
    const across = heightAt(x + 3, y) - here;
    const down = heightAt(x, y + 3) - here;
    const light = clamp(0.54 + Math.max(-0.5, Math.min(0.5, -across * 1.5)) + Math.max(-0.42, Math.min(0.42, down * 1.5)));
    const layer = layerAt(x, y);
    let color = light < 0.5 ? mix(shade, base, light * 2) : mix(base, lit, light * 2 - 1);
    color = mix(color, warm, hashOf(Math.floor(layer), 11) * 0.34);
    const gap = Math.abs(2 * noise((x + noise(x / 30, y / 26) * 22) / 64, y / 210 + 4) - 1);
    if (gap < 0.045) color = mix(color, crack, 0.6 * (1 - gap / 0.045));
    const at = layer - Math.floor(layer);
    if (at < 0.2 && noise(x / 74, Math.floor(layer) * 7.7) > 0.52) color = mix(color, moss, (1 - at / 0.2) * 0.75 * clamp((noise(x / 9, y / 7) - 0.2) * 2));
    color = mix(color, crack, clamp(1 - depth / 34) * 0.46);
    return mix(color, shade, clamp((y - own.bottom + 110) / 110) * 0.42);
  });

  for (const ink of rest) {
    const path = pathOf(ink);
    if (ink.fill) {
      const wall = boxOf([ink]);
      const wet = ctx.createLinearGradient(wall.left, 0, wall.right, 0);
      wet.addColorStop(0, "rgba(38, 70, 84, 0)");
      wet.addColorStop(0.2, "rgba(38, 70, 84, 0.52)");
      wet.addColorStop(0.8, "rgba(38, 70, 84, 0.52)");
      wet.addColorStop(1, "rgba(38, 70, 84, 0)");
      ctx.fillStyle = wet;
      ctx.fill(path);
    } else if (ink.stroke) drapeTurf(ctx, ink, path);
  }
};

/** 절벽 위에서 늘어진 풀. 두툼한 떼를 깔고 아래로 잎을 늘어뜨린다 */
const drapeTurf = (ctx: TPen, ink: IInk, path: Path2D) => {
  const random = seeded(Math.round(ink.points[0]!) + 97);
  const tones = [shiftOf(ink.stroke!, -0.2, 1.4, 16), shiftOf(ink.stroke!, -0.1, 1.5, 8), shiftOf(ink.stroke!, 0, 1.5, -4), shiftOf(ink.stroke!, 0.06, 1.4, -16)];
  ctx.lineCap = "round";
  ctx.strokeStyle = tones[0]!;
  ctx.lineWidth = ink.width + 4;
  ctx.stroke(path);
  const own = boxOf([ink]);
  const line = skylineOf(ink, own);
  for (const [row, tone] of [[0, 0], [1, 1], [2, 2], [3, 3]] as const)
    for (let x = own.left; x < own.right; x += 3.4) {
      const y = line[Math.min(line.length - 1, Math.max(0, Math.round(x - own.left)))]!;
      if (y >= own.bottom && own.bottom - own.top > 1) continue;
      const long = (row === 3 ? 5 : 15 - row * 3) * (0.4 + random() * 0.9) + (random() > 0.93 ? 12 : 0);
      const from = y + 5 - row * 4.4 + random() * 3;
      ctx.fillStyle = tones[tone]!;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - 2.6, from);
      ctx.quadraticCurveTo(x - 1 + (random() - 0.5) * 5, from + long * 0.7, x + (random() - 0.5) * 6, from + long);
      ctx.quadraticCurveTo(x + 2, from + long * 0.5, x + 2.6, from);
      ctx.fill();
    }
  ctx.globalAlpha = 1;
};
