import { describe, expect, it } from "vitest";
import { createActor, type ICareOptions, type IWorld, type TMark } from "./actor";
import { ACTIONS } from "./careActions";
import { armFaultOf } from "./armFaults";
import { CARE_FOODS } from "./careFood";
import { biteTimesOf, blanketAt, gripAlphaAt, patHandAt, SLEEP, type TCareRoutine } from "./careRoutines";
import { sanitizeCharacter } from "./components/Character";
import { figureOf, frontArmsOf, palmOf, warpOf } from "./rig";

const FRAME = 1 / 60;
const START = { x: 180, ground: 296 };
/** 화면이 부르는 길이(초). careActions.tsx의 ms와 끝맺음의 기본 길이다 */
const SECONDS: Record<TCareRoutine, number> = { eat: 3, sleep: 5.2, hug: 2.2, pat: 2, love: 2.4, listen: 3, full: 1.7, savor: 1.5, shy: 1.6, bask: 2 };
const NAMES = Object.keys(SECONDS) as TCareRoutine[];

const createCast = (mind = { fullness: 70, energy: 70, happiness: 70 }) => {
  const marks: TMark[] = [];
  const world: IWorld = { left: 60, right: 300, back: 264, front: 312, top: 0, scaleAt: () => 0.83, emit: mark => marks.push(mark), say: () => {}, haptic: () => {}, hasMusic: false, random: () => 0.5 };
  const actor = createActor(START);
  actor.setDriven(true);
  actor.setMind({ ...mind, staysPut: false, isDown: false });
  actor.update(FRAME, world);
  return { actor, world, marks };
};
type TActor = ReturnType<typeof createCast>["actor"];

/** 한 프레임에 손과 머리, 몸, 발이 이보다 크게 움직이면 튄 것으로 본다(그림판 단위와 라디안) */
const LIMITS = { leftPalm: 26, rightPalm: 26, tilt: 0.06, bend: 1.6, headX: 1.4, headY: 1.6, yaw: 0.12, pitch: 0.12, leftFoot: 8, rightFoot: 8 };
type TPart = keyof typeof LIMITS;
const partsOf = ({ pose }: TActor): Record<TPart, readonly [x: number, y: number]> => {
  const [left, right] = [palmOf(pose, false), palmOf(pose, true)];
  return {
    leftPalm: [left.x, left.y],
    rightPalm: [right.x, right.y],
    tilt: [pose.tilt, 0],
    bend: [pose.bend, 0],
    headX: [pose.headX, 0],
    headY: [pose.headY, 0],
    yaw: [pose.yaw, 0],
    pitch: [pose.pitch, 0],
    leftFoot: [pose.legL.x, pose.legL.y],
    rightFoot: [pose.legR.x, pose.legR.y],
  };
};
/** slack은 기준을 늘려 잡는 배율이다 */
const createGauge = (actor: TActor, slack = 1) => {
  let last = partsOf(actor);
  const jumps: string[] = [];
  return {
    jumps,
    look: (at: number) => {
      const now = partsOf(actor);
      for (const key of Object.keys(LIMITS) as TPart[]) {
        const moved = Math.hypot(now[key][0] - last[key][0], now[key][1] - last[key][1]);
        // 값이 NaN이어도 걸리게 작은지를 묻고 뒤집는다.
        if (!(moved < LIMITS[key] * slack)) jumps.push(`${at.toFixed(2)}초 ${key} ${moved.toFixed(2)}`);
      }
      last = now;
    },
  };
};

describe("돌보기의 안무", () => {
  it("돌보기에서 고르는 음식은 모두 그림이 있고 한 입마다 그림이 바뀐다", () => {
    for (const { action, poses } of ACTIONS) {
      if (action !== "feed" && action !== "snack") continue;
      for (const { right } of poses) {
        const food = CARE_FOODS[right![0]];
        expect(food, right![0]).toBeDefined();
        expect(new Set(food!.stages.slice(0, 3)).size, right![0]).toBe(3);
        if (food!.hold === "bowl") expect(food!.tool, right![0]).toHaveLength(2);
      }
    }
  });

  it("처음부터 끝까지, 끝난 뒤에도 몸이 튀지 않고 팔과 몸을 늘이지 않는다", () => {
    for (const mind of [undefined, { fullness: 10, energy: 10, happiness: 10 }])
      for (const name of NAMES) {
        const { actor, world } = createCast(mind);
        actor.care(name, SECONDS[name]);
        const gauge = createGauge(actor);
        for (let frame = 0; frame < (SECONDS[name] + 0.8) / FRAME; frame++) {
          actor.update(FRAME, world);
          gauge.look(frame * FRAME);
          expect(Math.max(actor.pose.reachL, actor.pose.reachR), name).toBeLessThanOrEqual(1.12);
          expect(actor.place.stretchY, name).toBeGreaterThan(0.94);
          expect(actor.place.stretchY, name).toBeLessThan(1.06);
        }
        expect(gauge.jumps, name).toEqual([]);
        expect(actor.act, name).toBeUndefined();
      }
  });

  it("어느 음식을 먹어도 손이 튀지 않는다", () => {
    for (const food of Object.keys(CARE_FOODS)) {
      const { actor, world } = createCast();
      actor.care("eat", 2.7, { food });
      const gauge = createGauge(actor);
      for (let t = 0; t < 3; t += FRAME) {
        actor.update(FRAME, world);
        gauge.look(t);
      }
      expect(gauge.jumps, food).toEqual([]);
    }
  });

  it("쓰다듬은 자리를 만지러 가는 손은 바깥으로 돌아서 얼굴을 가리거나 막대로 접히지 않는다", () => {
    const figure = figureOf(sanitizeCharacter(undefined));
    for (const name of ["pat", "bask"] as const) {
      const { actor, world } = createCast();
      actor.care(name, SECONDS[name]);
      const faults: string[] = [];
      for (let t = 0; t < SECONDS[name] + 0.5; t += FRAME) {
        actor.update(FRAME, world);
        for (const isRight of [false, true]) {
          const fault = armFaultOf({ frontArmsOf, warpOf }, figure, actor.pose, actor.place, isRight);
          if (fault) faults.push(`${t.toFixed(2)}초 ${isRight ? "오른팔" : "왼팔"} ${fault}`);
        }
      }
      expect(faults, name).toEqual([]);
    }
  });

  it("하던 중에 다른 돌보기로 바꿔도 몸이 튀지 않는다", () => {
    for (const from of NAMES)
      for (const to of NAMES) {
        const { actor, world } = createCast();
        actor.care(from, SECONDS[from]);
        for (let t = 0; t < SECONDS[from] * 0.45; t += FRAME) actor.update(FRAME, world);
        // 볼에 댄 손을 급히 내리면 아래팔이 한두 프레임 빠르게 돈다.
        const gauge = createGauge(actor, 1.5);
        actor.care(to, SECONDS[to]);
        for (let t = 0; t < 0.6; t += FRAME) {
          actor.update(FRAME, world);
          gauge.look(t);
        }
        expect(gauge.jumps, `${from}에서 ${to}`).toEqual([]);
      }
  });

  it("이어서 누르면 길어지고, 거두는 동작은 늘어난 끝에 맞춰 한다", () => {
    const { actor, world, marks } = createCast();
    actor.care("love", 2.4);
    for (let t = 0; t < 1.2; t += FRAME) actor.update(FRAME, world);
    actor.extend(2.4);
    for (let t = 0; t < 1.9; t += FRAME) actor.update(FRAME, world);
    expect(actor.act).toBe("love");
    const before = marks.filter(mark => mark === "heart").length;
    for (let t = 0; t < 0.5; t += FRAME) actor.update(FRAME, world);
    // 하트를 거두면서 작은 하트 여덟 개로 흩어진다.
    expect(marks.filter(mark => mark === "heart").length - before).toBeGreaterThanOrEqual(8);
  });

  it("한 입마다 씹는 소리가 나고, 배고프면 더 빨리 먹기 시작한다", () => {
    const heardAt = (fullness: number) => {
      const { actor, world } = createCast({ fullness, energy: 70, happiness: 70 });
      const heard: number[] = [];
      let at = 0;
      const options: ICareOptions = { food: "burger", sound: name => void (name === "eat" && heard.push(at)) };
      actor.care("eat", 3, options);
      for (; at < 3; at += FRAME) actor.update(FRAME, world);
      return heard;
    };
    expect(heardAt(70)).toHaveLength(3);
    for (const [i, at] of biteTimesOf(3, false).entries()) expect(heardAt(70)[i]).toBeCloseTo(at, 1);
    expect(heardAt(10)[0]).toBeLessThan(heardAt(70)[0]! - 0.15);
  });

  it("쓰다듬는 손은 끝에서 보이지 않고, 이불은 누운 뒤에 턱까지 올라왔다가 깨면 내려간다", () => {
    expect(patHandAt(0, 2).alpha).toBe(0);
    expect(patHandAt(1, 1)).toMatchObject({ alpha: 1 });
    expect(patHandAt(2, 0).alpha).toBe(0);
    expect(patHandAt(0.05, 1.95, -1).out).toBeCloseTo(-patHandAt(0.05, 1.95).out);
    const seconds = SECONDS.sleep;
    expect(blanketAt(SLEEP.land, seconds - SLEEP.land)).toBe(0);
    expect(blanketAt(SLEEP.drift, seconds - SLEEP.drift)).toBe(1);
    expect(blanketAt(seconds - SLEEP.hop, SLEEP.hop)).toBe(0);
    expect(gripAlphaAt(SLEEP.pulled)).toBe(1);
    expect(gripAlphaAt(SLEEP.drift + 1)).toBe(0);
  });
});
