import { describe, expect, it } from "vitest";
import { alongOf } from "./armPose";
import { armAt, strokesOf, type IArm, type IStroke } from "./armShape";
import { HANDS, HOLD_HAND } from "./body.js";
import { boxOf } from "./ink";
import * as parts from "./parts.js";
import type { ICharacterSpec } from "./parts.js";
import { armOf, armPlacer, figureOf, palmOf, restPose, warpOf, type IPlace, type IPose } from "./rig";

const FLAT: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };
const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };
const TOPS = Object.keys(parts.TOP);
const wearing = (top: string): ICharacterSpec => ({ ...SPEC, top: [top, "#a9c8ef", "#ffffff"] });
const poseOf = (pose: Partial<IPose>): IPose => ({ ...restPose(), ...pose });
const armIn = (spec: ICharacterSpec, pose: Partial<IPose>, isRight = false) => armOf(figureOf(spec), poseOf(pose), isRight)!;

const ALONGS = Array.from({ length: 24 }, (_, i) => 2 + i * 2.5);
/** 바깥, 가운데, 안쪽을 따라 잰 팔의 자리 */
const shapeOf = (arm: IArm) => ALONGS.flatMap(along => [-3, 0, 3].map(across => armAt(arm, along, across)));
const allOf = ({ side, seam, upper, fore }: ReturnType<typeof strokesOf>) => [...side, ...seam, ...upper, ...fore];
const isFinite = ({ points, widths }: IStroke) => points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)) && widths.every(width => Number.isFinite(width) && width >= 0);

/** 자세를 조금씩 바꾸며 이웃한 두 모습에서 가장 많이 움직인 점의 거리를 잰다 */
const biggestStep = (spec: ICharacterSpec, poses: Partial<IPose>[], isRight = false) => {
  let before: ReturnType<typeof shapeOf> | undefined;
  let worst = 0;
  for (const pose of poses) {
    const shape = shapeOf(armIn(spec, pose, isRight));
    if (before) for (const [i, { x, y }] of shape.entries()) worst = Math.max(worst, Math.hypot(x - before[i]!.x, y - before[i]!.y));
    before = shape;
  }
  return worst;
};
const sweep = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

describe("armShape", () => {
  it("어느 상의든 어깨에서 손까지 한 장인 팔을 만들고, 선은 자세마다 새로 긋는다", () => {
    for (const top of TOPS) {
      const { limb, live } = figureOf(wearing(top));
      expect(limb, top).toBeDefined();
      expect(limb!.cuff, `${top} 소맷부리`).toBeGreaterThanOrEqual(armIn(wearing(top), {}).bones.wrist - 0.01);
      expect(boxOf(limb!.inks).bottom, `${top} 손끝`).toBeGreaterThan(HANDS.down[1]);
      expect(live.filter(({ part }) => part === "arm-l" || part === "arm-r"), top).toHaveLength(2);
      for (const pose of [{}, { armL: 1.1 }, { armL: 2.6 }, { armL: 0.9, foldL: 1.5 }, { armL: 0.7, foldL: -2.5 }, { armL: -0.6, foldL: -1.2, turn: -1 }]) {
        const strokes = allOf(strokesOf(armIn(wearing(top), pose)));
        expect(strokes.length, `${top} ${JSON.stringify(pose)}`).toBeGreaterThan(0);
        expect(strokes.every(isFinite), `${top} ${JSON.stringify(pose)}`).toBe(true);
      }
    }
  });

  it("내린 팔은 그려 둔 자리에서 움직이지 않는다", () => {
    for (const top of TOPS) {
      const arm = armIn(wearing(top), {});
      for (const along of ALONGS.filter(along => along > arm.limb.blend))
        for (const across of [-3, 0, 3]) {
          const { x, y } = armAt(arm, along, across);
          const [backAlong, backAcross] = alongOf(x, y);
          expect(backAlong, top).toBeCloseTo(along, 3);
          expect(backAcross, top).toBeCloseTo(across, 3);
        }
    }
  });

  it("든 각과 굽힌 각과 돌아선 정도가 이어서 바뀌면 팔의 모양도 튀지 않고 이어진다", () => {
    for (const top of ["tank", "tee", "sweater", "padding", "raincoat"]) {
      const spec = wearing(top);
      const STEP = 0.02;
      // 어깨에서 손끝까지가 70쯤이라 한 걸음에 손이 1.4쯤 움직인다. 그보다 크게 움직인 점이 있으면 어딘가에서 튄 것이다.
      const limit = 70 * STEP * 1.9;
      for (const fold of [-2.2, -0.8, 0, 1.4]) expect(biggestStep(spec, sweep(-0.8, 2.85, STEP).map(armL => ({ armL, foldL: fold }))), `${top} 굽힘 ${fold}`).toBeLessThan(limit);
      for (const armL of [-0.4, 0, 0.5, 1.4, 2.4]) expect(biggestStep(spec, sweep(-2.7, 2.7, STEP).map(foldL => ({ armL, foldL }))), `${top} 든 각 ${armL}`).toBeLessThan(limit);
      for (const isRight of [false, true])
        for (const arm of [-0.4, 0, 0.6]) expect(biggestStep(spec, sweep(-1, 1, STEP).map(turn => ({ turn, armL: arm, armR: -arm })), isRight), `${top} 돌기 ${arm}`).toBeLessThan(limit);
    }
  });

  it("몸을 돌린 채 먼 팔을 몸 앞에 그리면 가슴이 아니라 어깨의 솔기에서 시작한다", () => {
    for (const top of ["tank", "sweater", "padding", "raincoat"])
      for (const isRight of [false, true])
        for (const size of [0.3, 0.6, 1])
          for (const angle of [0.3, 0.7, 1.1]) {
            const pose: Partial<IPose> = { turn: isRight ? size : -size, armL: angle, armR: angle, foldL: 2, foldR: 2 };
            const name = `${top} ${isRight} ${size} ${angle}`;
            const front = armIn(wearing(top), { ...pose, overL: 1, overR: 1 }, isRight);
            expect(front.root.isFar, name).toBe(false);
            expect(front.root.top.x - front.root.side.top.x, name).toBeLessThan(4);
            expect(armIn(wearing(top), pose, isRight).root.isFar, name).toBe(true);
          }
  });

  it("그려진 손이 palmOf가 말하는 자리에 있다", () => {
    for (const isRight of [false, true])
      for (const turn of [0, 0.5, 1])
        for (const angle of [-0.4, 0, 0.9, 2.2])
          for (const fold of [-1.8, 0, 1.3]) {
            const pose = poseOf({ turn, armL: angle, armR: angle, foldL: fold, foldR: fold, reachL: 1.06, reachR: 1.06 });
            const palm = palmOf(pose, isRight);
            const drawn = { x: 0, y: 0 };
            armPlacer(pose, FLAT, isRight)(armAt(armOf(figureOf(SPEC), pose, isRight)!, ...alongOf(HANDS.down[0], HANDS.down[1])), drawn);
            expect(Math.hypot(drawn.x - palm.x, drawn.y - palm.y), `${isRight} ${turn} ${angle} ${fold}`).toBeLessThan(0.02);
          }
  });

  it("팔을 굽히고 늘여도 바깥선의 굵기가 그대로다", () => {
    const widest = (pose: Partial<IPose>) => {
      const { upper, fore } = strokesOf(armIn(wearing("sweater"), pose));
      return Math.max(...[...upper, ...fore].flatMap(({ widths }) => widths));
    };
    const rest = widest({});
    for (const pose of [{ armL: 1.2 }, { armL: 2.6, reachL: 1.12 }, { armL: 0.6, foldL: 1.9 }, { armL: 0.4, foldL: -2.5 }]) expect(widest(pose), JSON.stringify(pose)).toBeCloseTo(rest, 5);
  });

  it("팔꿈치를 거의 다 접어도 안쪽 면이 맞은편 바깥선 밖으로 나가지 않는다", () => {
    for (const top of ["sweater", "tee", "padding"])
      for (const turn of sweep(-0.6, 0.6, 0.05)) {
        const { limb, bones, root, hasHand } = armIn({ ...wearing(top), right: [Object.keys(parts.HELD)[0]!, "#e8695a"] }, { turn }, true);
        if (Math.abs(bones.fold) < 2.4) continue;
        const [inner, opposite] = bones.fold > 0 ? [limb.elbow[0], limb.elbow[1]] : [-limb.elbow[1], limb.elbow[0]];
        for (const along of [bones.from, bones.to]) {
          const [edge, axis] = [inner, 0].map(across => armAt({ limb, bones, root, hasHand }, along, across)) as [IArm["bones"]["shoulder"], IArm["bones"]["shoulder"]];
          expect(Math.hypot(edge.x - axis.x, edge.y - axis.y), `${top} ${turn} ${along}`).toBeLessThan(opposite / Math.cos(Math.PI - Math.abs(bones.fold)));
        }
      }
  });

  it("단추와 지퍼는 팔보다 먼저 그려서 가슴 앞으로 온 손을 덮지 않고, 어깨를 덮은 깃만 팔 위에 남는다", () => {
    const over = (top: string) => {
      const { live } = figureOf(wearing(top));
      return live.slice(live.findLastIndex(({ part }) => part === "arm-r") + 1).flatMap(({ part, inks }) => (part === "torso" ? inks : []));
    };
    for (const top of ["cardigan", "padding", "coat", "ziphood"]) expect(over(top), top).toHaveLength(0);
    for (const top of ["sailor", "trench"]) {
      expect(over(top).length, top).toBeGreaterThan(0);
      expect(boxOf(over(top)).bottom, top).toBeLessThan(90);
    }
  });

  it("한 손에 물건을 든 가까운 팔은 몸이 돌아서면 도는 쪽 앞으로 나온다", () => {
    const spec: ICharacterSpec = { ...SPEC, left: [Object.keys(parts.HELD)[0]!, "#e8695a"], right: [Object.keys(parts.HELD)[0]!, "#e8695a"] };
    const heldX = (part: string, turn: number, x: number) => {
      const out = { x: 0, y: 0 };
      warpOf(part, figureOf(spec), poseOf({ turn }), FLAT)(x, HOLD_HAND[1], out);
      return out.x;
    };
    expect(heldX("held-l", 1, HOLD_HAND[0])).toBeGreaterThan(105);
    expect(heldX("held-r", -1, 200 - HOLD_HAND[0])).toBeLessThan(95);
  });
});
