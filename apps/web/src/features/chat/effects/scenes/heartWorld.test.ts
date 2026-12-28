import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beatAt, HeartWorld, MEET, PULL, type IHeart } from "./heartWorld";
import { times } from "./scene";

const seedRandom = () => {
  let seed = 7;
  vi.spyOn(Math, "random").mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
};
const placesOf = ({ hearts, bits, threads }: HeartWorld) => [...[...hearts, ...bits].flatMap(({ at, turn, squash }) => [...at, ...turn, squash]), ...threads.flatMap(({ points }) => [...points])];
const gapOf = ({ hearts }: HeartWorld) => {
  const [left, right] = hearts as [IHeart, IHeart];
  return Math.hypot(...left.at.map((value, axis) => value - right.at[axis]!)) / (left.radius + right.radius);
};

beforeEach(seedRandom);
afterEach(() => void vi.restoreAllMocks());

describe("HeartWorld", () => {
  it.each([
    ["휴대폰", 390, 844],
    ["키보드가 뜬 휴대폰", 390, 508],
    ["PC", 1440, 900],
    ["눕힌 휴대폰", 844, 390],
  ])("%s에서 떨어져 떠오른 두 하트가 때맞춰 만난다", (_, width, height) => {
    const world = new HeartWorld(width, height);
    world.advance(PULL - 0.1);
    expect(gapOf(world)).toBeGreaterThan(1.3);
    expect(world.bits).toHaveLength(0);
    world.advance(MEET + 0.1);
    expect(gapOf(world)).toBeLessThan(1.05);
    expect(world.bits).toHaveLength(20);
    world.advance(7.6);
    expect(placesOf(world).every(Number.isFinite)).toBe(true);
  });

  it("프레임이 빠져도 같은 길을 간다", () => {
    const smooth = new HeartWorld(390, 844);
    times(300, index => smooth.advance((index + 1) / 60));
    seedRandom();
    const skipped = new HeartWorld(390, 844);
    [1.3, 1.9, 5].forEach(time => skipped.advance(time));
    expect(placesOf(skipped)).toEqual(placesOf(smooth));
  });
});

describe("beatAt", () => {
  it("만나기 전과 날아오른 뒤에는 뛰지 않는다", () => expect([0, PULL, MEET, 6.4, 7.6].map(beatAt)).toEqual([0, 0, 0, 0, 0]));

  it("만나 있는 동안 한 박자에 크게 한 번, 작게 한 번 뛴다", () => {
    const beats = times(94, index => beatAt(MEET + 0.55 + (index + 0.5) / 100));
    const peaks = beats.filter((beat, index) => beat > 0.3 && beat > (beats[index - 1] ?? 0) && beat >= (beats[index + 1] ?? 0));
    expect(peaks).toHaveLength(2);
    expect(peaks[0]).toBeGreaterThan(peaks[1]!);
  });
});
