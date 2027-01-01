import { describe, expect, it } from "vitest";
import { ACT_BEAT, CHEER_VARIANTS, createActor, DUET_VARIANTS, DUO_GAP, gripAt, KISS_AT, LINK_GAP, strideSeconds, type IWorld, type TAct, type THolding, type TMark } from "./actor";
import { CHEEK, CX, GROUND, HANDS, HEAD_CENTER, KNEEL_DROP, M, MOUTH_Y, SEAT_DROP } from "./body.js";
import type { ICharacterSpec } from "./parts.js";
import { figureOf, palmOf, rearOf, toStage, warpOf } from "./rig";
import { BASE_HEIGHT, HEIGHT_RANGE, statureOf } from "./stature";

const createWorld = (overrides: Partial<IWorld> = {}) => {
  const marks: TMark[] = [];
  let seed = 7;
  const world: IWorld = {
    left: 60,
    right: 300,
    back: 264,
    front: 312,
    top: 0,
    scaleAt: () => 0.83,
    emit: mark => marks.push(mark),
    say: () => {},
    haptic: () => {},
    hasMusic: false,
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    },
    ...overrides,
  };
  return { world, marks };
};

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };
const START = { x: 180, ground: 296 };

/** 그림판의 한 점이 자세를 따라 화면의 어디로 가는지 */
const partAt = (actor: ReturnType<typeof createActor>, part: string, x: number, y: number) => {
  const out = { x: 0, y: 0 };
  warpOf(part, figureOf(SPEC), actor.pose, actor.place)(x, y, out);
  return out;
};

/** 주먹이 화면의 어디에 있는지. side는 그림에서 보이는 쪽이다 */
const fistOf = (actor: ReturnType<typeof createActor>, side: -1 | 1) => partAt(actor, side > 0 ? "arm-r" : "arm-l", side > 0 ? 200 - HANDS.down[0] : HANDS.down[0], HANDS.down[1]);
const FACE = { x: 180, y: 296 - (GROUND - HEAD_CENTER[1]) * 0.83 };

type TActor = ReturnType<typeof createActor>;

const run = (actor: TActor, world: IWorld, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    actor.update(1 / 60, world);
    each?.();
  }
};

/** 얼굴을 잡고 from에서 to까지 0.2초 동안 끈다. 끝난 시각(ms)을 돌려준다 */
const dragFace = (actor: TActor, world: IWorld, to: { x: number; y: number }) => {
  actor.update(1 / 60, world);
  actor.grab(FACE.x, FACE.y, 0);
  for (let i = 1; i <= 12; i++) {
    actor.drag(FACE.x + ((to.x - FACE.x) * i) / 12, FACE.y + ((to.y - FACE.y) * i) / 12, i * 16, world);
    actor.update(1 / 60, world);
  }
  return 12 * 16;
};

describe("actor", () => {
  it("방 가운데에 앉아 있을 때 꾸미기 시작하면 일어나서 바닥에 선다", () => {
    for (const lift of [-9, 24]) {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.sitAt({ ...START, lift }, 30);
      run(actor, world, 2);
      expect(actor.isSeated).toBe(true);
      actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
      let isShown = false;
      const show = () => {
        isShown = true;
        actor.begin("show");
      };
      if (!actor.walkToMiddle(world, show)) show();
      run(actor, world, 2);
      expect(isShown).toBe(true);
      expect(actor.isSeated).toBe(false);
      expect(actor.place.y).toBeCloseTo(actor.ground, 0);
    }
  });

  it("앉아 있거나 앉던 중에 쓰러지면 떠 있지 않고 바닥으로 내려온다", () => {
    for (const seconds of [0.3, 2]) {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.sitAt({ ...START, lift: 24 }, 30);
      run(actor, world, seconds);
      for (let i = 0; i < 2; i++) actor.setMind({ fullness: 0, energy: 0, happiness: 0, staysPut: false, isDown: true });
      run(actor, world, 2);
      expect(actor.act).toBeUndefined();
      expect(actor.isSeated).toBe(false);
      expect(actor.lift).toBeLessThan(1);
    }
  });

  it("움직이지 않고 떼면 누른 것이다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.update(1 / 60, world);
    expect(actor.contains(FACE.x, FACE.y)).toBe(true);
    actor.grab(FACE.x, FACE.y, 0);
    expect(actor.release(80, world)).toBe("tap");
  });

  it("볼을 조금 당기면 들리지 않고 늘어났다가 돌아온다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    const now = dragFace(actor, world, { x: FACE.x + 30, y: FACE.y });
    expect(actor.mode).toBe("pinched");
    // 얼굴 너비의 반 가까이 늘어난다.
    expect(actor.pose.pulls[0]!.dx).toBeGreaterThan(M.a * 0.9);
    expect(actor.release(now, world)).toBe("snapped");
    run(actor, world, 3);
    expect(actor.pose.pulls).toEqual([]);
    expect(actor.mode).toBe("free");
  });

  it("위로 끌면 들리고, 가만히 놓으면 떨어져서 다시 선다", () => {
    const { world, marks } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: FACE.x, y: FACE.y - 100 });
    expect(actor.mode).toBe("held");
    expect(actor.lift).toBeGreaterThan(20);
    run(actor, world, 1);
    expect(actor.release(5000, world)).toBe("dropped");
    run(actor, world, 5);
    expect(actor.mode).toBe("free");
    expect(marks).toContain("dust");
    expect(actor.ground).toBeLessThanOrEqual(world.front);
  });

  it("어떻게 놓아도 착지한 뒤 발이 바닥에서 뜨지 않는다", () => {
    const { world } = createWorld();
    for (let i = 0; i < 40; i++) {
      const actor = createActor(START);
      actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
      const now = dragFace(actor, world, { x: 130 + i * 3, y: 120 + (i % 7) * 12 });
      run(actor, world, (i % 5) * 0.13);
      actor.release(now + (i % 2) * 400, world);
      let landedFor = 0;
      run(actor, world, 5, () => {
        landedFor = actor.mode === "free" && !actor.act ? landedFor + 1 : 0;
        if (landedFor > 12) expect(actor.lift).toBeCloseTo(0);
      });
    }
  });

  it("뛰는 중에 눌렀다 떼도 공중에 멈추지 않는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
    actor.begin("hop");
    run(actor, world, 0.35);
    expect(actor.lift).toBeGreaterThan(5);
    actor.grab(FACE.x, FACE.y - 10, 0);
    actor.release(60, world);
    run(actor, world, 1.5);
    expect(actor.lift).toBe(0);
  });

  it("세게 던져도 벽 밖으로 나가지 않고 결국 일어선다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: 180, y: 100 });
    for (let i = 1; i <= 6; i++) actor.drag(180 + i * 30, 100 - i * 6, 200 + i * 12, world);
    expect(actor.release(272, world)).toBe("thrown");
    let far = 0;
    run(actor, world, 8, () => (far = Math.max(far, actor.place.x)));
    expect(far).toBeGreaterThan(290);
    expect(far).toBeLessThanOrEqual(world.right + 46);
    expect(actor.mode).toBe("free");
  });

  it("높은 데서 떨어져도 몸이 0.82배 아래로 눌리지 않는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: 180, y: 20 });
    run(actor, world, 0.5);
    actor.release(5000, world);
    let low = 1;
    run(actor, world, 5, () => (low = Math.min(low, actor.place.stretchY)));
    expect(actor.mode).toBe("free");
    expect(low).toBeLessThan(0.97);
    expect(low).toBeGreaterThan(0.82);
  });

  it("머리를 좌우로 문지르면 들지 않고 쓰다듬는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.update(1 / 60, world);
    actor.grab(180, 170, 0);
    const results = Array.from({ length: 24 }, (_, i) => actor.drag(180 + (i % 4 < 2 ? 14 : -14), 170, i * 40, world));
    expect(results).toContain("rubbed");
    expect(results).not.toContain("lifted");
  });

  it("부른 자리까지 걸어가서 할 일을 한다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    let arrivedAt: number | undefined;
    actor.walkTo({ x: 90, ground: 280 }, () => (arrivedAt = actor.place.x), true);
    expect(actor.isWalking).toBe(true);
    run(actor, world, 3);
    expect(arrivedAt).toBeCloseTo(90, -1);
  });

  it("거쳐 가는 자리를 서지 않고 지나서 끝까지 간다", () => {
    const { world } = createWorld({ left: -2000, right: 2000, back: 0, front: 900 });
    const actor = createActor(START);
    const corner = { x: 480, ground: 420 };
    let isArrived = false;
    let nearest = Infinity;
    let speedAtCorner = 0;
    actor.walkTo({ x: 780, ground: 296 }, () => (isArrived = true), true, 200, [corner]);
    run(actor, world, 8, () => {
      const apart = Math.hypot(actor.place.x - corner.x, (actor.ground - corner.ground) * 1.8);
      if (apart < nearest) [nearest, speedAtCorner] = [apart, actor.speed];
    });
    expect(isArrived).toBe(true);
    expect(nearest).toBeLessThan(16);
    expect(speedAtCorner).toBeGreaterThan(150);
    expect(actor.place.x).toBeCloseTo(780, -1);
  });

  /** 신발 바닥에서 지금 바닥에 닿아 있는 점이 방에서 놓인 자리. 발을 굴리면 뒤꿈치나 앞꿈치가 닿는다 */
  const solesOf = ({ pose, place, isBack }: TActor) =>
    (["leg-l", "leg-r"] as const).map(part => {
      const warp = warpOf(part, figureOf(isBack ? rearOf(SPEC) : SPEC), pose, place);
      const middle = part === "leg-l" ? 100 - M.ax : 100 + M.ax;
      const points = [-6, -3, 0, 3, 6].map(dx => {
        const out = { x: 0, y: 0 };
        warp(middle + dx, GROUND, out);
        return out;
      });
      return { lowest: Math.max(...points.map(({ y }) => y)), ankle: points[2]!, points };
    });

  it.each([false, true])("디딘 발은 걷든 뛰든, 어느 쪽으로 가든, 멈추거나 뒤로 돌든 바닥에서 미끄러지지 않는다(뒷모습 %s)", showsBack => {
    const { world } = createWorld({ left: -5000, right: 5000, back: -2000, front: 2000, scaleAt: () => 0.8, showsBack });
    const moves: Record<string, (actor: TActor, t: number) => void> = {
      걷기: (actor, t) => t === 0 && actor.walkTo({ x: 420, ground: 296 }),
      뛰기: (actor, t) => t === 0 && actor.walkTo({ x: -420, ground: 296 }, undefined, true),
      조이스틱: (actor, t) => actor.steer(t < 1.6 ? 1 : 0, 0, 170),
      앞으로: (actor, t) => actor.steer(0, t < 1.6 ? 1 : 0, 150),
      뒤로: (actor, t) => actor.steer(0, t < 1.6 ? -1 : 0, 150),
      대각선: (actor, t) => actor.steer(0.7, t < 1 ? 0.7 : -0.7, 150),
      뒤집기: (actor, t) => actor.steer(t % 1.4 < 0.7 ? 1 : -1, 0, 170),
      천천히: actor => actor.steer(0.3, 0, 150),
    };
    for (const [name, move] of Object.entries(moves)) {
      const actor = createActor(START);
      actor.setDriven(true);
      actor.update(1 / 60, world);
      const steps = [0, 0];
      let wasBack = false;
      let before: { spot: { x: number; ground: number }; isDown: boolean }[] | undefined;
      for (let frame = 0; frame < 200; frame += 1) {
        move(actor, frame / 60);
        actor.update(1 / 60, world);
        const now = actor.feet.map(({ x, ground, isDown }) => ({ spot: { x, ground }, isDown }));
        // 앞뒤가 바뀌면 같은 발이 화면의 반대쪽 발이 된다.
        if (actor.isBack !== wasBack) before?.reverse();
        wasBack = actor.isBack;
        solesOf(actor).forEach((sole, i) => {
          const foot = actor.feet[i]!;
          if (!actor.isStepping) return;
          // 그려진 신발이 gait가 정한 자리를 벗어나지 않아야 아래에서 잰 것이 화면에서도 맞는다. 가까운 발과 먼 발은 깊이만큼 위아래로 어긋난다.
          if (foot.isDown) expect(Math.abs(sole.lowest - foot.ground), `${name} ${frame}`).toBeLessThan(2);
          // 발끝이 도는 동안에는 신발이 짧아졌다 길어지느라 조금 더 어긋난다.
          if (foot.isDown && Math.abs(foot.roll) < 0.03) expect(Math.abs(sole.ankle.x - foot.x), `${name} ${frame}`).toBeLessThan(Math.abs(actor.pose.turn) > 0.9 ? 0.7 : 1.3);
          if (!foot.isDown && before?.[i]!.isDown) steps[i]! += 1;
          if (foot.isDown && before?.[i]!.isDown) expect(Math.hypot(foot.x - before[i]!.spot.x, foot.ground - before[i]!.spot.ground), `${name} ${frame}`).toBeLessThan(0.001);
        });
        before = now;
      }
      expect(Math.min(...steps), name).toBeGreaterThan(1);
      expect(Math.abs(steps[0]! - steps[1]!), name).toBeLessThan(3);
    }
  });

  it("옆으로 걸으면 가는 쪽으로 돌고, 앞으로 오면 정면을 보고, 멀어지면 비스듬히 돌아선다", () => {
    const { world } = createWorld({ left: -5000, right: 5000, back: -2000, front: 2000 });
    const turnAfter = (x: number, y: number) => {
      const actor = createActor(START);
      actor.steer(x, y, 150);
      run(actor, world, 1);
      return actor.pose.turn;
    };
    expect(turnAfter(1, 0)).toBeGreaterThan(0.9);
    expect(turnAfter(-1, 0)).toBeLessThan(-0.9);
    expect(Math.abs(turnAfter(0, 1))).toBeLessThan(0.1);
    expect(Math.abs(turnAfter(0, -1))).toBeGreaterThan(0.6);
    const actor = createActor(START);
    actor.setDriven(true);
    actor.walkTo({ x: START.x + 60, ground: START.ground });
    // 더 오래 서 있으면 심심해서 몸을 돌려 둘러본다.
    run(actor, world, 2);
    expect(Math.abs(actor.pose.turn)).toBeLessThan(0.02);
    expect(Math.abs(actor.pose.legL.x) + Math.abs(actor.pose.legR.x)).toBeLessThan(0.5);
  });

  describe("등을 보이는 무대", () => {
    const wide = () => createWorld({ left: -5000, right: 5000, back: -5000, front: 5000, showsBack: true }).world;
    const walking = (x: number, y: number) => {
      const world = wide();
      const actor = createActor(START);
      actor.setDriven(true);
      actor.steer(x, y, 150);
      run(actor, world, 1);
      return { actor, world };
    };

    it("안쪽으로 걸으면 등을 보이고, 비스듬히 가면 가는 쪽으로 돌아선 등을 보인다", () => {
      expect(walking(0, -1).actor.isBack).toBe(true);
      expect(Math.abs(walking(0, -1).actor.pose.turn)).toBeLessThan(0.1);
      expect(walking(0.7, -0.7).actor.isBack).toBe(true);
      expect(walking(0.7, -0.7).actor.pose.turn).toBeGreaterThan(0.6);
      expect(walking(-0.7, -0.7).actor.pose.turn).toBeLessThan(-0.6);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0.7, 0.7]] as const) expect(walking(x, y).actor.isBack, `${x} ${y}`).toBe(false);
    });

    it("방향이 문턱에서 흔들려도 앞뒤가 깜빡이지 않는다", () => {
      const { actor, world } = walking(0.95, -0.32);
      let [flips, was] = [0, actor.isBack];
      for (let frame = 0; frame < 120; frame++) {
        const y = -0.32 + 0.07 * Math.sin(frame * 1.7);
        actor.steer(Math.sqrt(1 - y * y), y, 150);
        actor.update(1 / 60, world);
        if (actor.isBack !== was) flips++;
        was = actor.isBack;
      }
      expect(flips).toBe(0);
    });

    it("앞뒤는 몸이 옆을 볼 때만 바뀌고, 그때 팔과 다리가 튀지 않는다", () => {
      const { actor, world } = walking(0, 1);
      /** 팔을 벌리고 접은 각과 무릎. 화면의 [왼쪽, 오른쪽] 차례다 */
      const limbsOf = ({ armL, armR, foldL, foldR, kneeL, kneeR }: TActor["pose"]) => [[armL, foldL, kneeL], [armR, foldR, kneeR]] as const;
      const handsOf = () => [palmOf(actor.pose, false), palmOf(actor.pose, true)].map(palm => toStage(actor.place, palm.x, palm.y).x - actor.x).sort((a, b) => a - b);
      let before = { isBack: actor.isBack, limbs: limbsOf(actor.pose), hands: handsOf() };
      let flips = 0;
      const follow = () => {
        const limbs = limbsOf(actor.pose);
        const hands = handsOf();
        if (actor.isBack !== before.isBack) {
          flips++;
          expect(Math.abs(actor.pose.turn)).toBeGreaterThan(0.85);
          // 어깨가 반대쪽으로 옮겨 가도 두 손은 화면의 그 자리에 있다.
          for (const [i, hand] of hands.entries()) expect(Math.abs(hand - before.hands[i]!)).toBeLessThan(12);
          // 같은 팔다리가 화면의 반대쪽으로 넘어가면서 접은 각의 부호가 바뀐다. 무릎은 화면에서 굽는 쪽이 그대로다.
          for (const [i, [, fold, knee]] of limbs.entries()) {
            const [, wasFold, wasKnee] = before.limbs[1 - i]!;
            expect(Math.abs(fold + wasFold)).toBeLessThan(0.25);
            expect(Math.abs(knee - wasKnee)).toBeLessThan(0.5);
          }
        }
        before = { isBack: actor.isBack, limbs, hands };
      };
      actor.steer(0, -1, 150);
      run(actor, world, 1, follow);
      actor.steer(0, 1, 150);
      run(actor, world, 1, follow);
      expect(flips).toBe(2);
    });

    it("멈추면 잠깐 등을 보이다가 앞으로 돌아서고, 동작을 시작하면 바로 앞을 본다", () => {
      const { actor, world } = walking(0, -1);
      actor.steer(0, 0, 150);
      run(actor, world, 0.25);
      expect(actor.isBack).toBe(true);
      run(actor, world, 0.7);
      expect(actor.isBack).toBe(false);

      const other = walking(0, -1);
      other.actor.begin("wave");
      run(other.actor, other.world, ACT_BEAT);
      expect(other.actor.isBack).toBe(false);
    });

    it("걷다가 잡으면 얼굴이 바로 보인다", () => {
      const { actor, world } = walking(0, -1);
      actor.grab(actor.place.x, actor.place.y - 80, 0);
      actor.update(1 / 60, world);
      expect(actor.isBack).toBe(false);
    });
  });

  it("걸을 때 팔은 다리와 반대로 나가고 어깨와 골반이 엇갈린다", () => {
    const { world } = createWorld({ left: -5000, right: 5000 });
    const actor = createActor(START);
    actor.walkTo({ x: 900, ground: 296 });
    run(actor, world, 1);
    let [together, twisted] = [0, 0];
    run(actor, world, 2, () => {
      const leg = actor.feet[0].x - actor.feet[1].x;
      // 오른쪽으로 걸을 때는 왼팔의 각이 작을수록 손이 앞으로 나간다.
      together += leg * (palmOf(actor.pose, false).x - palmOf(actor.pose, true).x);
      twisted += leg * actor.pose.twist;
    });
    expect(together).toBeLessThan(0);
    expect(twisted).toBeLessThan(0);
  });

  it("방에서 걸을 때는 1초에 두세 걸음 떼고, 빨리 갈수록 걸음이 잦아진다", () => {
    const stepsPerSecond = (pace: number) => 2 / strideSeconds(pace);
    expect(stepsPerSecond(56)).toBeGreaterThan(2.1);
    expect(stepsPerSecond(56)).toBeLessThan(2.6);
    expect(stepsPerSecond(150)).toBeGreaterThan(stepsPerSecond(56) + 1);
  });

  it("걷기 시작하고 걷다가 설 때까지 몸을 크게 누르거나 늘이지 않고 팔도 늘이지 않는다", () => {
    const { world } = createWorld({ left: -5000, right: 5000 });
    const moves: Array<(actor: TActor, t: number) => void> = [
      (actor, t) => t === 0 && actor.walkTo({ x: 320, ground: 296 }),
      (actor, t) => t === 0 && actor.walkTo({ x: 520, ground: 280 }, undefined, true),
      (actor, t) => actor.steer(t < 2 ? 1 : 0, 0, 210),
      (actor, t) => actor.steer(t % 0.5 < 0.15 ? 0.4 : 0, t < 1 ? 0.3 : 0, 150),
    ];
    for (const [index, move] of moves.entries()) {
      const actor = createActor(START);
      actor.setDriven(true);
      actor.update(1 / 60, world);
      for (let frame = 0; frame < 240; frame += 1) {
        move(actor, frame / 60);
        actor.update(1 / 60, world);
        expect(actor.place.stretchY, `${index}번째`).toBeGreaterThan(0.95);
        expect(actor.place.stretchY, `${index}번째`).toBeLessThan(1.05);
        expect(Math.max(actor.pose.reachL, actor.pose.reachR)).toBeLessThanOrEqual(1.12);
      }
    }
  });

  it("걷는 중에 갈 곳을 다시 받아도 그때마다 웅크리지 않는다", () => {
    // 만나기에서 상대 캐릭터는 220ms마다 받은 자리로 다시 걷는다.
    const { world } = createWorld({ left: -5000, right: 5000 });
    const [once, again] = [createActor(START), createActor(START)];
    const to = { x: 900, ground: 296 };
    for (let frame = 0; frame < 180; frame += 1) {
      if (frame === 0) once.walkTo(to, undefined, false, 150);
      if (frame % 13 === 0) again.walkTo(to, undefined, false, 150);
      once.update(1 / 60, world);
      again.update(1 / 60, world);
      expect(again.place.stretchY).toBeCloseTo(once.place.stretchY, 5);
    }
  });

  it("물건을 든 팔은 낮게 두고 빈손을 흔든다", () => {
    const highest = (holding: THolding, name: TAct) => {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.setHolding(holding);
      actor.begin(name);
      const high = { left: 0, right: 0 };
      run(actor, world, 1.4, () => {
        // 팔꿈치를 굽혀 올린 만큼도 손이 높아진다.
        high.left = Math.max(high.left, actor.pose.armL + actor.pose.foldL);
        high.right = Math.max(high.right, actor.pose.armR + actor.pose.foldR);
      });
      return high;
    };
    expect(highest("none", "wave").right).toBeGreaterThan(1.3);
    expect(highest("right", "wave").left).toBeGreaterThan(1.3);
    for (const name of ["wave", "cheer", "yawn", "dance"] as const) expect(highest("right", name).right, name).toBeLessThan(0.75);
  });

  it("놀 것에 손을 뻗으면 놀 것 쪽 손이 그 자리에 닿고, 그 손에 든 것이 있으면 뻗지 않는다", () => {
    const nearest = (name: TAct, side: -1 | 1, holding: THolding = "none") => {
      const { world } = createWorld();
      const actor = createActor(START);
      const aim = { x: START.x + side * 50, y: START.ground - 85 };
      actor.setHolding(holding);
      actor.begin(name, 1.2, side, undefined, aim);
      let gap = Infinity;
      run(actor, world, 1.2, () => {
        const fist = fistOf(actor, side);
        gap = Math.min(gap, Math.hypot(fist.x - aim.x, fist.y - aim.y));
      });
      return gap;
    };
    for (const name of ["reach", "stroke"] as const) {
      for (const side of [-1, 1] as const) {
        expect(nearest(name, side), `${name} ${side}`).toBeLessThan(8);
        expect(nearest(name, side, side > 0 ? "right" : "left"), `${name} ${side}`).toBeGreaterThan(12);
        expect(nearest(name, side, side > 0 ? "left" : "right"), `${name} ${side}`).toBeLessThan(8);
      }
    }
  });

  it("하품하면 입이 천천히 벌어졌다 닫힌다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.begin("yawn");
    const mouths: number[] = [];
    run(actor, world, 3, () => mouths.push(actor.pose.mouthOpen));
    expect(Math.max(...mouths)).toBeGreaterThan(1.2);
    expect(mouths.indexOf(Math.max(...mouths))).toBeGreaterThan(40);
    expect(mouths.at(-1)).toBeLessThan(0.5);
  });

  it("눈은 몇 프레임에 걸쳐 감겼다가 뜬다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
    const blinks: number[] = [];
    run(actor, world, 2.6, () => blinks.push(actor.pose.blink));
    expect(blinks).toContain(0);
    expect(blinks.filter(blink => blink > 0 && blink < 1).length).toBeGreaterThan(4);
    expect(blinks.at(-1)).toBeGreaterThan(0.85);
  });

  it("혼자 두면 바닥 안에서만 돌아다니고, 할 일을 주면 걸어가서 앉거나 가구를 쓴다", () => {
    let turn = 0;
    const { world } = createWorld({ life: { next: () => (turn++ % 2 ? { side: 1, rest: 1, to: { x: 90, ground: 280 } } : { side: -1, rest: 1, to: { x: 274, ground: 303 }, seat: 9, act: "sit" }) } });
    const actor = createActor(START);
    let sat = false;
    const seen = new Set<number>();
    run(actor, world, 180, () => {
      sat ||= actor.isSeated;
      seen.add(Math.round(actor.place.x / 20));
      expect(actor.place.x).toBeGreaterThanOrEqual(world.left - 1);
      expect(actor.place.x).toBeLessThanOrEqual(world.right + 1);
    });
    expect(sat).toBe(true);
    expect(seen.size).toBeGreaterThan(4);
  });

  it("꾸미는 동안과 엎어져 있을 때는 돌아다니지 않는다", () => {
    const stats = { fullness: 80, energy: 80, happiness: 80 };
    for (const mind of [{ ...stats, staysPut: true, isDown: false }, { ...stats, staysPut: false, isDown: true }]) {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.setMind(mind);
      run(actor, world, 40, () => expect(Math.abs(actor.place.x - START.x)).toBeLessThan(8));
    }
  });

  it("걷는 범위가 좁아지면 밖에 서 있던 캐릭터가 폴짝 뛰어 안으로 들어온다", () => {
    const wide = createWorld({ left: 0, front: 367 }).world;
    const narrow = createWorld().world;
    const actor = createActor({ x: 20, ground: 360 });
    actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
    run(actor, wide, 0.2);
    expect(actor.ground).toBe(360);

    actor.keepInside(narrow, true);
    let highest = 0;
    run(actor, narrow, 0.6, () => (highest = Math.max(highest, actor.lift)));
    expect(highest).toBeGreaterThan(4);
    expect([actor.place.x, actor.ground, actor.lift]).toEqual([60, 312, 0]);
  });

  it("의자로 뛰는 중에 범위가 좁아져도 앉을 자리에 내려앉는다", () => {
    const wide = createWorld({ left: 0 }).world;
    const narrow = createWorld().world;
    const actor = createActor(START);
    actor.jumpTo({ x: 40, ground: 303, lift: 9 }, 24, 0.5);
    run(actor, wide, 0.2);
    actor.keepInside(narrow, false);
    run(actor, narrow, 0.35);
    expect([actor.place.x, actor.ground, actor.lift]).toEqual([40, 303, 9]);
  });

  it("바닥에 앉으면 무릎이 바닥에 닿고, 의자에 앉으면 발이 자리 높이만큼 떠 있다", () => {
    const { world } = createWorld();
    for (const { lift, drop, kneel } of [{ lift: -8, drop: KNEEL_DROP, kneel: 1 }, { lift: 25, drop: SEAT_DROP, kneel: 0 }]) {
      const actor = createActor(START);
      actor.sitAt({ ...START, lift }, 60);
      run(actor, world, 2);
      expect(actor.pose.kneel).toBeCloseTo(kneel, 1);
      expect(Math.abs(toStage(actor.place, CX, GROUND - drop).y - (START.ground - lift))).toBeLessThan(4);
    }
  });

  it("앉고 일어날 때 뛰지 않고 자리와 바닥 사이에서만 움직인다", () => {
    for (const lift of [-8, 2, 25]) {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.sitAt({ x: START.x + 30, ground: START.ground - 4, lift }, 1);
      const [low, high] = [Math.min(0, lift), Math.max(0, lift)];
      const heads: number[] = [];
      run(actor, world, 3.4, () => {
        expect(actor.lift).toBeGreaterThanOrEqual(low - 0.01);
        expect(actor.lift).toBeLessThanOrEqual(high + 0.01);
        heads.push(toStage(actor.place, CX, M.chin).y);
      });
      expect(actor.lift).toBe(0);
      expect(actor.act).toBeUndefined();
      // 한 프레임에 머리가 튀지 않는다.
      for (let i = 1; i < heads.length; i += 1) expect(Math.abs(heads[i]! - heads[i - 1]!), `${lift} ${i}`).toBeLessThan(5);
    }
  });

  it("걷는 중에 범위가 좁아지면 가던 곳을 범위 안으로 고친다", () => {
    const wide = createWorld({ front: 367 }).world;
    const narrow = createWorld().world;
    const actor = createActor(START);
    actor.walkTo({ x: 220, ground: 360 });
    run(actor, wide, 0.1);
    actor.keepInside(narrow, false);
    run(actor, narrow, 3);
    expect(actor.ground).toBeLessThanOrEqual(312);
  });

  it("돌보기를 시작하면 들려 있던 캐릭터를 바닥에 세운다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: 200, y: 80 });
    actor.settle(world);
    actor.begin("eat", 2.2);
    run(actor, world, 1);
    expect(actor.isGrabbed).toBe(false);
    expect(actor.lift).toBeCloseTo(0);
    expect(actor.pose.bites).toBeGreaterThan(0);
  });

  it("프레임이 끊겨도 값이 튀지 않는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: 260, y: 60 });
    actor.release(220, world);
    for (let i = 0; i < 60; i++) {
      actor.update(0.5, world);
      expect(Object.values(actor.place).every(Number.isFinite)).toBe(true);
    }
  });
});

describe("혼자 하는 동작", () => {
  /** 동작을 끝까지 하고 선 뒤 1초까지, 몸을 가장 누른 배율과 가장 늘인 배율과 가장 길게 늘인 팔 */
  const rangeOf = (name: TAct, holding: THolding = "none") => {
    const { world, marks } = createWorld({ left: -5000, right: 5000 });
    const actor = createActor(START);
    actor.setDriven(true);
    actor.setHolding(holding);
    actor.update(1 / 60, world);
    actor.begin(name);
    const seen = { low: 1, high: 1, reach: 1 };
    let rested = 0;
    for (let frame = 0; frame < 600 && rested < 60; frame += 1) {
      actor.update(1 / 60, world);
      rested = !actor.act && actor.lift < 0.5 ? rested + 1 : 0;
      seen.low = Math.min(seen.low, actor.place.stretchY);
      seen.high = Math.max(seen.high, actor.place.stretchY);
      seen.reach = Math.max(seen.reach, actor.pose.reachL, actor.pose.reachR);
    }
    return { ...seen, marks };
  };

  it("먹는 동안 몸을 0.95배에서 1.05배 사이로만 누르고 늘인다", () => {
    const { low, high, reach } = rangeOf("eat", "both");
    expect(low).toBeGreaterThan(0.95);
    expect(high).toBeLessThan(1.05);
    expect(reach).toBe(1);
  });

  it("뛰어오르는 동작과 착지는 몸을 0.88배 아래로 누르지 않는다", () => {
    for (const name of ["cheer", "hop", "show", "land"] as const) {
      const { low, high } = rangeOf(name);
      expect(low, name).toBeGreaterThan(0.88);
      expect(high, name).toBeLessThan(1.15);
    }
  });

  it("만세는 변주마다 팔을 드는 높이와 때가 다르고, 같은 변주는 늘 같다", () => {
    const shapeOf = (variant: number) => {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.setDriven(true);
      actor.begin("cheer", undefined, 1, undefined, undefined, variant);
      const shape: number[] = [];
      run(actor, world, 1.6, () => shape.push(actor.pose.armL, actor.pose.armR));
      return shape;
    };
    const apart = (a: number[], b: number[]) => Math.max(...a.map((value, i) => Math.abs(value - b[i]!)));
    const shapes = Array.from({ length: CHEER_VARIANTS }, (_, i) => shapeOf(i));
    shapes.forEach((shape, i) => {
      expect(apart(shape, shapeOf(i))).toBe(0);
      for (const other of shapes.slice(i + 1)) expect(apart(shape, other)).toBeGreaterThan(0.6);
    });
  });

  it("새 옷을 보여 줄 때 왼쪽과 오른쪽으로 모두 돌아서 옷의 옆을 보인다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setDriven(true);
    actor.begin("show");
    const turns: number[] = [];
    run(actor, world, 2.8, () => turns.push(actor.pose.turn));
    expect(Math.min(...turns)).toBeLessThan(-0.4);
    expect(Math.max(...turns)).toBeGreaterThan(0.4);
  });

  it("혼자 하는 동작을 어느 때에 끊거나 다른 동작으로 이어도 손이 한 프레임에 튀지 않고, 앞에 그리던 팔은 내려온 뒤에 뒤로 간다", () => {
    const acts: TAct[] = ["wave", "cheer", "show", "dance", "yawn", "look", "hungry", "sulk", "admire", "love"];
    for (const name of acts) {
      for (let at = 0.2; at < 2.4; at += 0.3) {
        for (const next of [undefined, "wave"] as const) {
          const { world } = createWorld();
          const actor = createActor(START);
          actor.setDriven(true);
          actor.begin(name);
          run(actor, world, at);
          if (next) actor.begin(next);
          else actor.settle(world);
          let before = [palmOf(actor.pose, false), palmOf(actor.pose, true)];
          let layers = [actor.pose.overL, actor.pose.overR];
          run(actor, world, 0.8, () => {
            const now = [palmOf(actor.pose, false), palmOf(actor.pose, true)];
            now.forEach((palm, i) => expect(Math.hypot(palm.x - before[i]!.x, palm.y - before[i]!.y), `${name} ${at.toFixed(1)} ${next}`).toBeLessThan(45));
            const over = [actor.pose.overL, actor.pose.overR];
            over.forEach((layer, i) => {
              if (layers[i] !== 0 && layer === 0) expect(Math.abs(i ? actor.pose.foldR : actor.pose.foldL), `${name} ${at.toFixed(1)}`).toBeLessThan(0.6);
            });
            before = now;
            layers = over;
          });
        }
      }
    }
  });

  it("움직임 줄이기에서는 말하거나 눌려도 팔을 들거나 몸을 밀지 않고, 혼자 하는 동작이 끝나면 제자세로 돌아온다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setStill(true);
    actor.setDriven(true);
    run(actor, world, 0.5);
    const { armL, armR, bend } = actor.pose;
    actor.talk(1);
    actor.grab(FACE.x, FACE.y, 0);
    actor.release(60, world);
    run(actor, world, 1.9, () => {
      expect(Math.abs(actor.pose.armL - armL) + Math.abs(actor.pose.armR - armR)).toBeLessThan(0.06);
      expect(Math.abs(actor.pose.bend - bend)).toBeLessThan(0.3);
    });
    for (const name of ["cheer", "love", "sulk", "yawn", "show"] as const) {
      actor.begin(name);
      run(actor, world, 4.5);
      expect(actor.act, name).toBeUndefined();
      expect(Math.abs(actor.pose.armL) + Math.abs(actor.pose.armR) + Math.abs(actor.pose.foldL) + Math.abs(actor.pose.foldR), name).toBeLessThan(0.1);
    }
    expect(actor.isAtRest).toBe(true);
  });

  it("말할 때 빈손이면 손짓하고, 손을 잡고 있으면 맞잡은 팔을 두고 고개만 끄덕인다", () => {
    const moved = (isLinked: boolean) => {
      const { world } = createWorld();
      const actor = createActor(START);
      actor.setDriven(true);
      if (isLinked) actor.setLink(1);
      run(actor, world, 1.5);
      const { armL, armR, pitch } = actor.pose;
      actor.talk(1);
      const most = { arm: 0, nod: 0 };
      run(actor, world, 1.6, () => {
        most.arm = Math.max(most.arm, Math.abs(actor.pose.armL - armL), Math.abs(actor.pose.armR - armR));
        most.nod = Math.max(most.nod, actor.pose.pitch - pitch);
      });
      return most;
    };
    expect(moved(false).arm).toBeGreaterThan(0.15);
    expect(moved(true).arm).toBeLessThan(0.06);
    for (const isLinked of [true, false]) expect(moved(isLinked).nod).toBeGreaterThan(0.08);
  });

  it("혼자 하는 동작은 팔을 1.12배 넘게 늘이지 않는다", () => {
    const acts: TAct[] = ["wave", "hop", "dance", "yawn", "look", "sit", "hungry", "sulk", "admire", "show", "land", "eat", "love", "stroll", "cheer", "stroke"];
    for (const holding of ["none", "right", "each"] as const) {
      for (const name of acts) {
        const { reach } = rangeOf(name, holding);
        expect(reach, `${name}, ${holding}`).toBeLessThanOrEqual(1.12);
      }
    }
  });

  it("들려서 버둥거릴 때도 팔을 1.12배 넘게 늘이지 않는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: FACE.x, y: FACE.y - 100 });
    let reach = 1;
    run(actor, world, 2, () => (reach = Math.max(reach, actor.pose.reachL, actor.pose.reachR)));
    expect(actor.mode).toBe("held");
    expect(reach).toBeGreaterThan(1.03);
    expect(reach).toBeLessThanOrEqual(1.12);
  });

  it("우산을 받친 손은 걸으면서 허리를 밀어도 손잡이에서 떨어지지 않고 팔은 1.12배까지만 늘인다", () => {
    const { world } = createWorld({ left: -5000, right: 5000 });
    for (const [side, toward] of [
      [1, 1],
      [1, -1],
      [-1, 1],
    ] as const) {
      const actor = createActor(START);
      actor.setDriven(true);
      actor.setShelter(side);
      run(actor, world, 0.6);
      const seen = { reach: 1, off: 0 };
      for (let frame = 0; frame < 150; frame += 1) {
        actor.steer(frame < 110 ? toward : 0, 0, 210);
        actor.update(1 / 60, world);
        const fist = fistOf(actor, side);
        const held = gripAt(side, actor.pose.turn);
        const grip = toStage(actor.place, held.x, held.y);
        seen.reach = Math.max(seen.reach, side > 0 ? actor.pose.reachR : actor.pose.reachL);
        // 몸을 돌리는 동안에는 팔꿈치가 반대로 넘어가느라 손이 잠깐 늦는다.
        if (frame > 24 && frame < 110) seen.off = Math.max(seen.off, Math.hypot(fist.x - grip.x, fist.y - grip.y));
      }
      expect(seen.reach, `${side}, ${toward}`).toBeLessThanOrEqual(1.12);
      expect(seen.off, `${side}, ${toward}`).toBeLessThan(9);
    }
  });

  it("먹던 것은 마지막 한 입에 들어 올리면서 줄어든다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setHolding("both");
    actor.update(1 / 60, world);
    actor.begin("eat", 2.2);
    run(actor, world, 1.6);
    expect(actor.pose.itemScale).toBeGreaterThan(0.9);
    const armAt = actor.pose.armL;
    run(actor, world, 0.48);
    expect(actor.pose.itemScale).toBeLessThan(0.1);
    expect(actor.pose.armL).toBeGreaterThan(armAt + 0.8);
  });
});

describe("기분 동작", () => {
  type TRead = (actor: TActor) => number;
  const READ = {
    yaw: actor => actor.pose.yaw,
    pitch: actor => actor.pose.pitch,
    tilt: actor => actor.pose.tilt,
    bend: actor => actor.pose.bend,
    sway: actor => actor.place.angle,
    arm: actor => actor.pose.armL,
  } satisfies Record<string, TRead>;
  type TPart = keyof typeof READ;

  /** 동작을 처음부터 끝까지 돌리며 프레임마다 읽은 값 */
  const record = (name: TAct, parts: TPart[], side: -1 | 1 = 1) => {
    const { world } = createWorld({ left: -5000, right: 5000 });
    const actor = createActor(START);
    actor.setDriven(true);
    actor.update(1 / 60, world);
    actor.begin(name, undefined, side);
    const series = Object.fromEntries(parts.map(part => [part, [] as number[]])) as Record<TPart, number[]>;
    while (actor.act) {
      actor.update(1 / 60, world);
      for (const part of parts) series[part].push(READ[part](actor));
    }
    return series;
  };

  /** 가장 크게 움직인 폭의 반에 처음 닿는 때(초) */
  const halfway = (values: number[]) => {
    const peak = Math.max(...values.map(Math.abs));
    return (values.findIndex(value => Math.abs(value) >= peak / 2) + 1) / 60;
  };

  /** follower가 leader를 몇 초 늦게 따라가는지. 평균을 뺀 두 흐름이 가장 잘 겹치는 시차다 */
  const lagOf = (leader: number[], follower: number[]) => {
    const centered = (values: number[]) => {
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      return values.map(value => value - mean);
    };
    const [a, b] = [centered(leader), centered(follower)];
    let best = { frames: 0, score: -Infinity };
    for (let frames = 0; frames <= 30; frames += 1) {
      let score = 0;
      for (let i = 30; i + frames < a.length - 20; i += 1) score += a[i]! * b[i + frames]!;
      if (score > best.score) best = { frames, score };
    }
    return best.frames / 60;
  };

  it("두리번, 삐짐, 구경은 고개가 먼저 가고 몸과 팔이 차례로 뒤따른다", () => {
    for (const name of ["look", "sulk", "admire"] as const) {
      const { yaw, bend, arm } = record(name, ["yaw", "bend", "arm"]);
      expect(halfway(bend), name).toBeGreaterThan(halfway(yaw) + 0.04);
      expect(halfway(arm), name).toBeGreaterThan(halfway(bend) + 0.04);
    }
  });

  it("배고프면 고개부터 떨구고, 배가 울린 뒤에 두 손을 배로 모은다", () => {
    const { world } = createWorld();
    const said: number[] = [];
    let time = 0;
    world.say = () => said.push(time);
    const actor = createActor(START);
    actor.setDriven(true);
    actor.update(1 / 60, world);
    actor.begin("hungry");
    const pitch: number[] = [];
    const arm: number[] = [];
    let nearest = Infinity;
    while (actor.act) {
      actor.update(1 / 60, world);
      time += 1 / 60;
      pitch.push(actor.pose.pitch);
      arm.push(actor.pose.armL);
      const belly = partAt(actor, "torso", 100, M.yw + 9);
      nearest = Math.min(nearest, Math.max(...([-1, 1] as const).map(side => Math.hypot(fistOf(actor, side).x - belly.x, fistOf(actor, side).y - belly.y))));
    }
    expect(said).toHaveLength(1);
    expect(halfway(pitch)).toBeLessThan(said[0]!);
    expect(halfway(arm)).toBeGreaterThan(said[0]! + 0.1);
    expect(nearest).toBeLessThan(9);
  });

  it("춤은 몸이 먼저 흔들리고 머리, 팔 순서로 늦게 따라간다", () => {
    const { sway, tilt, arm } = record("dance", ["sway", "tilt", "arm"]);
    const [head, arms] = [lagOf(sway, tilt), lagOf(sway, arm)];
    expect(head).toBeGreaterThan(0.06);
    expect(arms).toBeGreaterThan(head + 0.03);
  });
});

describe("가만히 서 있을 때", () => {
  /** 숨과 느린 흔들림만 있을 때 자세가 움직이는 폭 */
  const CALM = { yaw: 0.02, tilt: 0.03, sway: 0.004, bend: 1.5, arm: 0.03, rise: 0.3 };
  const standFor = (seconds: number, prepare?: (actor: TActor) => void) => {
    const { world } = createWorld();
    const actor = createActor(START);
    // 혼자 돌아다니거나 동작을 고르지 않게 해서 서 있는 자세만 잰다.
    actor.setDriven(true);
    prepare?.(actor);
    const most = { yaw: 0, tilt: 0, sway: 0, bend: 0, arm: 0, rise: 0 };
    const grow = (key: keyof typeof most, value: number) => (most[key] = Math.max(most[key], Math.abs(value)));
    run(actor, world, seconds, () => {
      grow("yaw", actor.pose.yaw);
      grow("tilt", actor.pose.tilt);
      grow("sway", actor.place.angle);
      grow("bend", actor.pose.bend);
      grow("arm", Math.max(Math.abs(actor.pose.armL), Math.abs(actor.pose.armR)));
      grow("rise", actor.place.y - START.ground);
    });
    return { actor, world, most, moved: (Object.keys(CALM) as (keyof typeof CALM)[]).filter(key => most[key] > CALM[key]) };
  };

  it("6초 동안 서 있으면 자세를 한 번 이상 바꾼다", () => {
    expect(standFor(6).moved.length).toBeGreaterThan(0);
  });

  it("오래 서 있으면 같은 몸짓만 되풀이하지 않고 머리, 몸, 팔을 고루 쓴다", () => {
    const { moved } = standFor(40);
    expect(moved).toEqual(expect.arrayContaining(["yaw", "tilt", "sway", "arm"]));
  });

  it("움직임 줄이기에서는 서 있는 자세를 바꾸지 않는다", () => {
    const { most } = standFor(20, actor => actor.setStill(true));
    expect(most).toEqual({ yaw: 0, tilt: 0, sway: 0, bend: 0, arm: 0, rise: 0 });
  });

  it("엎어져 있을 때는 몸짓을 하지 않는다", () => {
    const { moved } = standFor(20, actor => actor.setMind({ fullness: 0, energy: 0, happiness: 0, staysPut: false, isDown: true }));
    expect(moved).toEqual([]);
  });

  it("손을 잡고 서 있으면 고개만 움직이고 맞잡은 팔은 그대로 둔다", () => {
    const linked = standFor(40, actor => actor.setLink(1, true));
    const held: number[] = [];
    const free: number[] = [];
    run(linked.actor, linked.world, 20, () => {
      held.push(linked.actor.pose.armR);
      free.push(linked.actor.pose.armL);
    });
    for (const arm of [held, free]) expect(Math.max(...arm) - Math.min(...arm)).toBeLessThan(0.02);
    expect(linked.most.rise).toBeLessThan(CALM.rise);
    expect(linked.moved).toEqual(expect.arrayContaining(["yaw", "tilt"]));
  });

  it("몸짓을 하다가 걸으면 그만두고, 서고 나서 2초 동안은 다시 하지 않는다", () => {
    const { actor, world } = standFor(2.6);
    actor.steer(1, 0, 110);
    run(actor, world, 1);
    actor.steer(0, 0, 110);
    run(actor, world, 0.6);
    const moves: number[] = [];
    run(actor, world, 1.2, () => moves.push(Math.abs(actor.pose.tilt), Math.abs(actor.pose.armL), Math.abs(actor.pose.yaw)));
    expect(Math.max(...moves)).toBeLessThan(0.04);
  });
});

describe("동작 사이 잇기", () => {
  it("걷다가 시작한 동작은 걸음이 멎을 때까지 한 박자 기다렸다가 팔을 든다", () => {
    const { world } = createWorld({ left: -400, right: 800 });
    const waveAfter = (isWalking: boolean) => {
      const actor = createActor(START);
      actor.setDriven(true);
      actor.update(1 / 60, world);
      if (isWalking) {
        actor.steer(1, 0, 110);
        run(actor, world, 1);
      }
      actor.begin("wave");
      run(actor, world, ACT_BEAT - 1 / 60);
      return actor;
    };
    const standing = waveAfter(false);
    const walking = waveAfter(true);
    const armsOf = (actor: TActor) => Math.abs(actor.pose.armR) + Math.abs(actor.pose.armL);
    expect(standing.actTime).toBeGreaterThan(ACT_BEAT - 2 / 60);
    expect(walking.act).toBe("wave");
    expect(walking.actTime).toBe(0);
    expect(armsOf(walking)).toBeLessThan(0.2);
    run(walking, world, 0.5);
    expect(armsOf(walking)).toBeGreaterThan(0.5);
  });

  it("둘이 하는 동작은 걸어온 쪽과 서 있던 쪽이 같은 때에 시작한다", () => {
    const { world } = createWorld({ left: -400, right: 800 });
    const lead = createActor({ x: 60, ground: 296 });
    const mate = createActor({ x: 300, ground: 296 });
    for (const actor of [lead, mate]) {
      actor.setDriven(true);
      actor.update(1 / 60, world);
    }
    lead.steer(1, 0, 110);
    for (let t = 0; t < 1; t += 1 / 60) {
      lead.update(1 / 60, world);
      mate.update(1 / 60, world);
    }
    lead.begin("embrace", undefined, 1, { x: mate.x, ground: mate.ground, place: mate.place, isLead: true, variant: 0 });
    mate.begin("embrace", undefined, -1, { x: lead.x, ground: lead.ground, place: lead.place, isLead: false, variant: 0 });
    for (let t = 0; t < 0.5; t += 1 / 60) {
      lead.update(1 / 60, world);
      mate.update(1 / 60, world);
      expect(lead.actLeft).toBeCloseTo(mate.actLeft, 5);
    }
  });
});

describe("직접 몰기", () => {
  it("steer로 미는 쪽으로 걷고, 놓으면 선다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setDriven(true);
    actor.update(1 / 60, world);
    actor.steer(1, 0, 150);
    run(actor, world, 0.5);
    expect(actor.place.x).toBeGreaterThan(START.x + 40);
    expect(actor.isWalking).toBe(true);
    const stoppedAt = actor.place.x;
    actor.steer(0, 0, 150);
    run(actor, world, 0.6);
    expect(actor.isWalking).toBe(false);
    expect(actor.place.x).toBeLessThan(stoppedAt + 30);
  });

  it("직접 모는 캐릭터는 혼자 돌아다니지 않는다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.setDriven(true);
    run(actor, world, 30);
    expect(actor.place.x).toBeCloseTo(START.x, 0);
    expect(actor.ground).toBeCloseTo(START.ground, 0);
  });

  it("world.fit이 있으면 막힌 곳으로 들어가지 않는다", () => {
    const { world } = createWorld({ fit: (x, ground) => ({ x: Math.min(x, 200), ground }) });
    const actor = createActor(START);
    actor.setDriven(true);
    actor.update(1 / 60, world);
    actor.steer(1, 0, 150);
    run(actor, world, 1);
    expect(actor.place.x).toBeLessThanOrEqual(200);
  });

  it("미는 세기가 약하면 느리게 걷는다", () => {
    const walked = (power: number) => {
      const { world } = createWorld({ left: -5000, right: 5000 });
      const actor = createActor(START);
      actor.setDriven(true);
      actor.update(1 / 60, world);
      actor.steer(power, 0, 150);
      run(actor, world, 1);
      return actor.place.x - START.x;
    };
    expect(walked(0.4)).toBeLessThan(walked(1) * 0.7);
  });
});

describe("둘이 하는 동작", () => {
  const SCALE = 0.83;

  /** 머리 둘레에서 높이 y인 곳의 오른쪽 끝 */
  const headEdgeAt = (actor: TActor, y: number) => {
    let edge = -Infinity;
    for (let turn = -90; turn <= 90; turn += 2) {
      const at = partAt(actor, "head", 100 + M.a * Math.cos((turn * Math.PI) / 180), HEAD_CENTER[1] + (M.h / 2) * Math.sin((turn * Math.PI) / 180));
      if (Math.abs(at.y - y) < 3 * SCALE) edge = Math.max(edge, at.x);
    }
    return edge;
  };

  const GAPS = { embrace: DUO_GAP.embrace, kiss: DUO_GAP.kiss, caress: DUO_GAP.stroke, five: DUO_GAP.five };

  /** 왼쪽에 선 lead가 만나기에서 서는 거리만큼 떨어진 mate에게 청한다. heights는 두 사람의 키(cm)다 */
  const pair = (mine: keyof typeof GAPS, theirs: TAct, variant: number, heights: readonly [number, number] = [BASE_HEIGHT, BASE_HEIGHT]) => {
    const statures = heights.map(statureOf) as [number, number];
    const gap = (GAPS[mine] * (statures[0] + statures[1])) / 2;
    const { world, marks } = createWorld({ left: -2000, right: 2000 });
    const lead = createActor(START);
    const mate = createActor({ x: START.x + gap * SCALE, ground: START.ground });
    for (const [i, actor] of [lead, mate].entries()) {
      actor.setStature(statures[i]!);
      actor.setDriven(true);
      actor.update(1 / 60, world);
    }
    lead.begin(mine, undefined, 1, { x: mate.x, ground: mate.ground, place: mate.place, isLead: true, variant });
    mate.begin(theirs, undefined, -1, { x: lead.x, ground: lead.ground, place: lead.place, isLead: false, variant });
    const step = (seconds: number, each?: () => void) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        lead.update(1 / 60, world);
        mate.update(1 / 60, world);
        each?.();
      }
    };
    // 둘이 하는 동작은 한 박자 서 있다가 시작한다. 테스트의 때는 시작한 뒤부터 잰다.
    step(ACT_BEAT);
    return { world, marks, lead, mate, step };
  };

  it("하이파이브는 두 손이 가운데에서 만나고, 만난 자리의 표시는 청한 쪽만 낸다", () => {
    for (let variant = 0; variant < DUET_VARIANTS.five; variant += 1) {
      const { lead, mate, marks, step } = pair("five", "five", variant);
      let closest = Infinity;
      step(2, () => {
        const mine = fistOf(lead, 1);
        const theirs = fistOf(mate, -1);
        closest = Math.min(closest, Math.hypot(mine.x - theirs.x, mine.y - theirs.y));
      });
      expect(closest, `변주 ${variant}`).toBeLessThan(9 * SCALE);
      expect(marks.filter(mark => mark === "pop").length, `변주 ${variant}`).toBe(variant === 2 ? 2 : 1);
      expect(lead.act).toBeUndefined();
      expect(lead.lift).toBeCloseTo(0, 0);
    }
  });

  it("손을 잡으면 LINK_GAP만큼 떨어진 두 사람의 손이 가운데에서 만나고 팔을 늘이지 않는다", () => {
    const { world } = createWorld({ left: -5000, right: 5000 });
    const lead = createActor(START);
    const mate = createActor({ x: START.x + LINK_GAP * SCALE, ground: START.ground, phase: 2.2 });
    for (const actor of [lead, mate]) actor.setDriven(true);
    lead.setLink(1);
    mate.setLink(-1);
    for (let frame = 0; frame < 150; frame += 1) {
      for (const actor of [lead, mate]) {
        // 서서 잡은 뒤 같이 걷는다.
        actor.steer(frame < 60 ? 0 : 1, 0, 150);
        actor.update(1 / 60, world);
        expect(Math.max(actor.pose.reachL, actor.pose.reachR)).toBeLessThanOrEqual(1.12);
      }
      if (frame < 45) continue;
      const [mine, theirs] = [fistOf(lead, 1), fistOf(mate, -1)];
      expect(Math.abs(mine.x - theirs.x), `${frame}번째 프레임`).toBeLessThan(12 * SCALE);
      expect(Math.abs(mine.y - theirs.y), `${frame}번째 프레임`).toBeLessThan(14 * SCALE);
    }
    lead.setLink(0);
    run(lead, world, 0.6);
    expect(lead.pose.reachR).toBeCloseTo(1, 1);
  });

  it("손을 잡으면 앞에 그리기로 한 쪽만 앞에 서고, 둘이 하는 동작을 하면 그 동작이 정한 순서를 따른다", () => {
    const { world } = createWorld({ left: -2000, right: 2000 });
    const lead = createActor(START);
    const mate = createActor({ x: START.x + LINK_GAP * SCALE, ground: START.ground });
    lead.setLink(1);
    mate.setLink(-1, true);
    expect(lead.front).toBe(0);
    expect(mate.front).toBeGreaterThan(0);
    expect(mate.front).toBeLessThan(1);
    lead.begin("embrace", undefined, 1, { x: mate.x, ground: mate.ground, place: mate.place, isLead: true, variant: 0 });
    mate.begin("embrace", undefined, -1, { x: lead.x, ground: lead.ground, place: lead.place, isLead: false, variant: 0 });
    for (const actor of [lead, mate]) actor.update(1 / 60, world);
    expect(lead.front).toBeGreaterThan(mate.front);
    mate.setLink(0);
    run(mate, world, 6);
    expect(mate.front).toBe(0);
  });

  describe("키가 다른 두 사람", () => {
    const { min, max } = HEIGHT_RANGE;
    const HEIGHTS: (readonly [number, number])[] = [
      [173, 161],
      [161, 173],
      [150, 185],
      [min, max],
      [max, min],
      [min, min],
      [max, max],
    ];

    const mouthOf = (actor: TActor) => partAt(actor, "mouth", 100, MOUTH_Y);

    /** 입술이 상대의 입보다 얼마나 위에 닿는지 */
    const lipsOver = (variant: number, heights?: readonly [number, number]) => {
      const { lead, mate, step } = pair("kiss", "blush", variant, heights);
      step(KISS_AT);
      return (mouthOf(mate).y - mouthOf(lead).y) / SCALE;
    };

    it("뽀뽀하는 입술은 키가 같을 때 닿던 높이에 닿는다", () => {
      for (let variant = 0; variant < DUET_VARIANTS.kiss; variant += 1) {
        const usual = lipsOver(variant);
        for (const heights of HEIGHTS) expect(Math.abs(lipsOver(variant, heights) - usual), `${heights.join(" ")} 변주 ${variant}`).toBeLessThan(5.5);
      }
    });

    it("얼굴 높이를 맞추는 동안 발은 키가 같을 때만큼만 바닥에서 뜬다", () => {
      const solesOf = (heights: readonly [number, number]) => {
        const { lead, mate, step } = pair("kiss", "blush", 2, heights);
        step(0.8);
        return [lead, mate].map(actor => Math.max(partAt(actor, "leg-l", 92, GROUND - 2).y, partAt(actor, "leg-r", 108, GROUND - 2).y) - actor.ground);
      };
      for (const [mine, theirs] of [
        [min, max],
        [max, min],
      ] as const) {
        const [lead, mate] = solesOf([mine, theirs]);
        expect(Math.abs(lead! - solesOf([mine, mine])[0]!), `청한 쪽 ${mine}`).toBeLessThan(3 * SCALE);
        expect(Math.abs(mate! - solesOf([theirs, theirs])[1]!), `받는 쪽 ${theirs}`).toBeLessThan(3 * SCALE);
      }
    });

    it("하이파이브는 두 손이 만난다", () => {
      for (const heights of HEIGHTS)
        for (let variant = 0; variant < DUET_VARIANTS.five; variant += 1) {
          const { lead, mate, step } = pair("five", "five", variant, heights);
          let closest = Infinity;
          step(2, () => {
            const [mine, theirs] = [fistOf(lead, 1), fistOf(mate, -1)];
            closest = Math.min(closest, Math.hypot(mine.x - theirs.x, mine.y - theirs.y));
          });
          expect(closest, `${heights.join(" ")} 변주 ${variant}`).toBeLessThan(9 * SCALE);
        }
    });

    it("쓰다듬는 손은 상대의 머리에, 꼬집는 손은 볼에 닿는다", () => {
      for (const heights of HEIGHTS)
        for (let variant = 0; variant < DUET_VARIANTS.caress; variant += 1) {
          const { lead, mate, step } = pair("caress", "petted", variant, heights);
          step(0.9);
          step(1, () => {
            const fist = fistOf(lead, 1);
            const want = variant === 2 ? partAt(mate, "head", CHEEK[0], CHEEK[1]) : partAt(mate, "head", 94, 14);
            expect(Math.hypot(fist.x - want.x, fist.y - want.y), `${heights.join(" ")} 변주 ${variant}`).toBeLessThan((variant === 2 ? 11 : 15) * SCALE);
          });
        }
    });

    it.each(HEIGHTS)("둘이 하는 동작에서 팔을 1.12배 넘게 늘이지 않는다: %i와 %i", (...heights) => {
      for (const [mine, theirs] of [
        ["embrace", "embrace"],
        ["kiss", "blush"],
        ["caress", "petted"],
        ["five", "five"],
      ] as const)
        for (let variant = 0; variant < 3; variant += 1) {
          const { lead, mate, step } = pair(mine, theirs, variant, heights);
          let reach = 1;
          step(3.4, () => (reach = Math.max(reach, lead.pose.reachL, lead.pose.reachR, mate.pose.reachL, mate.pose.reachR)));
          expect(reach, `${mine} ${variant} ${heights.join(" ")}`).toBeLessThan(1.13);
        }
    });

    it("키 차이가 크면 안을 때 작은 쪽을 앞에 그려서 얼굴이 가리지 않는다", () => {
      for (const [heights, isLeadFront] of [
        [[min, max], true],
        [[max, min], false],
        [[161, 173], true],
        [[173, 161], false],
        [[161, 161], true],
      ] as const) {
        const { lead, mate, step } = pair("embrace", "embrace", 0, heights);
        step(1);
        expect(lead.front > mate.front, heights.join(" ")).toBe(isLeadFront);
      }
    });

    it("손을 잡고 걸어도 두 손이 떨어지지 않는다", () => {
      for (const heights of HEIGHTS) {
        const [mine, theirs] = heights.map(statureOf) as [number, number];
        const { world } = createWorld({ left: -5000, right: 5000 });
        const lead = createActor(START);
        const mate = createActor({ x: START.x + (LINK_GAP * SCALE * (mine + theirs)) / 2, ground: START.ground, phase: 2.2 });
        lead.setStature(mine);
        mate.setStature(theirs);
        for (const actor of [lead, mate]) actor.setDriven(true);
        for (let frame = 0; frame < 150; frame += 1) {
          const apart = Math.abs(mate.x - lead.x) / SCALE;
          lead.setLink(1, false, apart / mine, theirs / mine);
          mate.setLink(-1, false, apart / theirs, mine / theirs);
          for (const actor of [lead, mate]) {
            actor.steer(frame < 60 ? 0 : 1, 0, 150);
            actor.update(1 / 60, world);
            expect(Math.max(actor.pose.reachL, actor.pose.reachR), heights.join(" ")).toBeLessThan(1.13);
          }
          if (frame < 45) continue;
          const [a, b] = [fistOf(lead, 1), fistOf(mate, -1)];
          expect(Math.abs(a.x - b.x), `${heights.join(" ")} ${frame}번째 프레임`).toBeLessThan(12 * SCALE);
          expect(Math.abs(a.y - b.y), `${heights.join(" ")} ${frame}번째 프레임`).toBeLessThan(14 * SCALE);
        }
      }
    });
  });

  it("같이 뛰어올라 치는 하이파이브는 몸을 0.88배 아래로 누르지 않는다", () => {
    const { lead, mate, step } = pair("five", "five", 1);
    let low = 1;
    step(3, () => (low = Math.min(low, lead.place.stretchY, mate.place.stretchY)));
    expect(low).toBeGreaterThan(0.88);
  });

  it("안으면 서로 다가섰다가 제자리로 돌아오고, 선 자리는 바뀌지 않는다", () => {
    for (let variant = 0; variant < DUET_VARIANTS.embrace; variant += 1) {
      const { lead, mate, step } = pair("embrace", "embrace", variant);
      step(1);
      expect(mate.place.x - lead.place.x, `변주 ${variant}`).toBeLessThan(2 * M.sw * SCALE);
      expect(lead.x).toBe(START.x);
      expect(lead.front).toBeGreaterThan(mate.front);
      step(2.8);
      expect(mate.place.x - lead.place.x, `변주 ${variant}`).toBeCloseTo(DUO_GAP.embrace * SCALE, 0);
    }
  });

  it("안는 동안 팔을 길게 늘이지 않고 몸도 크게 늘이거나 누르지 않는다", () => {
    for (let variant = 0; variant < DUET_VARIANTS.embrace; variant += 1) {
      const { lead, mate, step } = pair("embrace", "embrace", variant);
      const seen = { reach: 1, low: 1, high: 1 };
      step(3.2, () => {
        for (const actor of [lead, mate]) {
          seen.reach = Math.max(seen.reach, actor.pose.reachL, actor.pose.reachR);
          seen.low = Math.min(seen.low, actor.place.stretchY);
          seen.high = Math.max(seen.high, actor.place.stretchY);
        }
      });
      expect(seen.reach, `변주 ${variant}`).toBeLessThanOrEqual(1.12);
      expect(seen.low, `변주 ${variant}`).toBeGreaterThan(0.9);
      expect(seen.high, `변주 ${variant}`).toBeLessThan(1.1);
    }
  });

  it("안으면 청한 쪽의 손이 상대의 허리께에 놓이고, 상대 쪽 뒷머리를 머리 뒤로 숨긴다", () => {
    for (let variant = 0; variant < DUET_VARIANTS.embrace; variant += 1) {
      const { lead, mate, step } = pair("embrace", "embrace", variant);
      step(0.9);
      const fist = fistOf(lead, 1);
      const waist = toStage(mate.place, 100, M.yw);
      expect(Math.abs(fist.x - waist.x), `변주 ${variant}`).toBeLessThan(22 * SCALE);
      expect(Math.abs(fist.y - waist.y), `변주 ${variant}`).toBeLessThan(16 * SCALE);
      expect(lead.pose.tuck).toBeGreaterThan(0.9);
      expect(mate.pose.tuck).toBeLessThan(-0.9);
      step(2.4);
      expect(lead.pose.tuck).toBe(0);
    }
  });

  it("안아 올리면 받는 쪽만 발이 떴다가 내려온다", () => {
    const { lead, mate, step } = pair("embrace", "embrace", 1);
    step(1.5);
    expect(mate.lift).toBeGreaterThan(8);
    expect(lead.lift).toBe(0);
    step(1.6);
    expect(mate.lift).toBeCloseTo(0, 0);
  });

  it("볼에 뽀뽀를 받으면 볼을 내준 채 놀랐다가 웃고, 뽀뽀하는 얼굴이 다 보이게 청한 쪽을 앞에 그린다", () => {
    const { lead, mate, step } = pair("kiss", "blush", 0);
    step(0.6);
    expect(mate.face).toBe("surprised");
    expect(lead.front).toBeGreaterThan(mate.front);
    // 상대 쪽 뒷머리가 두 얼굴 사이를 막지 않는다.
    expect(mate.pose.tuck).toBeLessThan(-0.9);
    expect(lead.pose.tuck).toBeGreaterThan(0.9);
    // 청한 쪽은 옆모습에 가깝고 받는 쪽은 거의 앞을 본다.
    expect(lead.pose.turn).toBeGreaterThan(0.8);
    expect(Math.abs(mate.pose.turn + mate.pose.headTurn)).toBeLessThan(0.3);
    step(1.3);
    expect(mate.face).toBe("happy");
    // 두 손으로 볼을 받친다.
    for (const side of [-1, 1] as const) {
      const [fist, cheek] = [fistOf(mate, side), partAt(mate, "head", 100 + side * M.a * 0.6, M.chin)];
      expect(Math.hypot(fist.x - cheek.x, fist.y - cheek.y)).toBeLessThan(8 * SCALE);
    }
  });

  it("안거나 뽀뽀하는 얼굴은 서로 닿되 반 넘게 겹치지 않는다", () => {
    for (const [mine, theirs] of [
      ["embrace", "embrace"],
      ["kiss", "blush"],
    ] as const) {
      for (let variant = 0; variant < 3; variant += 1) {
        const { lead, mate, step } = pair(mine, theirs, variant);
        let nearest = Infinity;
        step(1, () => {
          const [left, right] = [lead, mate].map(actor => partAt(actor, "head", HEAD_CENTER[0], HEAD_CENTER[1]));
          nearest = Math.min(nearest, Math.hypot(right!.x - left!.x, right!.y - left!.y));
        });
        expect(nearest, `${mine} ${variant}`).toBeLessThan(2.15 * M.a * SCALE);
        expect(nearest, `${mine} ${variant}`).toBeGreaterThan(1.05 * M.a * SCALE);
      }
    }
  });

  it("쓰다듬는 손은 무릎을 굽혀 기대 온 상대의 머리 위쪽에 얹히고, 내 머리에 가리지 않는다", () => {
    for (const variant of [0, 1]) {
      const { lead, mate, step } = pair("caress", "petted", variant);
      step(0.8);
      step(1.2, () => {
        const fist = fistOf(lead, 1);
        const head = partAt(mate, "head", HEAD_CENTER[0], HEAD_CENTER[1]);
        expect(mate.pose.sit, `변주 ${variant}`).toBe(0);
        expect(fist.y, `변주 ${variant}`).toBeLessThan(head.y - 12 * SCALE);
        expect(Math.abs(fist.x - head.x), `변주 ${variant}`).toBeLessThan(16 * SCALE);
        expect(fist.x, `변주 ${variant}`).toBeGreaterThan(headEdgeAt(lead, fist.y) + 4 * SCALE);
      });
      expect(lead.pose.tuck).toBeGreaterThan(0.9);
      expect(mate.pose.tuck).toBeLessThan(-0.9);
    }
  });

  it("쓰다듬기와 하이파이브와 뽀뽀는 팔을 늘이지 않고 팔꿈치만 굽혀서 닿는다", () => {
    for (const [mine, theirs] of [
      ["caress", "petted"],
      ["five", "five"],
      ["kiss", "blush"],
    ] as const) {
      for (let variant = 0; variant < 3; variant += 1) {
        const { lead, mate, step } = pair(mine, theirs, variant);
        let reach = 1;
        step(3.4, () => (reach = Math.max(reach, lead.pose.reachL, lead.pose.reachR, mate.pose.reachL, mate.pose.reachR)));
        expect(reach, `${mine} ${variant}`).toBeLessThanOrEqual(1.12);
      }
    }
  });

  it("쓰다듬기와 뽀뽀를 받는 쪽은 몸을 0.95배 아래로 누르지 않고, 뛰지 않으면 1.05배 넘게 늘이지 않는다", () => {
    for (const [mine, theirs] of [
      ["caress", "petted"],
      ["kiss", "blush"],
    ] as const) {
      for (let variant = 0; variant < 3; variant += 1) {
        const { mate, step } = pair(mine, theirs, variant);
        const seen = { low: 1, high: 1 };
        step(3.4, () => {
          seen.low = Math.min(seen.low, mate.place.stretchY);
          seen.high = Math.max(seen.high, mate.place.stretchY);
        });
        expect(seen.low, `${theirs} ${variant}`).toBeGreaterThan(0.95);
        // 마주 보고 뽀뽀한 뒤에는 둘이 폴짝 뛴다.
        if (theirs === "petted" || variant < 2) expect(seen.high, `${theirs} ${variant}`).toBeLessThan(1.05);
      }
    }
  });

  it("볼을 잡은 손은 내 머리 밖으로 나와서, 늘어나는 볼의 끝을 따라간다", () => {
    const { lead, mate, step } = pair("caress", "petted", 2);
    step(0.7);
    step(1.3, () => {
      const fist = fistOf(lead, 1);
      const cheek = partAt(mate, "head", 100 - M.a * 0.9, CHEEK[1]);
      expect(Math.hypot(fist.x - cheek.x, fist.y - cheek.y)).toBeLessThan(6 * SCALE);
      expect(fist.x).toBeGreaterThan(headEdgeAt(lead, fist.y) + 6 * SCALE);
    });
  });

  it("볼을 잡아 늘이면 받는 쪽의 볼이 청한 쪽으로 당겨진다", () => {
    const { mate, step } = pair("caress", "petted", 2);
    let most = 0;
    step(1.6, () => (most = Math.min(most, mate.pose.pulls[0]?.dx ?? 0)));
    expect(most).toBeLessThan(-4);
    expect(mate.face).toBe("pinched");
  });

  it("쓰다듬기를 받는 쪽은 청한 쪽이 많이 작을 때만 무릎을 꿇는다", () => {
    for (const [heights, isKneeling] of [
      [[161, 173], false],
      [[173, 161], false],
      [[HEIGHT_RANGE.min, HEIGHT_RANGE.max], true],
    ] as const) {
      const { mate, step } = pair("caress", "petted", 0, heights);
      step(1.2);
      expect(mate.pose.kneel > 0.9, heights.join(" ")).toBe(isKneeling);
    }
  });

  it("안은 네 손은 머무는 동안 상대의 등에서 미끄러지지 않는다", () => {
    for (const heights of [[BASE_HEIGHT, BASE_HEIGHT], [161, 173], [185, 150]] as const)
      for (let variant = 0; variant < DUET_VARIANTS.embrace; variant += 1) {
        const { lead, mate, step } = pair("embrace", "embrace", variant, heights);
        step(0.85);
        const hands = [
          { of: lead, side: 1, on: mate },
          { of: lead, side: -1, on: mate },
          { of: mate, side: 1, on: lead },
          { of: mate, side: -1, on: lead },
        ] as const;
        const seen = hands.map(() => ({ left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }));
        step(1.6, () => {
          for (const [i, { of, side, on }] of hands.entries()) {
            const [fist, back] = [fistOf(of, side), partAt(on, "torso", 100, M.ys + 20)];
            const box = seen[i]!;
            box.left = Math.min(box.left, fist.x - back.x);
            box.right = Math.max(box.right, fist.x - back.x);
            box.top = Math.min(box.top, fist.y - back.y);
            box.bottom = Math.max(box.bottom, fist.y - back.y);
          }
        });
        for (const [i, box] of seen.entries()) {
          const label = `${heights.join(" ")} 변주 ${variant} 손 ${i}`;
          // 토닥이고 쓰는 폭만큼만 움직이고, 손이 몸 너머 허공에 뜨지 않는다.
          expect(Math.max(box.right - box.left, box.bottom - box.top), label).toBeLessThan(16 * SCALE);
          expect(Math.max(Math.abs(box.left), Math.abs(box.right)), label).toBeLessThan((M.sw + 8) * SCALE);
        }
      }
  });

  it("안고 있거나 손을 잡은 동안 말해도 손이 상대에게서 떨어지지 않는다", () => {
    const [quiet, spoken] = [false, true].map(isTalking => {
      const { lead, step } = pair("embrace", "embrace", 0);
      step(1);
      if (isTalking) lead.talk(1);
      step(0.7);
      return [fistOf(lead, 1), fistOf(lead, -1)];
    });
    for (const i of [0, 1]) expect(Math.hypot(quiet![i]!.x - spoken![i]!.x, quiet![i]!.y - spoken![i]!.y)).toBeLessThan(SCALE);

    const { world } = createWorld({ left: -2000, right: 2000 });
    const lead = createActor(START);
    const mate = createActor({ x: START.x + LINK_GAP * SCALE, ground: START.ground });
    for (const actor of [lead, mate]) actor.setDriven(true);
    lead.setLink(1);
    mate.setLink(-1);
    for (let frame = 0; frame < 150; frame += 1) {
      if (frame === 50) lead.talk(1);
      for (const actor of [lead, mate]) actor.update(1 / 60, world);
      if (frame < 45) continue;
      const [mine, theirs] = [fistOf(lead, 1), fistOf(mate, -1)];
      expect(Math.abs(mine.x - theirs.x), `${frame}번째 프레임`).toBeLessThan(2 * SCALE);
      expect(Math.abs(mine.y - theirs.y), `${frame}번째 프레임`).toBeLessThan(2 * SCALE);
    }
  });

  it("디딘 발은 안고 있는 동안 바닥에서 미끄러지지 않는다", () => {
    const { lead, mate, step } = pair("embrace", "embrace", 0);
    step(0.8);
    const feetOf = (actor: TActor) => [partAt(actor, "leg-l", 92, GROUND - 2), partAt(actor, "leg-r", 108, GROUND - 2)];
    const from = [lead, mate].flatMap(feetOf);
    step(1.5, () => {
      for (const [i, foot] of [lead, mate].flatMap(feetOf).entries()) expect(Math.abs(foot.x - from[i]!.x), `발 ${i}`).toBeLessThan(5 * SCALE);
    });
  });

  it("상대가 가 버리면 뻗은 팔을 곧 거둔다", () => {
    const { lead, mate, step } = pair("caress", "petted", 0);
    step(0.6);
    mate.walkTo({ x: mate.x + 400, ground: mate.ground }, undefined, true, 300);
    step(1);
    expect(mate.place.x - lead.place.x).toBeGreaterThan(200);
    expect(lead.act).toBeUndefined();
  });
});
