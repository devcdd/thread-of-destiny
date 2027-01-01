import { describe, expect, it } from "vitest";
import { GROUND, HANDS, M } from "./body.js";
import { bendTo, figureOf, handTo, palmOf, restPose, stackOf, warpOf, type IPlace, type IPose } from "./rig";
import type { ICharacterSpec } from "./parts.js";
import { armTurnOf } from "./turn";

const FLAT: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };
const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };
const poseOf = (pose: Partial<IPose>): IPose => ({ ...restPose(), ...pose });
const moved = (part: string, pose: Partial<IPose>, x: number, y: number, spec = SPEC) => {
  const out = { x: 0, y: 0 };
  warpOf(part, figureOf(spec), poseOf(pose), FLAT)(x, y, out);
  return out;
};
const order = (pose: Partial<IPose>, spec = SPEC) => stackOf(figureOf(spec), poseOf(pose)).map(({ part }) => part);

describe("돌아선 몸", () => {
  it("정면이면 어느 부위도 옮기지 않고 차례도 그대로다", () => {
    const { live } = figureOf(SPEC);
    expect(order({})).toEqual(live.map(({ part }) => part));
    // 팔은 armShape.test.ts에서 따로 본다.
    for (const { part } of live.filter(({ part }) => !part.startsWith("arm-")))
      for (const [x, y] of [[88, 60], [112, 100], [91, 150], [109, 205]] as const) {
        const out = moved(part, {}, x, y);
        expect(out.x, part).toBeCloseTo(x, 6);
        expect(out.y, part).toBeCloseTo(y, 6);
      }
  });

  it("왼쪽과 오른쪽으로 돈 모습은 서로 거울이다", () => {
    for (const part of ["torso", "head", "hair-front", "eye", "neck"])
      for (const [x, y] of [[90, 62], [104, 110]] as const) {
        const [right, left] = [moved(part, { turn: 0.8 }, x, y), moved(part, { turn: -0.8 }, 200 - x, y)];
        expect(right.x, part).toBeCloseTo(200 - left.x, 6);
      }
  });

  it("몸이 좁아지고 가운데 선은 도는 쪽으로 옮겨 가며, 몸통 그림이 접히지 않는다", () => {
    const y = M.ys + 40;
    const xs = Array.from({ length: 33 }, (_, i) => moved("torso", { turn: 1 }, 84 + i, y).x);
    expect(xs.at(-1)! - xs[0]!).toBeLessThan(32 * 0.95);
    expect(moved("torso", { turn: 1 }, 100, y).x).toBeGreaterThan(104);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
  });

  it("먼 팔다리는 몸통 뒤에, 가까운 팔다리는 먼 팔다리 앞에 그린다", () => {
    const right = order({ turn: 1 });
    const at = (part: string) => right.indexOf(part);
    expect(at("arm-r")).toBeLessThan(at("torso"));
    expect(at("arm-l")).toBeGreaterThan(at("torso"));
    expect(at("leg-r")).toBeLessThan(at("bottom-r"));
    expect(at("bottom-r")).toBeLessThan(at("leg-l"));
    expect(at("leg-l")).toBeLessThan(at("bottom-l"));
    expect(right).not.toContain("bottom");
    expect(order({ turn: -1 }).indexOf("arm-l")).toBeLessThan(order({ turn: -1 }).indexOf("torso"));
    expect(armTurnOf({ turn: 1, twist: 0 }, true).isFar).toBe(true);
    expect(armTurnOf({ turn: 0, twist: 0.2 }, true).isFar).toBeUndefined();
  });

  it("발바닥은 돌아서도 바닥에 있고 발끝이 도는 쪽으로 길어진다", () => {
    const [toe, heel] = [moved("leg-l", { turn: 1 }, 100 - M.ax + 6, GROUND), moved("leg-l", { turn: 1 }, 100 - M.ax - 6, GROUND)];
    expect(Math.abs(toe.y - heel.y)).toBeLessThan(0.01);
    expect(Math.abs(toe.y - GROUND)).toBeLessThan(2);
    expect(toe.x - heel.x).toBeGreaterThan(15);
  });

  it("돌아간 몸에서도 bendTo와 handTo로 구한 팔이 그 점에 닿는다", () => {
    for (const turn of [-1, -0.5, 0.5, 1])
      for (const isRight of [false, true])
        for (const [dx, y] of [[14, HANDS.down[1] - 22], [22, HANDS.down[1] - 30]] as const) {
          const x = 100 + Math.sign(turn) * dx;
          const reached = (arm: { angle: number; reach: number; fold: number; fore?: number }) =>
            palmOf(poseOf(isRight ? { turn, armR: arm.angle, reachR: arm.reach, foldR: arm.fold, foreR: arm.fore ?? 0 } : { turn, armL: arm.angle, reachL: arm.reach, foldL: arm.fold, foreL: arm.fore ?? 0 }), isRight);
          for (const [n, arm] of Object.entries([bendTo(isRight, x, y, "down", 0, 1.12, turn), handTo(isRight, x, y, { turn })])) {
            const hand = reached(arm);
            expect(Math.hypot(hand.x - x, hand.y - y), `turn ${turn} ${isRight ? "오른손" : "왼손"} ${dx} ${n}`).toBeLessThan(2);
          }
        }
  });
});
