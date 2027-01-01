import { describe, expect, it, vi } from "vitest";
import { M } from "@/features/pet/body.js";
import type { IInk } from "@/features/pet/ink";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { handSpotOf, petSpotOf, scaleAt, type IToy, type TOutdoorId } from "@/features/pet/meet/venues";
import { HEIGHT_RANGE, statureOf } from "@/features/pet/stature";
import { BUTTERFLY_HOMES, flightOf } from "./butterflies";
import { BUTTERFLY_SPAN } from "./flyers";
import { createMind, CRITTERS, PET_SECONDS } from "./index";
import { carriedBy, createPen } from "./puppet";
import type { ICritter } from "./types";

const AT = { x: 0, ground: 700 };
const STEP = 1 / 60;

const run = (mind: ReturnType<typeof createMind>, seconds: number, x?: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += STEP) {
    mind.update(STEP, AT, x === undefined ? [] : [{ x, ground: 700 }]);
    each?.();
  }
  return mind;
};

/** 장소의 놀 것과 그 자리에 선 동물. side가 -1이면 거꾸로 세웠다 */
const SPOTS: Record<string, readonly [critter: keyof typeof CRITTERS, side: 1 | -1]> = {
  cat: ["cat", 1],
  sheepA: ["sheep", 1],
  sheepB: ["sheep", -1],
  rabbit: ["rabbit", 1],
  penguin: ["penguin", 1],
  capybara: ["capybara", 1],
  gull: ["gull", 1],
  frog: ["frog", 1],
};
const pets: IToy[] = Object.values(OUTDOORS).flatMap(({ toys }) => toys.filter(({ kind }) => kind === "pet"));

describe("쓰다듬을 자리", () => {
  it("놀 것에 적은 자리가 그림의 머리와 등에 맞는다", () => {
    expect(pets.map(({ id }) => id).sort()).toEqual(Object.keys(SPOTS).sort());
    for (const { id, touch } of pets) {
      const [name, side] = SPOTS[id]!;
      const critter: ICritter = CRITTERS[name];
      for (const part of ["head", "back"] as const) {
        const [x, y] = critter.touch![part];
        expect(Math.abs(touch![part][0] - x * critter.k * side), `${id}의 ${part} 가로`).toBeLessThanOrEqual(1);
        expect(Math.abs(touch![part][1] + y * critter.k), `${id}의 ${part} 높이`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("손은 머리와 등 가운데 내 쪽에 가까운 데로 간다", () => {
    const sheep = pets.find(({ id }) => id === "sheepA")!;
    expect(handSpotOf(sheep, sheep, 1)).toEqual(petSpotOf(sheep.touch!, sheep, "back"));
    expect(handSpotOf(sheep, sheep, -1)).toEqual(petSpotOf(sheep.touch!, sheep, "head"));
  });
});

describe("쓰다듬는 손이 따라갈 자리", () => {
  const spots = Object.entries<ICritter>(CRITTERS).filter(([, { touch }]) => touch);

  it("관절을 차례로 따라가 옮겨 간다", () => {
    const [x, y] = carriedBy([[[10, 0], { x: 1 }], [[10, -10], { turn: Math.PI / 2 }]], [10, -20]);
    expect(x).toBeCloseTo(21);
    expect(y).toBeCloseTo(-10);
  });

  it.each(spots)("%s의 머리는 쓰다듬으면 움직이되 그림에서 크게 벗어나지 않는다", (_, critter) => {
    const mind = run(createMind({ ...critter.mind, seed: 3, isStill: true }), 1, 40);
    const at = () => carriedBy(critter.limbs!(mind).head, critter.touch!.head);
    const before = at();
    mind.stroke(3, 1);
    let farthest = 0;
    run(mind, 2, 40, () => (farthest = Math.max(farthest, Math.hypot(at()[0] - before[0], at()[1] - before[1]))));
    expect(farthest * critter.k).toBeGreaterThan(0.5);
    expect(farthest * critter.k).toBeLessThan(20);
  });
});

describe("createMind", () => {
  const plan = { seed: 4, idles: [{ name: "wash", seconds: 2 }] };

  it("다가온 사람을 쳐다보고 멀리 있는 사람은 보지 않는다", () => {
    expect(run(createMind({ ...plan, isStill: true }), 2, 80).look).toBeGreaterThan(0.8);
    expect(run(createMind({ ...plan, isStill: true }), 2, -80).look).toBeLessThan(-0.8);
    const alone = run(createMind({ ...plan, isStill: true }), 2, 600);
    expect(alone.near).toBeLessThan(0.05);
    expect(Math.abs(alone.look)).toBeLessThan(0.05);
  });

  it("쓰다듬는 동안 눈을 감고, 손을 떼면 기분이 좋다가 돌아온다", () => {
    const mind = run(createMind({ ...plan, isStill: true }), 1, -40);
    mind.stroke(PET_SECONDS, -1);
    run(mind, 0.6, -40);
    expect(mind.pet).toBeGreaterThan(0.8);
    expect(mind.lid).toBeGreaterThan(0.8);
    expect(mind.side).toBe(-1);
    run(mind, 2, -40);
    expect(mind.pet).toBeLessThan(0.1);
    expect(mind.glad).toBeGreaterThan(0.5);
    run(mind, 6, -40);
    expect(mind.glad).toBeLessThan(0.05);
  });

  it("안무가 넘긴 시간만큼 쓰다듬는다", () => {
    const mind = createMind({ ...plan, isStill: true });
    mind.stroke(4, 1);
    run(mind, 3.8);
    expect(mind.isPetted).toBe(true);
    run(mind, 0.4);
    expect(mind.isPetted).toBe(false);
  });

  it("쓰다듬기 시작하면 하던 딴짓을 마무리하고 새로 시작하지 않는다", () => {
    const mind = createMind({ ...plan, rest: [0.1, 0.2] });
    while (!mind.isIdling) run(mind, STEP);
    run(mind, 0.5);
    mind.stroke(3, 1);
    run(mind, 0.5);
    run(mind, 2, undefined, () => expect(mind.isIdling).toBe(false));
  });

  it("손을 내밀면 하던 딴짓을 마무리하고 기다린다", () => {
    const mind = createMind({ ...plan, rest: [0.1, 0.2] });
    while (!mind.isIdling) run(mind, STEP);
    run(mind, 0.5, undefined, () => mind.greet());
    run(mind, 1, undefined, () => {
      mind.greet();
      expect(mind.isIdling).toBe(false);
    });
  });

  it("움직임 줄이기를 켜면 딴짓을 하지 않고 숨도 멈춘다", () => {
    const mind = createMind({ ...plan, rest: [0.1, 0.2], isStill: true });
    run(mind, 5, undefined, () => {
      expect(mind.isIdling).toBe(false);
      expect(mind.breath).toBe(0);
    });
  });

  it("씨앗이 다르면 딴짓을 하는 때가 다르다", () => {
    const firstOf = (seed: number) => {
      const mind = createMind({ ...plan, seed });
      let t = 0;
      for (; !mind.isIdling; t += STEP) run(mind, STEP);
      return t;
    };
    expect(Math.abs(firstOf(1900) - firstOf(2084))).toBeGreaterThan(0.2);
  });
});

it("동물마다 어느 딴짓을 하고 쓰다듬어도 그릴 부위가 있다", () => {
  const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn() } as unknown as CanvasRenderingContext2D;
  for (const [name, critter] of Object.entries<ICritter>(CRITTERS)) {
    const stamped = new Set<IInk[]>();
    const pen = createPen(ctx, critter.k, inks => void stamped.add(inks));
    for (const idle of critter.mind.idles) {
      const mind = createMind({ ...critter.mind, seed: 3, idles: [idle], rest: [0.1, 0.2] });
      run(mind, idle.seconds * 2, 60, () => critter.draw(pen, mind, { phase: mind.time * 5, pace: 1 }));
      mind.stroke(1, 1);
      run(mind, 2, 60, () => critter.draw(pen, mind));
    }
    for (const inks of stamped) expect(inks.length, name).toBeGreaterThan(0);
    expect(critter.still().length, name).toBeGreaterThan(5);
  }
});

describe.each(Object.keys(BUTTERFLY_HOMES) as (keyof typeof BUTTERFLY_HOMES)[])("%s의 나비", id => {
  const venue = OUTDOORS[id satisfies TOutdoorId];
  const flights = [0, 1, 2].flatMap(index => Array.from({ length: 600 }, (_, i) => flightOf(BUTTERFLY_HOMES[id], index, i * 0.25)));
  const tallOf = (ground: number) => 200 * scaleAt(venue, ground) * statureOf(HEIGHT_RANGE.min);

  it("선 사람 키의 십분의 일쯤이다", () => {
    for (const { ground } of flights) expect(BUTTERFLY_SPAN / (200 * scaleAt(venue, ground))).toBeLessThan(0.11);
  });

  it("뒤에 선 사람의 얼굴 앞을 지나지 않는다", () => {
    const above = flights.flatMap(({ ground, lift }) => {
      const top = ground - lift - BUTTERFLY_SPAN / 2;
      const stands = Array.from({ length: Math.ceil(ground - venue.floor.back) }, (_, i) => venue.floor.back + i);
      return stands.filter(at => top < at - tallOf(at) * (1 - M.chin / 200));
    });
    expect(above).toEqual([]);
  });

  it("앉거나 몸을 낮춘 사람의 얼굴 앞을 지나지 않는다", () => {
    const lows = [
      ...venue.seats.flatMap(({ x, ground, slots }) => slots.map(slot => ({ x: x + slot, ground }))),
      ...venue.toys.filter(({ kind }) => kind === "pet" || kind === "pick").flatMap(({ x, ground }) => [x - 30, x + 30].map(side => ({ x: side, ground }))),
    ];
    // 몸을 낮춘 사람의 턱 높이는 키의 삼분의 일로 잡는다.
    const covered = flights.filter(({ x, ground, lift }) => lows.some(low => low.ground < ground && Math.abs(low.x - x) < 24 && ground - lift - BUTTERFLY_SPAN / 2 < low.ground - tallOf(low.ground) * 0.33));
    expect(covered).toEqual([]);
  });
});
