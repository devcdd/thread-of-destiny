import { random, times } from "./scene";

const WARM = ["255, 206, 138", "255, 188, 112", "255, 224, 176"];
const COOL = ["196, 218, 255", "176, 206, 255"];
const DARK = "#080c1b";
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

type TContext = CanvasRenderingContext2D;

/** 창문 불빛. 층마다 켜진 정도를 다르게 해서 바둑판처럼 보이지 않게 한다 */
const drawWindows = (context: TContext, x: number, top: number, width: number, bottom: number, { density = 0.3, gap = 2.6, colors = WARM, light = 1 }: { density?: number; gap?: number; colors?: readonly string[]; light?: number } = {}) => {
  for (let y = top + 2; y < bottom - 2; y += gap) {
    const busy = Math.random() < 0.14 ? density * 2.6 : density * random(0.3, 1.3);
    for (let at = x + 1.2; at < x + width - 1.4; at += gap * 0.82) {
      if (Math.random() > busy) continue;
      context.fillStyle = `rgba(${pick(colors)}, ${(random(0.25, 0.95) * light).toFixed(2)})`;
      context.fillRect(at, y, 1.15, 1.15);
    }
  }
};

const glow = (context: TContext, x: number, y: number, radius: number, color: string, alpha = 1) => {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${color}, ${alpha})`);
  gradient.addColorStop(0.25, `rgba(${color}, ${alpha * 0.4})`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const drawRidge = (context: TContext, width: number, base: number, heightAt: (x: number) => number, color: string) => {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(-2, base);
  for (let x = -2; x <= width + 2; x += 2) context.lineTo(x, base - heightAt(x));
  context.lineTo(width + 2, base);
  context.fill();
};

const drawNamsan = (context: TContext, center: number, base: number, scale: number) => {
  const hill = 30 * scale;
  drawRidge(context, center * 2 + 400, base, x => hill * Math.exp(-(((x - center) / (64 * scale)) ** 2)) + 2.2 * Math.sin(x * 0.21) + 1.4 * Math.sin(x * 0.53), "#070b18");
  const top = base - hill;
  const shaft = context.createLinearGradient(0, top - 26 * scale, 0, top);
  shaft.addColorStop(0, "#7fd0e8");
  shaft.addColorStop(1, "#23405e");
  context.fillStyle = shaft;
  context.fillRect(center - 1 * scale, top - 24 * scale, 2 * scale, 26 * scale);
  context.fillStyle = "#101a30";
  context.fillRect(center - 3.4 * scale, top - 25 * scale, 6.8 * scale, 5.6 * scale);
  context.fillRect(center - 2.4 * scale, top - 28 * scale, 4.8 * scale, 3.4 * scale);
  context.fillStyle = "rgba(255, 214, 150, 0.95)";
  context.fillRect(center - 3 * scale, top - 23.4 * scale, 6 * scale, 1);
  context.fillRect(center - 2.8 * scale, top - 21.4 * scale, 5.6 * scale, 1);
  context.fillStyle = "#8fb6d6";
  context.fillRect(center - 0.45 * scale, top - 45 * scale, 0.9 * scale, 18 * scale);
  glow(context, center, top - 22 * scale, 11 * scale, "120, 200, 255", 0.5);
  glow(context, center, top - 45 * scale, 4, "255, 70, 60", 1);
};

/** 위로 갈수록 가늘어지는 롯데월드타워 */
const drawLotte = (context: TContext, center: number, base: number, scale: number) => {
  const tall = 104 * scale;
  const half = (up: number) => (8.4 - 5.6 * up ** 1.7) * scale;
  context.fillStyle = "#0b1226";
  context.beginPath();
  context.moveTo(center - half(0), base);
  for (let up = 0; up <= 1; up += 0.05) context.lineTo(center - half(up), base - tall * up);
  for (let up = 1; up >= 0; up -= 0.05) context.lineTo(center + half(up), base - tall * up);
  context.fill();
  for (let up = 0.04; up < 0.9; up += 0.021) {
    const [y, wide] = [base - tall * up, half(up)];
    for (let x = -wide + 1.2; x < wide - 1; x += 1.9) {
      if (Math.random() > 0.42) continue;
      context.fillStyle = `rgba(${pick(Math.random() < 0.7 ? WARM : COOL)}, ${random(0.25, 0.8).toFixed(2)})`;
      context.fillRect(center + x, y, 1.05, 1.05);
    }
  }
  // 꼭대기는 양쪽으로 갈라져 있고 불이 들어온다.
  context.fillStyle = "rgba(210, 228, 255, 0.95)";
  context.fillRect(center - half(0.93), base - tall, 0.9, tall * 0.12);
  context.fillRect(center + half(0.93) - 0.9, base - tall, 0.9, tall * 0.12);
  glow(context, center, base - tall * 0.95, 13 * scale, "170, 205, 255", 0.55);
};

const drawSixtyThree = (context: TContext, center: number, base: number, scale: number) => {
  const [tall, half] = [58 * scale, 5 * scale];
  const face = context.createLinearGradient(center - half, 0, center + half, 0);
  face.addColorStop(0, "#1a1512");
  face.addColorStop(0.45, "#2c2118");
  face.addColorStop(1, "#110f10");
  context.fillStyle = face;
  context.beginPath();
  context.moveTo(center - half * 1.35, base);
  context.quadraticCurveTo(center - half, base - tall * 0.35, center - half, base - tall);
  context.lineTo(center + half, base - tall);
  context.quadraticCurveTo(center + half, base - tall * 0.35, center + half * 1.35, base);
  context.fill();
  drawWindows(context, center - half, base - tall, half * 2, base, { density: 0.34, gap: 2.3, light: 0.8 });
  context.fillStyle = "rgba(255, 200, 120, 0.9)";
  context.fillRect(center - half, base - tall, half * 2, 1);
};

/** 아치가 이어진 다리. 가로등이 줄지어 물에 길게 비친다 */
const drawBridge = (context: TContext, from: number, to: number, base: number, scale: number) => {
  const deck = base - 8 * scale;
  const span = 46 * scale;
  context.strokeStyle = "#1a2138";
  context.fillStyle = DARK;
  for (let x = to; x > from; x -= span) {
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, deck);
    context.quadraticCurveTo(x - span / 2, deck - 17 * scale, x - span, deck);
    context.stroke();
    context.lineWidth = 0.6;
    for (let k = 1; k < 8; k += 1) {
      const ratio = k / 8;
      const rise = 17 * scale * 2 * ratio * (1 - ratio);
      context.beginPath();
      context.moveTo(x - span * ratio, deck);
      context.lineTo(x - span * ratio, deck - rise);
      context.stroke();
      context.fillStyle = "rgba(150, 200, 255, 0.75)";
      context.fillRect(x - span * ratio - 0.5, deck - rise - 0.6, 1, 1);
    }
    context.fillStyle = DARK;
    context.fillRect(x - 1.6 * scale, deck, 3.2 * scale, base - deck);
  }
  context.fillRect(from, deck - 0.8, to - from, 2.8 * scale);
  for (let x = to - 3; x > from; x -= 8.4 * scale) {
    glow(context, x, deck - 3.4, 4.2, "255, 196, 116", 0.95);
    context.fillStyle = "rgba(255, 226, 178, 1)";
    context.fillRect(x - 0.6, deck - 4, 1.2, 1.2);
  }
};

/** 한강 건너로 보이는 서울 야경. 아래 끝이 강물이고 크기는 CSS px이다 */
export const drawSkyline = (width: number, height: number, ratio: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d")!;
  context.scale(ratio, ratio);
  const scale = height / 126;
  const phase = Math.random() * 9;
  drawRidge(context, width, height, x => (24 + 9 * Math.sin(x * 0.013 + phase) + 5 * Math.sin(x * 0.037 + phase * 2) + 2 * Math.sin(x * 0.09)) * scale, "rgba(20, 24, 50, 0.85)");
  drawNamsan(context, width * 0.29, height, scale);
  for (const { step, tall, density, color, light } of [
    { step: 7, tall: [10, 34], density: 0.16, color: "#0d1329", light: 0.55 },
    { step: 11, tall: [6, 25], density: 0.32, color: DARK, light: 1 },
  ] as const) {
    for (let x = random(-8, 0); x < width; ) {
      const wide = random(step * 0.7, step * 1.7) * scale;
      const isHill = Math.abs(x + wide / 2 - width * 0.29) < 42 * scale;
      const top = height - random(tall[0], tall[1]) * scale * (isHill ? 0.45 : 1);
      context.fillStyle = color;
      context.fillRect(x, top, wide, height - top);
      drawWindows(context, x, top, wide, height, { density, light, colors: Math.random() < 0.22 ? COOL : WARM });
      if (Math.random() < 0.1) glow(context, x + wide / 2, top - 1, 2.6, "255, 76, 66", 0.9);
      x += wide + random(-1, 4);
    }
  }
  drawSixtyThree(context, width * 0.665, height, scale);
  drawLotte(context, width * 0.87, height, scale);
  drawBridge(context, -10, width * 0.5, height, scale);
  // 강변도로 가로등
  times(Math.ceil((width * 0.5) / 9), index => glow(context, width * 0.5 + index * 9 + random(-1.5, 1.5), height - 2.4, 3.6, pick(WARM), random(0.5, 0.95)));
  return canvas;
};
