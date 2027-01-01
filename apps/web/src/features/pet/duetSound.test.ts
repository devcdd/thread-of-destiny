import { describe, expect, it } from "vitest";
import { ACT_BEAT, createActor, DUO_GAP, FIVE_AT, HUG_AT, HUG_DOWN, KISS_AT, PAT_FROM, PINCH_AT, PINCH_OFF, type IWorld } from "./actor";
import type { TSound } from "./sound/recipes";

const DT = 1 / 60;

/** 둘이 마주 서서 하는 동작을 끝까지 돌리고, 동작이 시작한 뒤 소리와 진동이 난 때를 적는다 */
const play = (acts: readonly [Parameters<ReturnType<typeof createActor>["begin"]>[0], Parameters<ReturnType<typeof createActor>["begin"]>[0]], gap: number, variant: number) => {
  let t = -ACT_BEAT;
  const sounds: [TSound, number][] = [];
  const buzzes: { asker: number[]; asked: number[] } = { asker: [], asked: [] };
  const worldOf = (who: keyof typeof buzzes): IWorld => ({
    left: -500, right: 900, back: 300, front: 600, top: 0, scaleAt: () => 1, emit() {}, say() {}, hasMusic: false, random: () => 0.5,
    haptic: () => void buzzes[who].push(t),
    sound: sound => void sounds.push([sound, t]),
  });
  const [asker, asked] = [createActor({ x: 100, ground: 450 }), createActor({ x: 100 + gap, ground: 450 })];
  const worlds = [worldOf("asker"), worldOf("asked")] as const;
  for (let i = 0; i < 30; i += 1) [asker, asked].forEach((actor, who) => actor.update(DT, worlds[who]!));
  asker.begin(acts[0], undefined, 1, { x: asked.x, ground: asked.ground, place: asked.place, isLead: true, variant });
  asked.begin(acts[1], undefined, -1, { x: asker.x, ground: asker.ground, place: asker.place, isLead: false, variant });
  for (let i = 0; i < 300; i += 1) {
    t += DT;
    asker.update(DT, worlds[0]);
    asked.update(DT, worlds[1]);
  }
  return { sounds, buzzes };
};

describe("둘이 하는 동작은 닿는 때에 청한 쪽에서만 소리가 난다", () => {
  const PECK = KISS_AT + 0.56;
  const HIGH = FIVE_AT + 0.62;
  it.each([
    ["안아주기", ["embrace", "embrace"], DUO_GAP.embrace, 0, [["cuddle", HUG_AT]]],
    ["안아서 들어 올리기", ["embrace", "embrace"], DUO_GAP.embrace, 1, [["cuddle", HUG_AT], ["thud", HUG_DOWN]]],
    ["볼에 두 번 뽀뽀", ["kiss", "blush"], DUO_GAP.kiss, 0, [["smooch", KISS_AT], ["smooch", PECK]]],
    ["이마에 뽀뽀", ["kiss", "blush"], DUO_GAP.kiss, 1, [["smooch", KISS_AT]]],
    ["쓰다듬기", ["caress", "petted"], DUO_GAP.stroke, 0, [["cuddle", PAT_FROM]]],
    ["토닥이기", ["caress", "petted"], DUO_GAP.stroke, 1, [["cuddle", PAT_FROM], ...[1, 2, 3, 4].map(beat => ["tap", PAT_FROM + beat * 0.34])]],
    ["볼 꼬집기", ["caress", "petted"], DUO_GAP.stroke, 2, [["cuddle", PINCH_AT], ["pop", PINCH_OFF]]],
    ["하이파이브", ["five", "five"], DUO_GAP.five, 0, [["clap", FIVE_AT]]],
    ["아래위로 하이파이브", ["five", "five"], DUO_GAP.five, 2, [["clap", FIVE_AT], ["clap", HIGH]]],
  ] as const)("%s", (_, acts, gap, variant, expected) => {
    const { sounds, buzzes } = play(acts, gap, variant);
    expect(sounds.map(([sound]) => sound)).toEqual(expected.map(([sound]) => sound));
    sounds.forEach(([, at], i) => expect(Math.abs(at - Number(expected[i]![1]))).toBeLessThan(0.04));
    // 청한 쪽이든 받은 쪽이든 처음 닿는 때에 진동이 온다.
    for (const at of [buzzes.asker[0], buzzes.asked[0]]) expect(Math.abs(at! - Number(expected[0]![1]))).toBeLessThan(0.04);
  });
});
