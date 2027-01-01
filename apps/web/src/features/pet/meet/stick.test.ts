import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStick, STICK_REACH, type IStickSpot } from "./stick";

const open = (canSteer = true) => {
  const steers: [number, number][] = [];
  const taps: [number, number][] = [];
  const draws: (IStickSpot | undefined)[] = [];
  const state = { canSteer };
  const stick = createStick({
    canSteer: () => state.canSteer,
    onSteer: (dx, dy) => steers.push([dx, dy]),
    onTap: (x, y) => taps.push([x, y]),
    onDraw: spot => draws.push(spot),
    now: () => Date.now(),
  });
  return { stick, steers, taps, draws, state };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createStick", () => {
  it("톡 누르면 조이스틱이 나오지 않고 누른 자리를 넘긴다", () => {
    const { stick, steers, taps, draws } = open();
    stick.down(1, 100, 200);
    vi.advanceTimersByTime(120);
    stick.move(1, 104, 203);
    stick.up(1);
    vi.advanceTimersByTime(1000);
    expect(taps).toEqual([[100, 200]]);
    expect(draws).toEqual([]);
    expect(steers).toEqual([]);
  });

  it("끌면 기다리지 않고 누른 자리에 나와서 그 방향으로 걷는다", () => {
    const { stick, steers, draws } = open();
    stick.down(1, 100, 200);
    stick.move(1, 112, 200);
    expect(draws.at(-1)).toMatchObject({ x: 100, y: 200, dx: 12, dy: 0 });
    expect(steers.at(-1)![0]).toBeGreaterThan(0.3);
    expect(steers.at(-1)![1]).toBe(0);
    stick.move(1, 100 + STICK_REACH, 200);
    expect(steers.at(-1)).toEqual([1, 0]);
  });

  it("끌고 나서 떼면 멈추고 누르기로 치지 않는다", () => {
    const { stick, steers, taps, draws } = open();
    stick.down(1, 100, 200);
    stick.move(1, 130, 200);
    stick.move(1, 100, 200);
    stick.up(1);
    expect(steers.at(-1)).toEqual([0, 0]);
    expect(draws.at(-1)).toBeUndefined();
    expect(taps).toEqual([]);
  });

  it("가만히 대고 있으면 조이스틱이 나오고, 오래 있다 떼면 누르기가 아니다", () => {
    const { stick, taps, draws, steers } = open();
    stick.down(1, 100, 200);
    vi.advanceTimersByTime(250);
    expect(draws).toEqual([{ x: 100, y: 200, dx: 0, dy: 0 }]);
    vi.advanceTimersByTime(600);
    stick.up(1);
    expect(draws.at(-1)).toBeUndefined();
    expect(taps).toEqual([]);
    expect(steers).toEqual([]);
  });

  it("조금 느리게 눌렀다 떼어도 누르기로 친다", () => {
    const { stick, taps } = open();
    stick.down(1, 100, 200);
    vi.advanceTimersByTime(300);
    stick.up(1);
    expect(taps).toEqual([[100, 200]]);
  });

  it("손가락이 멀리 나가면 가운데가 따라와서, 조금만 되돌려도 돌아선다", () => {
    const { stick, steers, draws } = open();
    stick.down(1, 100, 200);
    stick.move(1, 300, 200);
    const { x, dx } = draws.at(-1)!;
    expect(x).toBeGreaterThan(200);
    expect(dx).toBe(STICK_REACH);
    stick.move(1, 230, 200);
    expect(steers.at(-1)![0]).toBeLessThan(0);
  });

  it("두 번째 손가락은 조이스틱을 뺏지 못하고 누르기로도 치지 않는다", () => {
    const { stick, steers, taps } = open();
    stick.down(1, 100, 200);
    stick.move(1, 140, 200);
    stick.down(2, 300, 400);
    stick.move(2, 300, 300);
    stick.up(2);
    expect(steers.at(-1)).toEqual([1, 0]);
    expect(taps).toEqual([]);
    stick.up(1);
    expect(steers.at(-1)).toEqual([0, 0]);
  });

  it("drop하면 멈추고, 대고 있던 손가락은 떼었다 다시 댈 때까지 듣지 않는다", () => {
    const { stick, steers, taps } = open();
    stick.down(1, 100, 200);
    stick.move(1, 140, 200);
    stick.drop();
    expect(steers.at(-1)).toEqual([0, 0]);
    const count = steers.length;
    stick.move(1, 60, 200);
    stick.up(1);
    expect(steers).toHaveLength(count);
    expect(taps).toEqual([]);
    stick.down(1, 50, 50);
    stick.move(1, 50, 90);
    expect(steers.at(-1)).toEqual([0, 1]);
  });

  it("브라우저가 손짓을 가져가면 멈추고 누르기로 치지 않는다", () => {
    const { stick, steers, taps } = open();
    stick.down(1, 100, 200);
    stick.cancel(1);
    expect(taps).toEqual([]);
    expect(steers).toEqual([]);
    stick.down(1, 100, 200);
    stick.move(1, 100, 260);
    stick.cancel(1);
    expect(steers.at(-1)).toEqual([0, 0]);
  });

  it("걸을 수 없을 때는 조이스틱이 나오지 않고 누르기만 받는다", () => {
    const { stick, steers, taps, draws } = open(false);
    stick.down(1, 100, 200);
    stick.move(1, 160, 200);
    stick.up(1);
    stick.down(1, 30, 40);
    vi.advanceTimersByTime(300);
    stick.up(1);
    expect(draws).toEqual([]);
    expect(steers).toEqual([]);
    expect(taps).toEqual([[30, 40]]);
  });
});
