import { describe, expect, it, vi } from "vitest";
import { createActor, type IErrand, type IMindset, type IWorld, type TMark } from "@/features/pet/actor";
import { DEFAULT_HOME, FURNITURE_LABELS } from "@/features/pet/home";
import { palmOf, toStage } from "@/features/pet/rig";
import { HOME_ROOM, homeItemsFrom } from "@/features/pet/room/homePlan";
import { createRoomPainter } from "@/features/pet/room/roomPainter";
import { frameOf } from "@/features/pet/room/roomPlan";
import { statureOf } from "@/features/pet/stature";
import { USES } from "./furniture";
import { createHomeLife } from "./homeLife";

const DT = 1 / 30;
/** 손이 앞뒤 프레임보다 혼자 더 가도 되는 거리. 팔꿈치가 다 접혀 지나가는 프레임은 이만큼까지 벌어진다 */
const HAND_POP = 8;
const NAMES = Object.keys(FURNITURE_LABELS);
const START = { x: 180, ground: 296 };

const MIND: IMindset = { fullness: 80, energy: 80, happiness: 80, staysPut: false, isDown: false };

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const live = (furniture: string[], { hour = 14, weather = "clear", mind = {}, height = 173, seed = 7, dt = DT }: { hour?: number; weather?: string; mind?: Partial<IMindset>; height?: number; seed?: number; dt?: number } = {}) => {
  const painter = createRoomPainter(HOME_ROOM);
  const home = { ...DEFAULT_HOME, furniture };
  const place = (names: string[]) => painter.set({ look: home, items: homeItemsFrom({ ...home, furniture: names }, null) }, { kind: weather as "clear", night: hour > 18 || hour < 6, golden: false }, false);
  place(furniture);
  const life = createHomeLife(painter, { ...HOME_ROOM, weather: () => weather, now: () => new Date(2027, 0, 2, hour) });
  const marks: TMark[] = [];
  const sent: string[] = [];
  const world: IWorld = { left: -10, right: 370, back: 264, front: 318, top: 0, scaleAt: ground => 0.83 * (0.9 + (0.1 * (ground - 264)) / 48), emit: mark => marks.push(mark), say: line => sent.push(line), haptic: kind => sent.push(kind), life, hasMusic: false, random: seeded(seed) };
  const actor = createActor(START);
  actor.setStature(statureOf(height));
  actor.setMind({ ...MIND, ...mind });
  const run = (seconds: number, each: (t: number) => unknown = () => {}) => {
    for (let t = 0; t < seconds; t += dt) {
      world.hasMusic = painter.hasMusic;
      actor.update(dt, world);
      painter.update(dt, world);
      if (each(t) === "stop") return;
    }
  };
  /** 지금 고를 수 있는 일 */
  const options = () => life.optionsOf({ x: actor.x, ground: actor.ground, stature: actor.stature, mind: { ...MIND, ...mind } }, world);
  return { painter, place, life, options, world, actor, marks, sent, run };
};

/** 고른 일 하나만 시키고 끝날 때까지 본다 */
const perform = (cast: ReturnType<typeof live>, errand: IErrand, each: (t: number) => void = () => {}) => {
  let isGiven = false;
  cast.world.life = { next: () => (isGiven ? { side: 1, rest: 99 } : ((isGiven = true), errand)) };
  let isOver = false;
  let isBegun = false;
  cast.run(60, t => {
    const { act, isWalking } = cast.actor;
    isBegun ||= isGiven && !!act;
    isOver = isBegun && !act && !isWalking;
    each(t);
    return isOver ? "stop" : undefined;
  });
  return { isOver };
};

const SEATS = ["beanbag", "armchair", "sofa"];
const ROOM = ["sofa", "turntable", "shelf", "plant", "lamp", "rug", "clock", "frame", "garland", "tulips"];

describe("homeLife", () => {
  it("놓을 수 있는 가구마다 할 일이 있다", () => {
    const idle = NAMES.filter(name => !USES[name] && !SEATS.includes(name) && !live([name]).options().some(({ item }) => item?.name === name));
    expect(idle).toEqual([]);
  });

  it.each([140, 200])("키 %dcm로 가구를 쓸 때 방 안에 서고, 만지는 것에는 손이 닿는다", height => {
    const far: string[] = [];
    for (const name of Object.keys(USES)) {
      const count = live([name], { height }).options().filter(({ item }) => item?.name === name).length;
      for (let i = 0; i < count; i++) {
        const cast = live([name], { height });
        const option = cast.options().filter(({ item }) => item?.name === name)[i]!;
        const { isAfar, grab: [inset, down] } = USES[name]!.find(({ kind }) => kind === option.kind) ?? { isAfar: true, grab: [0.5, 0.5] };
        const errand = option.errand();
        const box = frameOf(option.item!);
        const at = { x: errand.side! > 0 ? box.left + (box.right - box.left) * inset! : box.right - (box.right - box.left) * inset!, y: box.top + (box.bottom - box.top) * down! };
        let near = Infinity;
        const { isOver } = perform(cast, errand, () => {
          const { actor } = cast;
          expect(actor.x).toBeGreaterThan(-12);
          expect(actor.x).toBeLessThan(372);
          if (!actor.act) return;
          for (const isRight of [false, true]) {
            const palm = palmOf(actor.pose, isRight);
            const spot = toStage(actor.place, palm.x, palm.y);
            near = Math.min(near, Math.hypot(spot.x - at.x, spot.y - at.y));
          }
        });
        if (!isOver) far.push(`${option.key} 끝나지 않음`);
        if (!isAfar && !(near < 26)) far.push(`${option.key} ${near.toFixed(0)}`);
      }
    }
    expect(far).toEqual([]);
  }, 30_000);

  it("가구를 쓰는 동안 손이 한 프레임만 혼자 튀지 않는다", () => {
    const popped: string[] = [];
    for (const name of Object.keys(USES)) {
      const count = live([name]).options().filter(({ item }) => item?.name === name).length;
      for (let i = 0; i < count; i++) {
        const cast = live([name], { dt: 1 / 60 });
        const option = cast.options().filter(({ item }) => item?.name === name)[i]!;
        const was = [false, true].map(() => ({ x: 0, y: 0, moves: [] as number[] }));
        perform(cast, option.errand(), t => {
          const { act, pose, place } = cast.actor;
          for (const [hand, own] of was.entries()) {
            const palm = palmOf(pose, hand === 1);
            const spot = toStage(place, palm.x, palm.y);
            own.moves = act ? [...own.moves.slice(-2), Math.hypot(spot.x - own.x, spot.y - own.y)] : [];
            Object.assign(own, spot);
            const [before, moved, after] = own.moves;
            if (after !== undefined && moved! - Math.max(before!, after) > HAND_POP) popped.push(`${option.key} ${hand ? "오른손" : "왼손"} ${t.toFixed(2)}초 ${(moved! - Math.max(before!, after)).toFixed(1)}`);
          }
        });
      }
    }
    expect(popped).toEqual([]);
  }, 30_000);

  it("5분 동안 같은 일을 잇달아 하지 않고, 쉬는 때가 더 길고, 소리와 진동을 내지 않는다", () => {
    const cast = live(ROOM);
    let [quiet, frames] = [0, 0];
    const kinds: string[] = [];
    let last = cast.life.past[0];
    cast.run(300, () => {
      const { act, isWalking, isCalm } = cast.actor;
      frames++;
      if ((!act && !isWalking) || isCalm) quiet++;
      if (cast.life.past[0] === last) return;
      last = cast.life.past[0];
      kinds.push(last!.kind);
    });
    expect(kinds.filter((kind, i) => kind === kinds[i - 1])).toEqual([]);
    expect(new Set(kinds).size).toBeGreaterThan(9);
    expect(quiet / frames).toBeGreaterThan(0.45);
    expect(quiet / frames).toBeLessThan(0.8);
    expect(cast.sent).toEqual([]);
  }, 20_000);

  it("불을 켰다 끄고, 사용자가 만진 불은 건드리지 않는다", () => {
    const cast = live(["lamp"], { hour: 20 });
    const lamp = cast.painter.placed.find(({ name }) => name === "lamp")!;
    const before = cast.painter.lightOf(lamp.id)!.isLit;
    const lights = () => cast.options().filter(({ kind }) => kind === "light");
    let changed = 0;
    perform(cast, lights()[0]!.errand(), () => void (cast.painter.lightOf(lamp.id)!.isLit !== before && changed++));
    expect(changed).toBeGreaterThan(0);
    cast.painter.poke(lamp.id, cast.world);
    expect(lights()).toEqual([]);
  });

  it("음악을 틀러 가는 사이에 사용자가 틀어 둔 음악은 끄지 않는다", () => {
    const cast = live(["musicbox"]);
    const tune = cast.options().find(({ kind }) => kind === "music")!;
    let isPlayed = false;
    perform(cast, tune.errand(), () => {
      if (!cast.actor.isWalking || isPlayed) return;
      isPlayed = true;
      cast.painter.poke(tune.item!.id, cast.world);
    });
    expect(isPlayed).toBe(true);
    expect(cast.painter.hasMusic).toBe(true);
  });

  it("안고 있던 인형은 도중에 그만둬도 제자리로 돌아온다", () => {
    const cast = live(["teddy"]);
    const teddy = cast.options().find(({ kind }) => kind === "cuddle")!;
    const take = vi.spyOn(cast.painter, "take");
    perform(cast, teddy.errand(), () => void (take.mock.calls.length === 1 && cast.actor.quitErrand()));
    expect(take).toHaveBeenCalledTimes(1);
    expect(cast.painter.placedOnGpu().filter(({ key }) => key.startsWith(teddy.item!.id))).toHaveLength(1);
  });

  it("걸어가던 도중에 그만두면 그 자리에 서서 하려던 일을 하지 않는다", () => {
    const cast = live(["plant"]);
    const water = cast.options().find(({ kind }) => kind === "water")!;
    let isGiven = false;
    cast.world.life = { next: () => (isGiven ? { side: 1, rest: 99 } : ((isGiven = true), water.errand())) };
    cast.run(20, () => (cast.actor.isWalking ? "stop" : undefined));
    cast.actor.quitErrand();
    cast.run(6, () => expect(cast.actor.act).toBeUndefined());
    expect(cast.actor.isWalking).toBe(false);
  });

  it("쓰던 가구를 치우면 그만두고 두리번거리지만, 다른 가구를 치운 것에는 그대로 있다", () => {
    const cast = live(["plant", "lamp"]);
    const me = { x: 180, ground: 296, stature: 1, mind: MIND };
    while (cast.life.past[0]?.key.split(" ")[1] !== cast.painter.placed.find(({ name }) => name === "plant")!.id) cast.life.next(me, cast.world);
    cast.place(["plant"]);
    expect(cast.life.checkLost()).toBe(false);
    cast.place([]);
    expect(cast.life.checkLost()).toBe(true);
    expect(cast.life.next(me, cast.world).act).toBe("look");
  });
});
