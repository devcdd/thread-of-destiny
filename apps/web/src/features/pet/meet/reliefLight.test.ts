import { describe, expect, it } from "vitest";
import type { ISheet } from "./landPainter";
import { lampCasts } from "./lampCasts";
import { gloomLight, nightLight, type IPool } from "./nightPainter";
import { createStampList, poolUniforms } from "./reliefLight";

const VIEW = { left: 0, right: 400, top: 0, bottom: 900 };
const pool = (x: number, more: Partial<IPool> = {}): IPool => ({ x, y: 500, r: 100, tint: "255, 255, 255", strength: 0.5, from: 480, ...more });
const penOf = (globalAlpha = 1) => ({ globalAlpha, getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: -100 }) }) as unknown as CanvasRenderingContext2D;
const SHEET = { box: { left: 0, top: 0, right: 10, bottom: 10 }, image: {} } as unknown as ISheet;

describe("createStampList", () => {
  it("장소를 그리는 canvas에 찍은 그림만 순서대로 받아 적는다", () => {
    const pen = penOf();
    const { list, follower } = createStampList(pen);
    follower.ground(pen, 300, ["#ffffff", "#000000"]);
    follower.stamp(pen, SHEET, true);
    follower.stamp(penOf(), SHEET, false);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ top: 500 });
    expect(list[1]).toMatchObject({ sheet: SHEET, isFlat: true });
  });

  it("물에 비친 모습처럼 옅게 찍은 그림은 빼놓는다", () => {
    const pen = penOf(0.3);
    const { list, follower } = createStampList(pen);
    follower.stamp(pen, SHEET, false);
    expect(list).toEqual([]);
  });
});

describe("poolUniforms", () => {
  it("화면에 닿지 않는 불빛은 세지 않고, 선 자리를 모르는 불빛은 깊이를 음수로 넘긴다", () => {
    const { u_poolCount, u_lamps } = poolUniforms([pool(200), pool(900), pool(-300), pool(450, { ground: 640 })], VIEW);
    expect(u_poolCount).toBe(2);
    expect([...(u_lamps as Float32Array).slice(0, 8)]).toEqual([480, -1, 1, 1, 480, 640, 1, 1]);
  });

  it("셰이더가 세는 것보다 불빛이 많으면 크고 센 것부터 넘긴다", () => {
    const { u_poolCount, u_pools } = poolUniforms([...Array.from({ length: 30 }, (_, i) => pool(i * 10, { r: 20 })), pool(200, { r: 300 })], VIEW);
    expect(u_poolCount).toBe(24);
    expect((u_pools as Float32Array)[2]).toBe(300);
  });
});

describe("장면에 곱하는 빛", () => {
  it("어둡지 않으면 제 색 그대로고, 밤이 들수록 발밑부터 어두워진다", () => {
    const face = { x: 200, y: 500 };
    expect(nightLight(0, face, []).sky.flat()).toEqual(Array.from({ length: 9 }, () => 1));
    const { sky } = nightLight(0.46, face, []);
    expect(sky[2]![0]).toBeLessThan(sky[0]![0]);
  });

  it("밤의 달빛은 물건의 제 색이 남을 만큼만 푸르다", () => {
    for (const [red, , blue] of nightLight(0.46, { x: 200, y: 500 }, []).sky) expect(blue / red).toBeLessThan(1.6);
  });

  it("바닥에 놓인 등의 빛은 등이 선 자리에 누운 타원이고, 높이 걸린 등의 빛은 동그랗다", () => {
    const glow = { x: 10, r: 80, tint: "255, 0, 0", strength: 0.5, ground: 600 };
    const [, low, high] = nightLight(0.46, { x: 200, y: 500 }, [{ ...glow, y: 560 }, { ...glow, y: 420 }]).pools;
    expect(low!.y).toBe(600);
    expect(low!.flat).toBeLessThan(1);
    expect(high!.flat).toBeUndefined();
  });

  it("비 오는 낮에는 작은 불빛을 빼고 등이 선 자리를 그대로 넘긴다", () => {
    const { sky, pools } = gloomLight("#ff8000", [
      { x: 10, y: 20, r: 100, tint: "255, 0, 0", strength: 2, ground: 190 },
      { x: 10, y: 20, r: 10, tint: "255, 0, 0", strength: 1 },
    ]);
    expect(sky[0]).toEqual([1, 128 / 255, 0]);
    expect(pools).toEqual([{ x: 10, y: 30, r: 150, tint: "255, 0, 0", strength: 0.75, from: 20, ground: 190 }]);
  });
});

describe("lampCasts", () => {
  const lamp = { x: 200, y: 440, r: 100, tint: "255, 200, 120", strength: 0.6, ground: 500 };

  it("그림자는 등불의 반대쪽으로 눕는다", () => {
    const [right] = lampCasts([lamp], 260, 500);
    expect(right!.across).toBeGreaterThan(0);
    const [front] = lampCasts([lamp], 200, 550);
    expect(front!.down).toBeGreaterThan(0);
    const [behind] = lampCasts([lamp], 200, 450);
    expect(behind!.down).toBeLessThan(0);
  });

  it("먼 등불은 그림자를 만들지 않고, 가까운 둘까지만 만든다", () => {
    expect(lampCasts([lamp], 900, 500)).toEqual([]);
    expect(lampCasts([lamp, { ...lamp, x: 180 }, { ...lamp, x: 160 }], 260, 520)).toHaveLength(2);
  });
});
