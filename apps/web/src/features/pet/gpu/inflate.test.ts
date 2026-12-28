import { describe, expect, it } from "vitest";
import { blur, gridOf, inflate, type IGrid } from "./inflate";

const drawn = (width: number, height: number, isInside: (x: number, y: number) => boolean): IGrid => {
  const grid = gridOf(width, height);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) if (isInside(x, y)) grid.data[y * width + x] = 1;
  return grid;
};
const at = ({ width, data }: IGrid, x: number, y: number) => data[y * width + x]!;

describe("inflate", () => {
  it("원을 부풀리면 반구가 된다", () => {
    const R = 40;
    const ball = inflate(drawn(101, 101, (x, y) => Math.hypot(x - 50, y - 50) < R));
    for (const r of [0, 10, 20, 30]) expect(Math.abs(at(ball, 50 + r, 50) - Math.sqrt(R * R - r * r))).toBeLessThan(R * 0.08);
  });

  it("조각 바깥은 평평하다", () => {
    const { data } = inflate(drawn(64, 64, (x, y) => x > 20 && x < 40 && y > 10 && y < 50));
    expect(data[0]).toBe(0);
    expect(data[30 * 64 + 10]).toBe(0);
    expect(data.every(Number.isFinite)).toBe(true);
  });

  it("roundness를 주면 넓은 조각의 가운데가 그 높이에서 평평해진다", () => {
    const board = inflate(drawn(160, 160, (x, y) => x > 10 && x < 150 && y > 10 && y < 150), 16);
    expect(at(board, 80, 80)).toBeCloseTo(16, 0);
    expect(Math.abs(at(board, 80, 80) - at(board, 60, 80))).toBeLessThan(0.1);
    // 깎인 폭이 roundness쯤이라 가장자리에서 조금 들어온 자리는 아직 낮다.
    expect(at(board, 13, 80)).toBeLessThan(11);
  });

  it("홀수 크기와 아주 작은 조각도 푼다", () => {
    const { data } = inflate(drawn(7, 33, (x, y) => x === 3 && y > 4 && y < 28));
    expect(Math.max(...data)).toBeGreaterThan(0.9);
  });
});

describe("blur", () => {
  it("합을 지키면서 둘레로 번진다", () => {
    const dot = drawn(61, 61, (x, y) => x === 30 && y === 30);
    const soft = blur(dot, 4);
    expect(soft.data.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 4);
    expect(at(soft, 30, 30)).toBeLessThan(0.05);
    expect(at(soft, 36, 30)).toBeGreaterThan(0);
    expect(at(soft, 36, 30)).toBeCloseTo(at(soft, 30, 36), 6);
  });
});
