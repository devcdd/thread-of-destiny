import { describe, expect, it } from "vitest";
import { makeHeart } from "./heartMesh";
import { times } from "./scene";

describe("makeHeart", () => {
  const { vertices, indices } = makeHeart(26, 48);
  const points = times(vertices.length / 6, index => ({ at: [...vertices.subarray(index * 6, index * 6 + 3)], normal: [...vertices.subarray(index * 6 + 3, index * 6 + 6)] }));

  it("겉면이 향하는 쪽은 길이가 1이고 하트 바깥을 본다", () => {
    for (const { at, normal } of points) {
      expect(Math.hypot(...normal)).toBeCloseTo(1, 4);
      expect(at.reduce((sum, value, axis) => sum + value * normal[axis]!, 0)).toBeGreaterThan(0);
    }
  });

  it("위는 두 볼 사이가 파이고 아래는 뾰족하다", () => {
    const front = points.filter(({ at: [x, , z] }) => Math.abs(x!) < 0.02 && Math.abs(z!) < 0.02).map(({ at: [, y] }) => y!);
    const top = Math.max(...points.map(({ at: [, y] }) => y!));
    expect(Math.max(...front)).toBeLessThan(top - 0.1);
    expect(Math.min(...front)).toBeCloseTo(Math.min(...points.map(({ at: [, y] }) => y!)), 2);
  });

  it("삼각형은 있는 꼭짓점만 가리킨다", () => {
    expect(indices.length).toBe(26 * 48 * 6);
    expect(Math.max(...indices)).toBeLessThan(points.length);
  });
});
