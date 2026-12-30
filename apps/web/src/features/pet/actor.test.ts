import { describe, expect, it } from "vitest";
import { createActor, type IWorld, type TAct, type THolding, type TMark } from "./actor";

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
    spots: [],
    hasMusic: false,
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    },
    ...overrides,
  };
  return { world, marks };
};

const START = { x: 180, ground: 296 };
const FACE = { x: 180, y: 190 };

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
    expect(actor.pose.pulls[0]!.dx).toBeGreaterThan(20);
    expect(actor.release(now, world)).toBe("snapped");
    run(actor, world, 3);
    expect(actor.pose.pulls).toEqual([]);
    expect(actor.mode).toBe("free");
  });

  it("위로 끌면 들리고, 가만히 놓으면 떨어져서 다시 선다", () => {
    const { world, marks } = createWorld();
    const actor = createActor(START);
    dragFace(actor, world, { x: 180, y: 90 });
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
    actor.begin("show");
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

  it("걸을 때 한 발씩 들고 두 신발이 겹치지 않는다", () => {
    const { world } = createWorld({ left: -2000, right: 2000 });
    for (const [x, isHurry] of [
      [900, false],
      [-900, true],
    ] as const) {
      const actor = createActor(START);
      actor.walkTo({ x, ground: 296 }, undefined, isHurry);
      const lifted = { left: false, right: false };
      run(actor, world, 4, () => {
        const { legL, legR } = actor.pose;
        // 그림판에서 두 신발은 28만큼 떨어져 있다.
        expect(28 + legR.x - legL.x).toBeGreaterThan(17);
        expect(Math.max(legL.y, legR.y)).toBeGreaterThan(-3.5);
        lifted.left ||= legL.y < -6;
        lifted.right ||= legR.y < -6;
      });
      expect(lifted).toEqual({ left: true, right: true });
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
        high.left = Math.max(high.left, actor.pose.armL);
        high.right = Math.max(high.right, actor.pose.armR);
      });
      return high;
    };
    expect(highest("none", "wave").right).toBeGreaterThan(1.3);
    expect(highest("right", "wave").left).toBeGreaterThan(1.3);
    for (const name of ["wave", "cheer", "yawn", "dance"] as const) expect(highest("right", name).right, name).toBeLessThan(0.75);
  });

  it("하품하면 입이 천천히 벌어졌다 닫힌다", () => {
    const { world } = createWorld();
    const actor = createActor(START);
    actor.begin("yawn");
    const mouths: number[] = [];
    run(actor, world, 2.1, () => mouths.push(actor.pose.mouthOpen));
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
    expect(blinks.at(-1)).toBe(1);
  });

  it("혼자 두면 바닥 안에서만 돌아다니고, 앉을 가구에 앉는다", () => {
    const { world } = createWorld({ spots: [{ x: 274, ground: 303, seat: 9, faces: -1, act: "sit" }] });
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
