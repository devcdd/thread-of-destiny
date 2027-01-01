import { describe, expect, it } from "vitest";
import { choose, partOf, type IMoment, type IOption } from "./choose";

const options: IOption[] = [
  { key: "pause", kind: "pause", family: "rest", weight: 1 },
  { key: "sit doze", kind: "sit", family: "rest", weight: 1, tags: ["sleepy"] },
  { key: "water a", kind: "water", family: "thing", weight: 1, tags: ["water"] },
  { key: "water b", kind: "water", family: "thing", weight: 1, tags: ["water"] },
  { key: "snack", kind: "snack", family: "thing", weight: 1, tags: ["eat"] },
  { key: "stretch", kind: "stretch", family: "alone", weight: 1, tags: ["wake"] },
];
const calm: IMoment = { hour: 14, weather: "clear", mind: { fullness: 80, energy: 80, happiness: 80 } };

/** 난수를 고르게 훑어서 저마다 몇 번 뽑히는지 센다 */
const sweep = (moment: IMoment, past: readonly IOption[] = []) => {
  const counts: Record<string, number> = {};
  for (let i = 0; i < 40; i++) {
    for (let j = 0; j < 40; j++) {
      const rolls = [(i + 0.5) / 40, (j + 0.5) / 40];
      const { key } = choose(options, past, moment, () => rolls.shift()!)!;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return counts;
};

describe("choose", () => {
  it("방금 물을 줬으면 다른 화분에도 주지 않는다", () => {
    const counts = sweep(calm, [options[2]!]);
    expect(counts["water a"]).toBeUndefined();
    expect(counts["water b"]).toBeUndefined();
  });

  it("일을 둘 잇달아 했으면 쉬는 쪽으로 기운다", () => {
    const restOf = (counts: Record<string, number>) => (counts.pause ?? 0) + (counts["sit doze"] ?? 0);
    expect(restOf(sweep(calm, [options[4]!, options[5]!]))).toBeGreaterThan(restOf(sweep(calm)) * 1.3);
  });

  it("배고프면 먹을 것을, 밤이거나 졸리면 조는 것을 더 고른다", () => {
    const usual = sweep(calm);
    expect(sweep({ ...calm, mind: { ...calm.mind, fullness: 20 } }).snack).toBeGreaterThan(usual.snack!);
    expect(sweep({ ...calm, hour: 23 })["sit doze"]).toBeGreaterThan(usual["sit doze"]!);
    expect(sweep({ ...calm, mind: { ...calm.mind, energy: 20 } })["sit doze"]).toBeGreaterThan(usual["sit doze"]!);
  });

  it("할 것이 하나뿐이면 방금 했어도 그것을 준다", () => {
    expect(choose([options[2]!], [options[2]!], calm, () => 0.5)).toBe(options[2]);
    expect(choose([], [], calm, () => 0.5)).toBeUndefined();
  });
});

it("하루를 아침, 낮, 저녁, 밤으로 나눈다", () => {
  expect([4, 5, 11, 18, 22].map(partOf)).toEqual(["night", "morning", "day", "evening", "night"]);
});
