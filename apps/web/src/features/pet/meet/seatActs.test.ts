import { describe, expect, it } from "vitest";
import { createActor, type IWorld } from "@/features/pet/actor";
import { palmOf } from "@/features/pet/rig";
import { SEAT_ACTS, SEAT_TOUCH, seatDuoPose } from "./seatActs";
import { pairedPose, type ISeatedPair } from "./seatLife";

const DT = 1 / 60;
/** 나란히 앉아 기대기가 끝나고 마주 보거나 바라보는 때 */
const FROM = 30;

/** 우산을 상대 쪽 손에 든 사람이 쓰다듬는 동안 프레임마다 쓰다듬는 손의 자리와 위팔의 각 */
const strokeWith = (taller: number, variant: number, side: -1 | 1, kind: ISeatedPair["kind"] = "bench") => {
  const world: IWorld = { left: 0, right: 400, back: 200, front: 400, top: 0, scaleAt: () => 0.6, emit: () => {}, say: () => {}, haptic: () => {}, hasMusic: false, random: () => 0.5 };
  const actor = createActor({ x: 200, ground: 300 });
  actor.setDriven(true);
  actor.update(DT, world);
  actor.sitAt({ x: 200, ground: 300, lift: 2 }, 1e6);
  actor.setShelter(side);
  const pair: ISeatedPair = { seat: "park/bench", kind, sight: "sky", t: FROM, apart: 48, taller, isClose: true, side, slot: side > 0 ? 0 : 1, isTalking: false, umbrella: "own" };
  const frames: { t: number; x: number; y: number; arm: number }[] = [];
  for (let t = -3; t < SEAT_ACTS.stroke.seconds; t += DT) {
    const base = pairedPose({ ...pair, t: FROM + t }, DT);
    const cue = t < 0 ? base : seatDuoPose(base, pair, "stroke", { u: t, variant, isStill: false, isLead: true, isArmFull: true }, DT);
    actor.setSeatPose(cue.pose, cue.nudge + cue.closer);
    actor.update(DT, world);
    const isRight = side < 0;
    const { x, y } = palmOf(actor.pose, isRight);
    if (t >= 0) frames.push({ t, x, y, arm: isRight ? actor.pose.armR : actor.pose.armL });
  }
  return frames;
};

describe("우산을 든 채로 쓰다듬기", () => {
  // 쓰다듬는 모습은 부를 때마다 무작위로 골라서, 무대를 돌리는 테스트에서는 어느 것이 나올지 모른다.
  const WAYS = [["문지르며", 0], ["토닥이며", 1]] as const;
  const TALLER = [0.7, 0.85, 0.96, 1, 1.01, 1.02, 1.03, 1.05, 1.06, 1.08, 1.1, 1.2, 1.43];

  it.each(WAYS.flatMap(([name, variant]) => (["bench", "floor"] as const).map(kind => [name, kind, variant] as const)))("%s 쓰다듬는 동안 키 차이가 얼마든 %s에서 손과 팔꿈치가 튀지 않는다", (_, kind, variant) => {
    for (const taller of TALLER)
      for (const side of [-1, 1] as const) {
        const held = strokeWith(taller, variant, side, kind).filter(({ t }) => t > SEAT_TOUCH.stroke && t < 2.3);
        for (const [i, { t, x, y, arm }] of held.slice(1).entries()) {
          const was = held[i]!;
          const where = `상대의 키 ${taller}배, ${t.toFixed(2)}초`;
          expect(Math.hypot(x - was.x, y - was.y), where).toBeLessThan(1.5);
          expect(Math.abs(arm - was.arm), where).toBeLessThan(0.05);
        }
      }
  });
});
