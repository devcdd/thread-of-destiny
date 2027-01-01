import { describe, expect, it } from "vitest";
import { createActor, type IWorld } from "@/features/pet/actor";
import { armFaultOf } from "@/features/pet/armFaults";
import { GROUND, M, SEAT_DROP } from "@/features/pet/body.js";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { armOf, armPlacer, figureOf, frontArmsOf, palmOf, warpOf } from "@/features/pet/rig";
import { alonePose, COZY_FROM, cozyBeatAt, isCozySeat, pairedPose, sightOf, type ISeatedPair } from "./seatLife";
import { OUTDOORS } from "./venuePlans";
import { scaleAt } from "./venues";

const DT = 1 / 60;
const SEAT = "park/bench";
const APART = 92;

const sideOf = (t: number, slot: 0 | 1, [left, right]: [number, number], more: Partial<ISeatedPair> = {}) => {
  const [own, other] = slot === 0 ? [left, right] : [right, left];
  return pairedPose({ seat: SEAT, kind: "bench", sight: "sky", t, apart: APART / own, taller: other / own, isClose: true, side: slot === 0 ? 1 : -1, slot, isTalking: false, ...more }, DT);
};
/** 두 사람을 발이 같은 바닥에 있는 한 좌표로 옮겨, 둘 사이에 있는 손의 자리를 잰다 */
const handOn = (t: number, slot: 0 | 1, scales: [number, number]) => {
  const { pose, nudge } = sideOf(t, slot, scales);
  const hand = slot === 0 ? pose.right! : pose.left!;
  const scale = scales[slot];
  const drop = GROUND - SEAT_DROP;
  return { x: slot * APART + (nudge + hand.x - 100) * scale, y: (hand.y - drop) * scale };
};
const beatOf = (kind: string) => {
  for (let t = COZY_FROM; t < 200; t += 1) {
    const beat = cozyBeatAt(t, SEAT, true)!;
    if (beat.kind === kind && beat.u > 3 && beat.u < 5) return t;
  }
  throw new Error(kind);
};

describe("나란히 앉은 둘", () => {
  it("둘 다 같은 때에 같은 모습을 하고, 처음에는 기댄다", () => {
    expect(cozyBeatAt(COZY_FROM - 0.1, SEAT, true)).toBeUndefined();
    expect(cozyBeatAt(COZY_FROM, SEAT, true)?.kind).toBe("lean");
    const seen = new Set(Array.from({ length: 120 }, (_, i) => cozyBeatAt(COZY_FROM + i, SEAT, true)!.kind));
    expect([...seen].sort()).toEqual(["eyes", "hands", "lean", "view", "wrap"]);
  });

  it("다가앉으면 두 사람의 몸이 닿고, 떨어진 자리와 그네에서는 다가앉지 않는다", () => {
    for (const scales of [[1, 1], [0.84, 1.2], [1.2, 0.84]] as [number, number][]) {
      const gap = APART + sideOf(10, 1, scales).nudge * scales[1] - sideOf(10, 0, scales).nudge * scales[0];
      expect(gap / (scales[0] + scales[1])).toBeCloseTo(24, 0);
    }
    expect(sideOf(10, 0, [1, 1], { isClose: false }).nudge).toBe(0);
    const cozy = Object.values(OUTDOORS).flatMap(venue => venue.seats.filter(seat => isCozySeat(seat, scaleAt(venue, seat.ground))).map(seat => `${venue.id}/${seat.id}`));
    expect(cozy).toContain("lake/pier");
    for (const far of ["park/swing", "market/tableA", "beach/boat", "fair/carousel", "river/bike"]) expect(cozy).not.toContain(far);
  });

  it("작은 쪽이 상대 쪽으로 머리를 기대고 앞에 오며, 키가 같아도 한쪽만 기댄다", () => {
    const t = beatOf("lean");
    for (const [scales, leaner] of [[[0.84, 1.2], 0], [[1.2, 0.84], 1]] as [[number, number], 0 | 1][]) {
      const small = sideOf(t, leaner, scales).pose;
      const tall = sideOf(t, leaner === 0 ? 1 : 0, scales).pose;
      expect(small.isFront).toBe(true);
      expect(tall.isFront).toBe(false);
      expect(Math.sign(small.tilt)).toBe(leaner === 0 ? 1 : -1);
      expect(Math.abs(small.tilt)).toBeGreaterThan(Math.abs(tall.tilt));
    }
    expect(sideOf(t, 0, [1, 1]).pose.isFront).not.toBe(sideOf(t, 1, [1, 1]).pose.isFront);
  });

  it("우산을 든 쪽은 상대의 뒤로 가고, 기대거나 감싸는 동안에는 기댄 쪽이 앞에 남는다", () => {
    for (const scales of [[0.84, 1.2], [1.2, 0.84], [1, 1]] as [number, number][])
      for (const holder of [0, 1] as const) {
        const isFrontAt = (kind: string, slot: 0 | 1, umbrella?: "own" | "other") => sideOf(beatOf(kind), slot, scales, { umbrella }).pose.isFront;
        for (const kind of ["hands", "eyes", "view"]) expect([isFrontAt(kind, holder, "own"), isFrontAt(kind, holder === 0 ? 1 : 0, "other")], kind).toEqual([false, true]);
        for (const kind of ["lean", "wrap"]) expect(isFrontAt(kind, holder, "own"), kind).toBe(isFrontAt(kind, holder));
      }
  });

  it("키가 달라도 포갠 두 손이 한자리에 놓인다", () => {
    for (const scales of [[1, 1], [0.84, 1.2], [1.2, 0.84], [0.95, 1.03]] as [number, number][]) {
      const t = beatOf("hands");
      const [a, b] = [handOn(t, 0, scales), handOn(t, 1, scales)];
      expect(Math.hypot(a.x - b.x, a.y - b.y), scales.join()).toBeLessThan(7);
    }
  });

  it("누가 말하면 서로 본다", () => {
    expect(sideOf(8, 0, [1, 1], { isTalking: true }).pose.yaw).toBeGreaterThan(0.3);
    expect(sideOf(8, 1, [1, 1], { isTalking: true }).pose.yaw).toBeLessThan(-0.3);
  });
});

describe("앉은 사람의 손", () => {
  /** 앉혀 놓고 seconds 동안 poseAt의 모습을 얹으며, 한 프레임에 손이 간 가장 먼 거리와 팔이 어색한 까닭을 모은다 */
  const watch = (seconds: number, poseAt: (t: number) => ReturnType<typeof alonePose>) => {
    const world: IWorld = { left: 0, right: 400, back: 200, front: 400, top: 0, scaleAt: () => 0.6, emit: () => {}, say: () => {}, haptic: () => {}, hasMusic: false, random: () => 0.5 };
    const actor = createActor({ x: 200, ground: 300 });
    const figure = figureOf(sanitizeCharacter(undefined));
    actor.setDriven(true);
    actor.update(DT, world);
    actor.sitAt({ x: 200, ground: 300, lift: 2 }, 1e6);
    for (let t = 0; t < 2; t += DT) actor.update(DT, world);
    expect(actor.isSeated).toBe(true);
    const handsOf = () => [false, true].map(isRight => palmOf(actor.pose, isRight));
    let was = handsOf();
    let fastest = 0;
    let highest = Infinity;
    const faults: string[] = [];
    for (let t = 0; t < seconds; t += DT) {
      const cue = poseAt(t);
      actor.setSeatPose(cue?.pose, cue?.nudge ?? 0);
      actor.update(DT, world);
      const hands = handsOf();
      for (const [i, hand] of hands.entries()) {
        fastest = Math.max(fastest, Math.hypot(hand.x - was[i]!.x, hand.y - was[i]!.y));
        highest = Math.min(highest, hand.y);
        const fault = hand.y < M.yw + 20 ? armFaultOf({ armOf, armPlacer, frontArmsOf, warpOf }, figure, actor.pose, actor.place, i === 1) : undefined;
        if (fault && fault !== "cover") faults.push(`${t.toFixed(2)}초 ${i ? "오른팔" : "왼팔"} ${fault}`);
      }
      was = hands;
    }
    return { fastest, highest, faults };
  };
  const PIER = { seat: "lake/pier", kind: "floor", sight: "stars" } as const;

  it.each(([[158, 178], [178, 158], [200, 140], [140, 200]] as const).flatMap(pair => ([0, 1] as const).map(slot => [...pair, slot] as [number, number, 0 | 1])))("키가 %i와 %i인 둘이 밤의 선착장에 오래 앉아 있어도 %i번 칸의 손이 튀거나 팔이 막대로 접히지 않는다", (left, right, slot) => {
    // 기대기부터 어깨 감싸기를 지나 다음 별 보기까지 본다.
    const { fastest, highest, faults } = watch(105, t => sideOf(t, slot, [left / 173, right / 173], PIER));
    expect(faults).toEqual([]);
    expect(fastest).toBeLessThan(7);
    expect(highest).toBeLessThan(75);
  });

  it("혼자 앉아 별을 가리켜도 손이 튀거나 팔이 막대로 접히지 않는다", () => {
    const { fastest, highest, faults } = watch(36, t => alonePose({ ...PIER, t }, DT));
    expect(faults).toEqual([]);
    expect(fastest).toBeLessThan(7);
    expect(highest).toBeLessThan(30);
  });
});

describe("앉아서 보는 것", () => {
  const at = (id: keyof typeof OUTDOORS) => ({ id, isHome: false }) as const;
  it("장소와 날씨와 때로 고른다", () => {
    expect(sightOf(at("park"), "bench", { kind: "clear", night: true })).toBe("stars");
    expect(sightOf(at("park"), "bench", { kind: "rain", night: true })).toBe("sky");
    expect(sightOf(at("lake"), "pier", { kind: "clear", night: false })).toBe("water");
    expect(sightOf(at("blossom"), "mat", { kind: "clear", night: false })).toBe("petals");
    expect(sightOf(at("snow"), "igloo", { kind: "clear", night: true })).toBe("frost");
    expect(sightOf(at("camp"), "chairA", { kind: "clear", night: true })).toBe("fire");
    expect(sightOf({ id: "ourRoom", isHome: true }, "sofa", null)).toBe("room");
  });
});

describe("혼자 앉은 사람", () => {
  const base = { seat: SEAT, kind: "bench", sight: "water" } as const;
  it("가만히 있다가 가끔 바라보고, 상대가 오면 빈 옆자리를 두드린다", () => {
    expect(alonePose({ ...base, t: 2 }, DT)).toBeUndefined();
    expect(Math.abs(alonePose({ ...base, t: 9 }, DT)!.pose.yaw)).toBeGreaterThan(0.1);
    expect(alonePose({ ...base, t: 16 }, DT)).toBeUndefined();
    const { pose } = alonePose({ ...base, t: 30, invite: { seat: 1, to: 1, t: 2 } }, DT)!;
    expect(pose.right!.x).toBeGreaterThan(100 + M.sw);
    expect(pose.left).toBeUndefined();
  });
});
