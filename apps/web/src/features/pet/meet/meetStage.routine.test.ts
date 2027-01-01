import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TActor } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { JOINED, type IRoutine } from "@/features/pet/routine";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage, type IMeetHud, type TMeetEvent } from "./meetStage";
import { ROUTINES, routineOf } from "./routines";
import { stubCanvas, stubPage } from "./stubCanvas";
import { OUTDOORS } from "./venuePlans";
import { scaleAt, type ISpotAt, type TOutdoorId } from "./venues";
import type { IScene } from "./venueScene";

const actors: TActor[] = [];
vi.mock("@/features/pet/actor", async original => {
  const real = await original<typeof import("@/features/pet/actor")>();
  return {
    ...real,
    createActor: (...args: Parameters<typeof real.createActor>) => {
      const actor = real.createActor(...args);
      actors.push(actor);
      return actor;
    },
  };
});

const scenes: IScene[] = [];
vi.mock("./venueScene", async original => {
  const real = await original<typeof import("./venueScene")>();
  return {
    ...real,
    createScene: (...args: Parameters<typeof real.createScene>) => {
      const scene = real.createScene(...args);
      scenes.push(scene);
      return scene;
    },
  };
});

/** 놀 것의 효과가 날 때 나는 소리. 상대 것은 by가 mate다 */
const sounds: { id: string; by: string }[] = [];
vi.mock("./meetSound", async original => ({
  ...(await original<typeof import("./meetSound")>()),
  playMeetSound() {},
  playRoutineSound() {},
  playToySound: ({ id }: { id: string }, _: boolean, by = "me") => void sounds.push({ id, by }),
}));

const LOOK = sanitizeCharacter(undefined);
const POND = routineOf("park", "pond")!;
const EGG = routineOf("spa", "egg")!;
const FISH = routineOf("lake", "fish")!;
/** 연못가. 왼쪽 물가다 */
const SHORE = { x: 1195, ground: 716 };

let frames: ((now: number) => void)[] = [];
let now = 0;
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

const WEATHER = { kind: "clear", night: false } as const;
const SETTING = { me: LOOK, mate: LOOK, names: { me: "나", mate: "상대" }, givesWay: false, homes: { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM }, weather: { mine: WEATHER, partner: WEATHER }, isLoaded: true };

const open = (venue: TOutdoorId, at: ISpotAt, { isStill = false, look = LOOK } = {}) => {
  const from = actors.length;
  const sent: TMeetEvent[] = [];
  const onUse = vi.fn();
  const screen = { hud: undefined as IMeetHud | undefined, sent, onUse };
  const { spawn } = OUTDOORS[venue];
  OUTDOORS[venue].spawn = at;
  const stage = createMeetStage(stubCanvas(), { onHud: hud => (screen.hud = hud), onSend: event => sent.push(event), onFlush() {}, onCare() {}, onHaptic() {}, onUse, onMateFind() {}, onWrite() {} }, venue, isStill, false);
  stage.set({ ...SETTING, me: look } as never);
  OUTDOORS[venue].spawn = spawn;
  const [me, mate] = actors.slice(from) as [TActor, TActor];
  // 그리지 않는 시험에서는 동그란 화면이 열릴 때까지 오래 걸린다.
  run(14);
  return Object.assign(screen, { stage, me, mate, toys: () => sent.filter(event => event.k === "toy") });
};

/** 안무를 시작할 때까지 돌린다. 설 자리가 있으면 걸어간다 */
const startUse = (screen: ReturnType<typeof open>, id = "pond") => {
  screen.stage.goTo(id);
  for (let i = 0; i < 300 && !screen.me.show; i += 1) run(1 / 60);
  expect(screen.me.act).toBe("perform");
};

beforeEach(() => {
  frames = [];
  now = 0;
  sounds.length = 0;
  stubPage();
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("내가 놀 것을 쓸 때", () => {
  it("시작할 때 상대에게 알리고, 손을 떠날 때 한 일로 세고, 물에 떨어질 때 효과를 낸다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    expect(screen.toys()).toHaveLength(1);
    run(POND.hit - 0.1);
    expect(screen.onUse).not.toHaveBeenCalled();
    run(0.2);
    expect(screen.onUse).toHaveBeenCalledTimes(1);
    expect(sounds).toEqual([]);
    run(1);
    expect(sounds).toEqual([{ id: "pond", by: "me" }]);
    run(2);
    expect(screen.me.act).toBeUndefined();
    expect(screen.onUse).toHaveBeenCalledTimes(1);
    expect(sounds).toHaveLength(1);
  });

  it("가운데에서 한 칸 옆으로 던져도 같이 하는 것으로 보지 않고 센다", () => {
    for (const [venue, id] of [["park", "pond"], ["village", "fountain"]] as const) {
      const toy = OUTDOORS[venue].toys.find(each => each.id === id)!;
      let next = 0.5;
      const random = vi.spyOn(Math, "random").mockImplementation(() => next);
      const screen = open(venue, { x: toy.x - 230, ground: toy.ground + 18 });
      const { x, ground } = screen.me;
      const rollOf = (random: number) => (id === "pond" ? POND.roll!({ x, ground, scale: 1 }, toy, () => random) : Math.round((random - 0.5) * 80));
      next = Array.from({ length: 4000 }, (_, i) => i / 4000).find(each => rollOf(each) === JOINED)!;
      startUse(screen, id);
      run(4);
      random.mockRestore();
      expect(screen.toys()).toEqual([{ k: "toy", id, v: 0 }]);
      expect(screen.onUse).toHaveBeenCalledTimes(1);
      expect(sounds.at(-1)).toEqual({ id, by: "me" });
    }
  });

  it("낚싯대를 내려놓기 전에는 다시 눌러도 처음부터 하지 않고, 상대가 낚는 동안에는 건너편 낚싯대로 낚는다", () => {
    const fish = OUTDOORS.lake.toys.find(({ id }) => id === "fish")!;
    const screen = open("lake", { x: fish.x + 140, ground: fish.ground + 40 });
    startUse(screen, "fish");
    run(FISH.hit + 1);
    screen.stage.goTo("fish");
    run(1);
    expect(screen.toys()).toHaveLength(1);
    run(FISH.seconds);
    expect(screen.me.act).toBeUndefined();
    expect(screen.onUse).toHaveBeenCalledTimes(1);

    const mates = screen.me.x;
    screen.stage.remote({ v: "lake", x: screen.me.x, g: screen.me.ground }, [{ k: "toy", id: "fish", v: 1 }]);
    run(2);
    screen.stage.goTo("fish");
    run(3);
    expect(screen.toys()).toHaveLength(2);
    expect(screen.me.act).toBe("perform");
    expect(screen.mate.act).toBe("perform");
    expect(Math.abs(screen.me.x - fish.x - (fish.x - mates))).toBeLessThan(4);
  });

  it("설 쪽이 하나뿐인 놀 것을 상대가 쓰고 있으면 그 뒤로 비켜 선다", () => {
    const { x, ground } = OUTDOORS.lake.toys.find(({ id }) => id === "skip")!;
    const screen = open("lake", { x: x + 200, ground: ground + 60 });
    startUse(screen, "skip");
    const spot = { x: screen.me.x, g: screen.me.ground };
    run(8);
    screen.stage.steer(1, 0);
    run(0.6);
    screen.stage.steer(0, 0);

    screen.stage.remote({ v: "lake", ...spot }, [{ k: "toy", id: "skip", v: 3 }]);
    run(0.5);
    screen.stage.goTo("skip");
    run(2);
    expect(screen.mate.act).toBe("perform");
    expect(screen.me.act).toBe("perform");
    expect(screen.me.ground).toBeGreaterThan(spot.g + 8);
    expect(screen.me.x).toBeGreaterThan(spot.x + 25);
  });

  it("내가 서 있는 자리로 상대가 놀 것을 쓰러 오면, 비키기로 한 쪽이 아니어도 내가 비킨다", () => {
    const { x, ground } = OUTDOORS.lake.toys.find(({ id }) => id === "skip")!;
    const screen = open("lake", { x: x + 200, ground: ground + 60 });
    startUse(screen, "skip");
    const spot = { x: screen.me.x, g: screen.me.ground };
    run(8);
    screen.stage.remote({ v: "lake", ...spot }, [{ k: "toy", id: "skip", v: 3 }]);
    run(2.5);
    expect(screen.mate.act).toBe("perform");
    expect(Math.hypot(screen.me.x - spot.x, screen.me.ground - spot.g)).toBeGreaterThan(30);
  });

  it("모래성은 쓸 때마다 다음 단계의 안무를 하고 한 단계씩만 오른다", () => {
    const castle = OUTDOORS.beach.toys.find(({ id }) => id === "castle")!;
    const screen = open("beach", { x: castle.x - 60, ground: castle.ground + 30 });
    for (const value of [1, 2, 3, 0]) {
      startUse(screen, "castle");
      expect(screen.toys().at(-1)).toMatchObject({ id: "castle", v: value });
      run(6);
      expect(screen.me.act).toBeUndefined();
    }
    expect(screen.onUse).toHaveBeenCalledTimes(4);
  });

  it("공은 뒤로 다가가서 차고, 발이 닿을 때 한 번만 상대에게 알린다", () => {
    const ball = OUTDOORS.park.toys.find(({ id }) => id === "ball")!;
    const screen = open("park", { x: ball.x - 120, ground: ball.ground });
    startUse(screen, "ball");
    const kicks = () => screen.sent.filter(event => event.k === "ball");
    expect(kicks()).toHaveLength(0);
    run(0.6);
    expect(kicks()).toHaveLength(1);
    expect(kicks()[0]).toMatchObject({ vg: expect.closeTo(0, -2) });
    expect((kicks()[0] as { vx: number }).vx).toBeGreaterThan(100);
    run(2);
    expect(screen.me.act).toBeUndefined();
    expect(screen.onUse).not.toHaveBeenCalled();
  });

  it("공 앞에 선 상대가 찬 공은 상대의 발이 닿는 때에 굴러간다", () => {
    const ball = OUTDOORS.park.toys.find(({ id }) => id === "ball")!;
    const screen = open("park", { x: ball.x + 400, ground: ball.ground });
    screen.stage.remote({ v: "park", x: ball.x - 30, g: ball.ground });
    run(1);
    screen.stage.remote({ v: "park", x: ball.x - 30, g: ball.ground }, [{ k: "ball", x: ball.x, g: ball.ground, vx: 400, vg: 0, vz: 200 }]);
    run(0.1);
    expect(screen.mate.act).toBe("perform");
    run(1.5);
    expect(screen.mate.act).toBeUndefined();
  });

  it("상대의 발이 닿기를 기다리는 사이에 또 차인 공은 옛 자리로 되돌아가지 않는다", () => {
    const { x, ground } = OUTDOORS.park.toys.find(({ id }) => id === "ball")!;
    const state = { v: "park", x: x - 30, g: ground } as const;
    const kicked = (from: number): TMeetEvent => ({ k: "ball", x: from, g: ground, vx: 300, vg: 0, vz: 0 });
    for (const isMine of [true, false]) {
      const screen = open("park", { x: x + 40, ground });
      const ball = scenes.at(-1)!.ball!;
      screen.stage.remote(state);
      run(1);
      if (isMine) screen.stage.steer(-1, 0);
      screen.stage.remote(state, [kicked(x)]);
      run(0.1);
      if (!isMine) screen.stage.remote(state, [kicked(x + 200)]);
      let farthest = 0;
      for (let i = 0; i < 40; i += 1) {
        const was = ball.x;
        run(1 / 60);
        farthest = Math.max(farthest, Math.abs(ball.x - was));
      }
      expect(Math.abs(ball.x - x)).toBeGreaterThan(60);
      expect(farthest).toBeLessThan(15);
    }
  });

  it("손을 떠나기 전에 걸어가면 아무 일도 없던 것이 된다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    run(POND.hit - 0.2);
    screen.stage.steer(-1, 0);
    run(0.3);
    screen.stage.steer(0, 0);
    run(3);
    expect(screen.onUse).not.toHaveBeenCalled();
    expect(sounds).toEqual([]);
  });

  it("손을 떠난 뒤에 걸어가도 던진 것은 떨어진다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    run(POND.hit + 0.05);
    screen.stage.steer(-1, 0);
    run(1.5);
    expect(screen.me.show).toBeUndefined();
    expect(screen.onUse).toHaveBeenCalledTimes(1);
    expect(sounds).toHaveLength(1);
  });

  it("연타해도 손이 닿기 전에는 다시 시작하지 않는다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    for (let i = 0; i < 9; i += 1) {
      screen.stage.act();
      run(0.1);
    }
    expect(screen.toys()).toHaveLength(1);
    run(3);
    expect(screen.onUse).toHaveBeenCalledTimes(1);
  });

  it("던진 것이 떠 있을 때 장소를 옮기면 소리 없이 끝난다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    run(POND.hit + 0.05);
    screen.stage.travel("village");
    run(3);
    expect(screen.stage.state().v).toBe("village");
    expect(sounds).toEqual([]);
  });

  it("하던 중에 상대가 안아 주면 그만두고, 아직 먹지 않았으면 세지 않는다", () => {
    const screen = open("spa", { x: 560, ground: 660 });
    screen.stage.remote({ v: "spa", x: 520, g: 660 });
    run(1);
    startUse(screen, "egg");
    run(0.6);
    screen.stage.remote({ v: "spa", x: 530, g: 655 }, [{ k: "duo", a: "embrace" }]);
    run(0.6);
    expect(screen.me.act).toBe("embrace");
    run(4);
    expect(screen.onUse).not.toHaveBeenCalled();
  });

  it.each([140, 200])("키 %icm에 맞는 거리에서 달걀 바구니 앞에 선다", height => {
    const screen = open("spa", { x: 540, ground: 660 }, { look: { ...LOOK, height } });
    startUse(screen, "egg");
    const basket = OUTDOORS.spa.toys.find(({ id }) => id === "egg")!;
    const out = EGG.stand!.out * scaleAt(OUTDOORS.spa, screen.me.ground) * screen.me.stature;
    expect(Math.abs(basket.x - screen.me.x - out)).toBeLessThan(8);
  });

  it("움직임 줄이기에서도 같은 때에 먹는다", () => {
    const screen = open("spa", { x: 580, ground: 650 }, { isStill: true });
    startUse(screen, "egg");
    // 걸어온 뒤에는 숨을 고르고 시작해서 남은 시간으로 센다.
    run(screen.me.actLeft - (EGG.seconds - EGG.hit) - 0.1);
    expect(screen.onUse).not.toHaveBeenCalled();
    run(0.2);
    expect(screen.onUse).toHaveBeenCalledTimes(1);
  });
});

describe("상대가 놀 것을 쓸 때", () => {
  const THROW: TMeetEvent = { k: "toy", id: "pond", v: 60 };
  const seat = { v: "park", x: SHORE.x, g: SHORE.ground } as const;

  const watch = () => {
    const screen = open("park", { x: 1100, ground: 780 });
    screen.stage.remote({ ...seat, x: SHORE.x - 60 });
    run(1.5);
    return screen;
  };

  it("받은 자리까지 걸어간 뒤 같은 안무를 하고, 돌이 떨어질 때 효과를 낸다", () => {
    const screen = watch();
    screen.stage.remote(seat, [THROW]);
    run(0.8);
    expect(screen.mate.act).toBe("perform");
    expect(Math.abs(screen.mate.x - seat.x)).toBeLessThan(6);
    expect(sounds).toEqual([]);
    run(2.4);
    expect(sounds).toEqual([{ id: "pond", by: "mate" }]);
    expect(screen.onUse).not.toHaveBeenCalled();
  });

  it("던지기 전에 그만두고 걸어가면 효과를 내지 않는다", () => {
    const screen = watch();
    screen.stage.remote(seat, [THROW]);
    run(0.6);
    screen.stage.remote({ ...seat, x: seat.x - 70 });
    run(4);
    expect(screen.mate.show).toBeUndefined();
    expect(sounds).toEqual([]);
  });

  it("그만둔 소식이 던질 때쯤 왔으면 이미 던진 것으로 본다", () => {
    const screen = watch();
    screen.stage.remote(seat, [THROW]);
    run(POND.hit);
    screen.stage.remote({ ...seat, x: seat.x - 70 });
    run(1.2);
    expect(sounds).toEqual([{ id: "pond", by: "mate" }]);
  });

  it("같은 자리를 다시 받아도 안무가 끊기지 않는다", () => {
    const screen = watch();
    screen.stage.remote(seat, [THROW]);
    for (let i = 0; i < 10; i += 1) {
      run(0.1);
      screen.stage.remote(seat);
    }
    expect(screen.mate.act).toBe("perform");
  });
});

describe("이어지는 안무", () => {
  const swing: IRoutine = { seconds: 2, hit: 0.5, loop: { from: 0.5, to: 1.5, rounds: 4 }, play: m => m.hand("near", m.body(20, 90)) };
  beforeEach(() => void ((ROUTINES.park as Record<string, IRoutine>).pond = swing));
  afterEach(() => void ((ROUTINES.park as Record<string, IRoutine>).pond = POND));

  it("되풀이하다가 다시 누르면 마치고, 상대에게도 마친 것을 알린다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    run(3);
    expect(screen.me.act).toBe("perform");
    expect(screen.hud?.verb).toBe("그만하기");
    screen.stage.act();
    expect(screen.sent.at(-1)).toEqual({ k: "done", id: "pond" });
    run(0.8);
    expect(screen.me.act).toBeUndefined();
    expect(screen.onUse).toHaveBeenCalledTimes(1);
  });

  it("누르지 않아도 정한 번수를 돌면 끝난다", () => {
    const screen = open("park", SHORE);
    startUse(screen);
    run(0.5 + 4 + 0.7);
    expect(screen.me.act).toBeUndefined();
  });

  it("앉아 있던 상대가 일어난 소식과 같이 시작해도 마쳤다는 소식에 마친다", () => {
    const camp = OUTDOORS.camp;
    const [log, guitar] = [camp.seats.find(({ id }) => id === "log")!, camp.toys.find(({ id }) => id === "guitar")!];
    const screen = open("camp", { x: 400, ground: 780 });
    screen.stage.remote({ v: "camp", x: log.x + log.slots[0]!, g: log.ground, s: log.id, slot: 0 });
    run(3);
    expect(screen.mate.isSeated).toBe(true);
    const state = { v: "camp", x: guitar.x - 50, g: guitar.ground + 6 } as const;
    screen.stage.remote(state, [{ k: "toy", id: "guitar", v: 1 }]);
    run(6);
    expect(screen.mate.show?.isLooping).toBe(true);
    screen.stage.remote(state, [{ k: "done", id: "guitar" }]);
    run(5);
    expect(screen.mate.act).toBeUndefined();
  });

  it("상대가 마쳤다는 소식을 받으면 상대 캐릭터도 마친다", () => {
    const screen = open("park", { x: 1100, ground: 780 });
    const state = { v: "park", x: SHORE.x, g: SHORE.ground } as const;
    screen.stage.remote(state);
    run(1.5);
    screen.stage.remote(state, [{ k: "toy", id: "pond", v: 1 }]);
    run(2);
    expect(screen.mate.act).toBe("perform");
    screen.stage.remote(state, [{ k: "done", id: "pond" }]);
    run(0.9);
    expect(screen.mate.act).toBeUndefined();
  });
});

describe("쓰다듬기", () => {
  const CAT = OUTDOORS.village.toys.find(({ id }) => id === "cat")!;
  const ROUTINE = routineOf("village", "cat")!;
  const LEFT = { x: CAT.x - 90, ground: CAT.ground + 6 };

  it("쓰다듬는 동안 다시 누르면 일어나지 않고 이어서 쓰다듬고, 누른 만큼 센다", () => {
    const screen = open("village", LEFT);
    startUse(screen, "cat");
    run(ROUTINE.hit + 0.5);
    const low = screen.me.pose.bow;
    expect(low).toBeGreaterThan(10);
    // 여러 번 눌러도 한 번만 더 쓰다듬는다.
    for (let i = 0; i < 3; i += 1) screen.stage.act();
    expect(screen.toys()).toHaveLength(2);
    for (let i = 0; i < 20; i += 1) {
      run(0.1);
      expect(screen.me.pose.bow).toBeGreaterThan(low - 3);
    }
    run(0.5);
    expect(screen.onUse).toHaveBeenCalledTimes(2);
    run(4);
    expect(screen.me.act).toBeUndefined();
    expect(screen.onUse).toHaveBeenCalledTimes(2);
    expect(sounds).toEqual([{ id: "cat", by: "me" }, { id: "cat", by: "me" }]);
  });

  it("손이 닿기 전에 연타해도 다시 시작하지 않는다", () => {
    const screen = open("village", LEFT);
    startUse(screen, "cat");
    run(0.4);
    screen.stage.act();
    expect(screen.toys()).toHaveLength(1);
  });

  it("상대가 이어서 쓰다듬으면 상대 캐릭터도 일어나지 않고 이어서 한다", () => {
    const screen = open("village", { x: LEFT.x - 120, ground: LEFT.ground + 40 });
    const seat = { v: "village", x: CAT.x - 40, g: CAT.ground + 6 } as const;
    const pat: TMeetEvent = { k: "toy", id: "cat", v: 2.4 };
    screen.stage.remote(seat);
    run(1.5);
    screen.stage.remote(seat, [pat]);
    run(ROUTINE.hit + 0.6);
    const { show } = screen.mate;
    expect(show).toBeDefined();
    screen.stage.remote(seat, [pat]);
    run(2.4);
    expect(screen.mate.show).toBe(show);
    expect(screen.mate.pose.bow).toBeGreaterThan(10);
    expect(sounds).toEqual([{ id: "cat", by: "mate" }, { id: "cat", by: "mate" }]);
  });

  it("상대가 이미 옆에 있으면 반대쪽에 앉는다", () => {
    const screen = open("village", { x: LEFT.x - 40, ground: LEFT.ground + 40 });
    screen.stage.remote({ v: "village", x: CAT.x - 38, g: CAT.ground + 6 });
    run(2);
    startUse(screen, "cat");
    expect(screen.me.x).toBeGreaterThan(CAT.x + 20);
  });
});

describe("놀 것 뒤에 가려지는 자리", () => {
  it("벤치 뒤에서 돌을 던지려고 하면 벤치 앞으로 나와서 던진다", () => {
    const screen = open("park", { x: 1450, ground: 586 });
    startUse(screen);
    expect(screen.me.ground).toBeGreaterThan(612);
    expect(Math.abs(screen.me.x - 1450)).toBeLessThan(60);
  });
});

describe("곁에서 노는 것을 볼 때", () => {
  const GUITAR = routineOf("camp", "guitar")!;
  /** 상대가 기타를 치는 동안 내가 gap만큼 떨어져 있다 */
  const openGuitar = (gap: number) => {
    const { x, ground } = OUTDOORS.camp.toys.find(({ id }) => id === "guitar")!;
    const screen = open("camp", { x: x + gap, ground: ground + 20 });
    screen.stage.remote({ v: "camp", x: x - 46, g: ground + 6 }, [{ k: "toy", id: "guitar", v: 1 }]);
    for (let i = 0; i < 300 && !screen.mate.show; i += 1) run(1 / 60);
    expect(screen.mate.act).toBe("perform");
    return screen;
  };

  it("가까이 가만히 서 있으면 안무의 때에 맞춰 듣고, 끝나면 손뼉을 치고, 다시 선다", () => {
    const screen = openGuitar(90);
    run(0.1);
    expect(screen.me.onlooking).toBe("watch");
    run(GUITAR.onlook![0]!.from! + 0.4);
    expect(screen.me.onlooking).toBe("listen");
    screen.stage.remote({ v: "camp", x: screen.mate.x, g: screen.mate.ground }, [{ k: "done", id: "guitar" }]);
    for (let i = 0; i < 400 && screen.me.onlooking === "listen"; i += 1) run(1 / 60);
    expect(screen.me.onlooking).toBe("clap");
    run(6);
    expect(screen.mate.show).toBeUndefined();
    expect(screen.me.onlooking).toBeUndefined();
    expect(screen.toys()).toHaveLength(0);
  });

  it("걷기 시작하면 바로 그만하고, 멀리 있으면 반응하지 않는다", () => {
    const screen = openGuitar(90);
    run(2);
    screen.stage.steer(1, 0);
    run(0.1);
    expect(screen.me.onlooking).toBeUndefined();
    expect(openGuitar(600).me.onlooking).toBeUndefined();
  });
});

describe("둘이 같이 쓸 때", () => {
  const toyOf = (venue: TOutdoorId, id: string) => OUTDOORS[venue].toys.find(each => each.id === id)!;
  const waitFor = (isReady: () => boolean, seconds = 12) => {
    for (let i = 0; i < seconds * 60 && !isReady(); i += 1) run(1 / 60);
    expect(isReady()).toBe(true);
  };
  /** 상대가 놀 것을 이어 쓰고 있고 나는 그 곁에 있다 */
  const openBeside = (venue: TOutdoorId, id: string, gap: number) => {
    const { x, ground } = toyOf(venue, id);
    const screen = open(venue, { x: x + gap, ground: ground + 24 });
    const at = { v: venue, x: x - 44, g: ground + 6 };
    screen.stage.remote(at, [{ k: "toy", id, v: 1 }]);
    waitFor(() => !!screen.mate.show?.isLooping);
    return Object.assign(screen, { at, tell: (k: "done" | "toy", v = 1) => screen.stage.remote(at, [k === "done" ? { k, id } : { k, id, v }]) });
  };

  it.each([["camp", "guitar", "같이 노래하기"], ["river", "kite", "같이 연 날리기"]] as const)("%s의 %s를 이어 쓰는 상대 곁에서 같이 하고, 상대가 마치면 같이 마친다", (venue, id, verb) => {
    const screen = openBeside(venue, id, 60);
    expect(screen.hud?.verb).toBe(verb);
    screen.stage.act();
    waitFor(() => !!screen.me.show?.isLooping);
    expect(screen.toys()).toEqual([{ k: "toy", id, v: JOINED }]);
    expect(screen.hud?.verb).toBe("그만하기");
    expect(Math.hypot(screen.me.x - screen.mate.x, screen.me.ground - screen.mate.ground)).toBeGreaterThan(24);
    run(1);
    screen.tell("done");
    waitFor(() => !screen.mate.show && !screen.me.show);
    expect(screen.sent.filter(({ k }) => k === "done")).toHaveLength(0);
    expect(screen.onUse).not.toHaveBeenCalled();
  });

  it("내가 하는 데 상대가 끼어들었다는 소식을 받으면 상대 캐릭터도 같이 하고, 내가 걸어 나가면 마친다", () => {
    const { x, ground } = toyOf("camp", "guitar");
    const screen = open("camp", { x: x - 50, ground: ground + 6 });
    screen.stage.remote({ v: "camp", x: x - 130, g: ground + 6 });
    run(1);
    startUse(screen, "guitar");
    waitFor(() => !!screen.me.show?.isLooping);
    screen.stage.remote({ v: "camp", x: x - 110, g: ground + 11 }, [{ k: "toy", id: "guitar", v: JOINED }]);
    waitFor(() => !!screen.mate.show?.isLooping);
    screen.stage.steer(1, 0);
    run(0.5);
    screen.stage.steer(0, 0);
    waitFor(() => !screen.mate.show, 5);
  });

  it("불은 피우면 이어서 쬐고, 쬐는 동안 누르면 끄고, 타는 불은 쬐기부터 한다", () => {
    const { x, ground } = toyOf("camp", "fire");
    const screen = open("camp", { x: x - 70, ground: ground + 6 });
    startUse(screen, "fire");
    waitFor(() => !!screen.me.show?.isLooping);
    expect(screen.hud?.verb).toBe("모닥불 끄기");
    screen.stage.steer(1, 0.4);
    run(0.3);
    screen.stage.steer(0, 0);
    run(1);
    expect(screen.hud?.verb).toBe("모닥불 쬐기");
    screen.stage.act();
    waitFor(() => !!screen.me.show?.isLooping);
    expect(screen.hud?.verb).toBe("모닥불 끄기");
    screen.stage.act();
    waitFor(() => !screen.me.show);
    expect(screen.hud?.verb).toBe("모닥불 피우기");
    expect(screen.toys().map(event => event.k === "toy" && event.v)).toEqual([1, 2, 0]);
    // 할 일로 세는 것은 피울 때뿐이다.
    expect(screen.onUse.mock.calls.map(([, , , isUndo]) => isUndo)).toEqual([false, true, true]);
  });

  it("혼자 노는 상대가 불을 쬐러 오다가 내가 안아 주면 쬔 것으로 치지 않는다", () => {
    const { x, ground } = toyOf("camp", "fire");
    const screen = open("camp", { x: x - 70, ground: ground + 6 });
    screen.stage.setPlaymate(true);
    run(3);
    screen.stage.setPlaymate(false);
    startUse(screen, "fire");
    waitFor(() => !!screen.me.show?.isLooping);
    waitFor(() => screen.mate.isWalking);
    run(0.36);
    expect(screen.mate.show).toBeUndefined();
    screen.stage.duo("embrace");
    run(3);
    expect(sounds.filter(({ by }) => by === "mate")).toEqual([]);
  });

  it("같이 쬐던 불을 상대가 끄면 나도 일어선다", () => {
    const screen = openBeside("camp", "fire", 70);
    expect(screen.hud?.verb).toBe("같이 모닥불 쬐기");
    screen.stage.act();
    waitFor(() => !!screen.me.show?.isLooping);
    expect(Math.sign(screen.me.x - toyOf("camp", "fire").x)).toBe(1);
    screen.tell("toy", 0);
    waitFor(() => !screen.me.show && !screen.mate.show, 8);
  });

  it("놀 것에서는 멀어도 쓰고 있는 상대의 바로 곁이면 같이 할 수 있다", () => {
    expect(openBeside("camp", "guitar", -134).hud?.verb).toBe("같이 노래하기");
  });

  it("거의 같은 때에 같은 낚싯대를 눌렀으면 비키기로 한 쪽이 건너편으로 옮기고, 한 일은 한 번만 센다", () => {
    const { x, ground } = toyOf("lake", "fish");
    const screen = open("lake", { x: x - 120, ground: ground + 40 });
    screen.stage.set({ ...SETTING, givesWay: true } as never);
    startUse(screen, "fish");
    const mine = screen.me.x;
    run(0.3);
    screen.stage.remote({ v: "lake", x: mine, g: screen.me.ground }, [{ k: "toy", id: "fish", v: 1 }]);
    run(4);
    expect(screen.mate.act).toBe("perform");
    expect(screen.me.act).toBe("perform");
    expect(Math.abs(screen.me.x - screen.mate.x)).toBeGreaterThan(100);
    run(10);
    expect(screen.onUse).toHaveBeenCalledTimes(1);
  });

  it("눈 천사를 만들려고 눕는 자리에 서 있으면 비켜난다", () => {
    const { x, ground } = toyOf("snow", "angel");
    const screen = open("snow", { x: x + 40, ground });
    screen.stage.remote({ v: "snow", x: x - 80, g: ground }, [{ k: "toy", id: "angel", v: 1 }]);
    run(1.1);
    expect(Math.abs(screen.me.ground - screen.mate.ground)).toBeGreaterThan(40);
    expect(screen.hud?.verb).not.toBe("눈 천사 만들기");
  });
});
