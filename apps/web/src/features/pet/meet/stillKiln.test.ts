import { describe, expect, it } from "vitest";
import type { IInk } from "@/features/pet/ink";
import { isPlain, tilesOf } from "./stillKiln";

describe("tilesOf", () => {
  it("좁은 그림은 한 장으로 굽고, 선 끝이 잘리지 않게 둘레를 조금 더 굽는다", () => {
    const [tile, ...rest] = tilesOf({ left: 10, top: -20, right: 110, bottom: 30 }, 2);
    expect(rest).toEqual([]);
    expect(tile).toEqual({ left: 7, top: -23, width: 106, height: 56, pixelWidth: 212, pixelHeight: 112 });
  });

  it("넓은 그림은 화소 경계에서 나눠서 이은 자리가 빈틈없이 맞닿는다", () => {
    const tiles = tilesOf({ left: 0, top: 0, right: 1000, bottom: 10 }, 2.4, 1000);
    expect(tiles.map(tile => tile.pixelWidth)).toEqual([1000, 1000, 415]);
    for (const [index, tile] of tiles.entries()) {
      if (index > 0) expect(tile.left).toBeCloseTo(tiles[index - 1]!.left + tiles[index - 1]!.width, 6);
      expect(Number.isInteger(Math.round((tile.left - tiles[0]!.left) * 2.4 * 1e6) / 1e6)).toBe(true);
    }
    expect(tiles.at(-1)!.left + tiles.at(-1)!.width).toBeGreaterThanOrEqual(1003);
  });

  it("아주 작은 그림도 한 화소는 굽는다", () => {
    expect(tilesOf({ left: 0, top: 0, right: 0, bottom: 0 }, 0.01)[0]).toMatchObject({ pixelWidth: 1, pixelHeight: 1 });
  });
});

describe("isPlain", () => {
  const inks = (count: number) => Array.from({ length: count }, () => ({}) as IInk);
  const wide = { left: 0, top: 0, right: 1700, bottom: 200 };

  it("넓게 칠한 선 몇 개는 굽지 않는다", () => {
    expect(isPlain(inks(2), wide, 2.4)).toBe(true);
  });

  it("넓어도 선이 많으면 굽는다", () => {
    expect(isPlain(inks(40), wide, 2.4)).toBe(false);
  });

  it("작은 그림은 선이 적어도 굽는다", () => {
    expect(isPlain(inks(2), { left: 0, top: 0, right: 120, bottom: 90 }, 2.4)).toBe(false);
  });
});
