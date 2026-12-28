import { describe, expect, it } from "vitest";
import { heartOutline, KINDS, SHOW } from "./shells";

describe("heartOutline", () => {
  const points = heartOutline(104);

  it("점 사이가 고르다", () => {
    const gaps = points.map(([x, y], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length]!;
      return Math.hypot(nextX - x, nextY - y);
    });
    // 위아래 뾰족한 자리에서는 질러가서 조금 짧아진다.
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.6);
  });

  it("-1~1 안에 좌우가 같게 놓인다", () => {
    expect(points.flat().every(value => Math.abs(value) <= 1)).toBe(true);
    expect(points.reduce((sum, [x]) => sum + x, 0)).toBeCloseTo(0, 1);
  });
});

describe("SHOW", () => {
  it("별마다 셰이더가 읽는 값 열한 개를 채운다", () => {
    for (const { stars } of Object.values(KINDS)) expect(new Set(stars().map(star => star.length))).toEqual(new Set([11]));
  });

  it("하트가 터지는 동안 다른 폭죽을 새로 쏘지 않는다", () => {
    const heart = SHOW.find(({ kind }) => kind === "heart")!;
    expect(SHOW.filter(shell => shell !== heart && shell.at > heart.at - 1 && shell.at < heart.at + 1)).toEqual([]);
  });
});
