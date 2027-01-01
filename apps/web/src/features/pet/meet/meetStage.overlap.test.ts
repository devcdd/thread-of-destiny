import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TActor } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { JOINED } from "@/features/pet/routine";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage, type IMeetHud, type IMeetState, type TMeetEvent } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";
import { OUTDOORS } from "./venuePlans";
import type { ISpotAt, TOutdoorId } from "./venues";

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
vi.mock("./meetPainter", async original => ({
  ...(await original<typeof import("./meetPainter")>()),
  createMeetPainter: () => new Proxy({}, { get: (_, key) => (key === "draw" ? () => true : () => {}) }),
}));
const sounds: { id: string; by: string }[] = [];
vi.mock("./meetSound", async original => ({
  ...(await original<typeof import("./meetSound")>()),
  playMeetSound() {},
  playRoutineSound() {},
  playToySound: ({ id }: { id: string }, _: boolean, by = "me") => void sounds.push({ id, by }),
}));

let frames: ((now: number) => void)[] = [];
let now = 0;
const LOOK = sanitizeCharacter(undefined);
const CLEAR = { kind: "clear", night: false } as const;
const setting = (givesWay: boolean, weather: object = CLEAR) => ({ me: LOOK, mate: LOOK, names: { me: "나", mate: "상대" }, givesWay, homes: { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM }, weather: { mine: weather, partner: weather }, isLoaded: true }) as never;

const open = (venue: TOutdoorId, at: ISpotAt, givesWay = false) => {
  const from = actors.length;
  const { spawn } = OUTDOORS[venue];
  OUTDOORS[venue].spawn = at;
  const screen = { hud: undefined as IMeetHud | undefined, queue: [] as TMeetEvent[], log: [] as TMeetEvent[], isUrgent: false, sentAt: -Infinity, sent: "", cared: [] as string[], used: [] as string[], mateDuos: [] as string[] };
  const stage = createMeetStage(
    stubCanvas(),
    { onHud: hud => (screen.hud = hud), onSend: event => void (screen.queue.push(event), screen.log.push(event)), onFlush: () => (screen.isUrgent = true), onCare: care => void screen.cared.push(care), onHaptic() {}, onUse: (_, toy) => void screen.used.push(toy), onMateFind() {}, onMateDuo: name => void screen.mateDuos.push(name), onWrite() {} },
    venue,
    false,
    false,
  );
  stage.set(setting(givesWay));
  OUTDOORS[venue].spawn = spawn;
  const [me, mate] = actors.slice(from) as [TActor, TActor];
  return Object.assign(screen, { stage, me, mate });
};
type TScreen = ReturnType<typeof open>;

/** 두 화면이 meetSync의 박자로 소식을 주고받는다. wire.isCut이면 소식이 사라진다 */
const pair = (venue: TOutdoorId, one: ISpotAt, two: ISpotAt, delay = 90) => {
  const a = open(venue, one, true);
  const b = open(venue, two, false);
  const wire = { delay, isCut: false };
  const mail: { at: number; to: TScreen; state: IMeetState; events: TMeetEvent[] }[] = [];
  const tick = () => {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const state = from.stage.state();
      const key = JSON.stringify(state);
      const since = now - from.sentAt;
      if (!(from.queue.length > 0 || from.isUrgent ? since >= 110 : key !== from.sent ? since >= 220 : since >= 2500)) continue;
      if (!wire.isCut) mail.push({ at: now + wire.delay, to, state, events: from.queue });
      Object.assign(from, { queue: [], isUrgent: false, sent: key, sentAt: now });
    }
    for (const each of mail.filter(each => each.at <= now)) {
      mail.splice(mail.indexOf(each), 1);
      each.to.stage.remote(each.state, each.events);
    }
  };
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i += 1) {
      tick();
      each?.();
    }
  };
  run(8);
  return { a, b, run, wire };
};

const solo = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i += 1) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

beforeEach(() => {
  frames = [];
  now = 0;
  actors.length = 0;
  sounds.length = 0;
  stubPage();
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

const MID = { x: 900, ground: 800 };
const at = (dx: number, dg = 0) => ({ x: MID.x + dx, ground: MID.ground + dg });
const toyOf = (venue: TOutdoorId, id: string) => OUTDOORS[venue].toys.find(toy => toy.id === id)!;
const placesOf = ({ a, b }: { a: TScreen; b: TScreen }) => [a.stage.state().v, b.stage.state().v];
const linksOf = ({ a, b }: { a: TScreen; b: TScreen }) => [a.hud?.isLinked, b.hud?.isLinked];

describe("둘이 하는 동작이 다른 일과 겹칠 때", () => {
  it("같은 때에 서로 다른 것을 걸어도 두 화면이 한 가지로 맞추고, 끝까지 한다", () => {
    const { a, b, run } = pair("market", at(-60), at(60));
    a.stage.duo("embrace");
    b.stage.duo("kiss");
    run(1.6);
    // 비키지 않는 b가 건 뽀뽀로 맞춘다.
    expect([a.me.act, a.mate.act]).toEqual(["blush", "kiss"]);
    expect([b.me.act, b.mate.act]).toEqual(["kiss", "blush"]);
    run(3);
    expect([a.me.act, b.me.act]).toEqual([undefined, undefined]);
  });

  it("안자마자 말해서 자리를 다시 받아도 상대 화면에서 그만두지 않는다", () => {
    const { a, b, run } = pair("market", at(-60), at(60));
    a.stage.steer(-1, 0);
    run(0.25);
    a.stage.steer(0, 0);
    run(0.1);
    a.stage.duo("embrace");
    for (let i = 0; i < 120 && a.me.act !== "embrace"; i += 1) run(1 / 60);
    run(0.05);
    a.stage.say("좋아");
    for (let i = 0; i < 60 && b.mate.act !== "embrace"; i += 1) run(1 / 60);
    let shared = 0;
    run(4, () => (shared += b.me.act === "embrace" && b.mate.act === "embrace" ? 1 / 60 : 0));
    expect(shared).toBeGreaterThan(2.8);
  });

  it.each([
    ["five", 60, 1.8],
    ["five", 150, 1.8],
    ["stroke", 60, 2.6],
    ["stroke", 150, 2.6],
  ] as const)("손을 잡고 바짝 서서 해도 두 화면에서 손이 닿기 전에 끝나지 않는다: %s, %ims", (name, delay, seconds) => {
    const { a, b, run } = pair("market", at(-60), at(60), delay);
    a.stage.link();
    run(3);
    a.stage.duo(name);
    const longest = [0, 0, 0, 0];
    run(5, () => [a.me, a.mate, b.me, b.mate].forEach((actor, i) => (longest[i] = Math.max(longest[i]!, actor.act ? actor.actTime : 0))));
    expect(Math.min(...longest)).toBeGreaterThan(seconds);
  });

  it("앉아 있던 상대를 안으면 자리의 높이에 떠 있지 않고 바닥에 선다", () => {
    const seat = OUTDOORS.falls.seats.find(({ id }) => id === "log")!;
    const { a, b, run } = pair("falls", { x: seat.x - 90, ground: seat.ground + 20 }, { x: seat.x, ground: seat.ground + 20 });
    b.stage.act();
    run(3);
    expect(a.mate.isSeated).toBe(true);
    a.stage.duo("embrace");
    run(6);
    expect(b.me.isSeated).toBe(false);
    expect(a.mate.lift).toBeLessThan(1);
  });

  it("걷다가 서서 춤추면 상대 화면에서도 끝까지 춘다", () => {
    const { a, b, run } = pair("market", at(-60), at(60));
    a.stage.steer(-1, 0);
    run(1);
    a.stage.emote("dance");
    a.stage.steer(0, 0);
    let longest = 0;
    run(6, () => (longest = Math.max(longest, b.mate.act === "dance" ? b.mate.actTime : 0)));
    expect(longest).toBeGreaterThan(3);
  });
});

describe("같은 때에 같은 자리에 앉을 때", () => {
  const sitBoth = (venue: TOutdoorId, id: string) => {
    const seat = OUTDOORS[venue].seats.find(each => each.id === id)!;
    const both = pair(venue, { x: seat.x - 50, ground: seat.ground + 20 }, { x: seat.x - 20, ground: seat.ground + 30 });
    both.a.stage.act();
    both.b.stage.act();
    both.run(5);
    return both;
  };

  it("둘이 앉는 자리면 한 사람이 옆 칸으로 옮겨 앉는다", () => {
    const { a, b } = sitBoth("park", "bench");
    expect(a.stage.state()).toMatchObject({ s: "bench", slot: 1 });
    expect(b.stage.state()).toMatchObject({ s: "bench", slot: 0 });
    expect([a.me.isSeated, a.mate.isSeated, b.me.isSeated, b.mate.isSeated]).toEqual([true, true, true, true]);
    expect(Math.abs(a.me.x - a.mate.x)).toBeGreaterThan(30);
    expect(Math.abs(b.me.x - b.mate.x)).toBeGreaterThan(30);
  });

  it("한 사람만 앉는 자리면 한 사람이 일어난다", () => {
    const { a, b } = sitBoth("camp", "chairA");
    expect(a.stage.state().s).toBeUndefined();
    expect(b.stage.state()).toMatchObject({ s: "chairA" });
  });
});

describe("탕에 떨어져서 몸을 담글 때", () => {
  it("나란히 앉은 것으로 보지 않아서 상대를 등지고 돌지 않는다", () => {
    const pool = OUTDOORS.spa.pools![0]!;
    const { a, b, run } = pair("spa", { x: pool.x - 80, ground: pool.ground }, { x: pool.x + 80, ground: pool.ground });
    a.stage.act();
    b.stage.act();
    run(3);
    expect([a.stage.state().s, b.stage.state().s, a.mate.isSeated]).toEqual(["soak", "soak", true]);
    let away = 0;
    run(20, () => (away = Math.max(away, b.me.pose.turn, -a.me.pose.turn)));
    expect(away).toBeLessThan(0.35);
  });
});

describe("손을 잡은 채로 떨어질 때", () => {
  it("상대가 따라오지 않으면 되돌아가지 않고 기다리다 손을 놓는다", () => {
    const both = pair("market", at(-60), at(60));
    both.a.stage.link();
    both.run(3);
    both.b.stage.steer(1, 0);
    both.run(0.3);
    both.a.stage.travel("park");
    both.run(6);
    expect(placesOf(both)).toEqual(["park", "market"]);
    both.run(4);
    expect(placesOf(both)).toEqual(["park", "market"]);
    expect(linksOf(both)).toEqual([false, false]);
  });

  it("같은 때에 서로 다른 데로 가면 한쪽만 따라가서 만난다", () => {
    const both = pair("market", at(-60), at(60));
    both.a.stage.link();
    both.run(3);
    both.a.stage.travel("park");
    both.b.stage.travel("beach");
    both.run(5);
    expect(placesOf(both)).toEqual(["beach", "beach"]);
    expect(linksOf(both)).toEqual([true, true]);
  });

  it("떠난 상대의 손을 잡았으면 따라가서 상대 화면에서도 잡고, 상대가 떠나기 전에 놓은 것은 나도 안다", () => {
    const both = pair("market", at(-60), at(60));
    both.b.stage.travel("park");
    both.run(0.35);
    both.a.stage.link();
    both.run(4);
    expect(placesOf(both)).toEqual(["park", "park"]);
    expect(linksOf(both)).toEqual([true, true]);
    both.b.stage.travel("market");
    both.run(0.2);
    both.a.stage.link();
    both.run(3);
    expect(linksOf(both)).toEqual([false, false]);
    expect(placesOf(both)).toEqual(["park", "market"]);
  });
});

describe("연결이 끊겼다 이어질 때", () => {
  it("12초 넘게 끊겼던 화면은 상대 화면처럼 손을 놓는다", () => {
    const { a, b, run, wire } = pair("market", at(-60), at(60));
    a.stage.link();
    run(3);
    wire.isCut = true;
    run(13);
    a.stage.remote(null);
    wire.isCut = false;
    // meetLink의 onLapse가 하는 일이다.
    b.stage.letGo();
    b.queue.push({ k: "link", on: 0 });
    run(3);
    expect(linksOf({ a, b })).toEqual([false, false]);
    expect(a.stage.isMateLive).toBe(true);
  });
});

describe("스트림이 다시 붙는 사이에 소식을 잃었을 때", () => {
  /** 그동안 보낸 소식만 사라진다 */
  const lose = ({ run, wire }: ReturnType<typeof pair>, act: () => void) => {
    wire.isCut = true;
    act();
    run(0.4);
    wire.isCut = false;
  };

  it("손을 잡았거나 놓은 것을 다음 박자에 안다", () => {
    const both = pair("market", at(-60), at(60));
    lose(both, () => both.a.stage.link());
    expect(linksOf(both)).toEqual([true, false]);
    both.run(4);
    expect(linksOf(both)).toEqual([true, true]);
    lose(both, () => both.b.stage.link());
    expect(linksOf(both)).toEqual([true, false]);
    both.run(4);
    expect(linksOf(both)).toEqual([false, false]);
  });

  it("둘이 저마다 바꾼 것을 서로 놓쳤으면 나중까지 바꾼 쪽으로 맞춘다", () => {
    const both = pair("market", at(-60), at(60));
    lose(both, () => {
      both.a.stage.link();
      both.run(0.2);
      both.a.stage.link();
      both.b.stage.link();
    });
    expect(linksOf(both)).toEqual([false, true]);
    both.run(4);
    expect(linksOf(both)).toEqual([false, false]);
  });

  it("손을 잡고 있는지 싣지 않는 옛 화면과는 소식으로 맞춘다", () => {
    const screen = open("market", at(0));
    solo(8);
    const spot = { v: "market", x: at(60).x, g: at(60).ground } as const;
    screen.stage.remote(spot);
    screen.stage.remote(spot, [{ k: "link", on: 1 }]);
    solo(1);
    screen.stage.remote(spot);
    expect(screen.hud?.isLinked).toBe(true);
    screen.stage.remote(spot, [{ k: "link", on: 0 }]);
    solo(0.1);
    expect(screen.hud?.isLinked).toBe(false);
  });
});

it("받은 하이파이브도 시작할 때 한 번 알려서 둘 다 할 일로 센다", () => {
  const both = pair("market", at(-60), at(60));
  both.a.stage.duo("five");
  both.run(3);
  expect([both.a.mateDuos, both.b.mateDuos]).toEqual([[], ["five"]]);
});

describe("우리 방을 꾸미느라 풍경을 멈춘 동안", () => {
  it("받은 안아주기와 표현은 버려서 마친 뒤에 나오지 않는다", () => {
    const screen = open("market", at(0));
    solo(8);
    const spot = { v: "market", x: at(60).x, g: at(60).ground } as const;
    screen.stage.remote(spot);
    solo(1);
    for (const event of [{ k: "act", a: "dance" }, { k: "duo", a: "embrace", n: 0 }] as const) {
      screen.stage.setPaused(true);
      screen.stage.remote(spot, [event]);
      screen.stage.setPaused(false);
      solo(0.5);
      expect([screen.me.act, screen.mate.act]).toEqual([undefined, undefined]);
      solo(5);
    }
    screen.stage.remote(spot, [{ k: "duo", a: "embrace", n: 0 }]);
    solo(0.5);
    expect(screen.me.act).toBe("embrace");
  });
});

describe("상대가 떠나거나 장면이 바뀔 때", () => {
  const SPOT = { x: 0, g: 0 };
  /** 상대가 날리는 연을 같이 잡는다 */
  const joinKite = () => {
    const kite = toyOf("river", "kite");
    const screen = open("river", { x: kite.x - 120, ground: kite.ground + 30 });
    solo(8);
    screen.stage.goTo("kite");
    solo(4);
    Object.assign(SPOT, { x: Math.round(screen.me.x), g: Math.round(screen.me.ground) });
    screen.stage.steer(1, 0);
    solo(0.4);
    screen.stage.steer(0, 0);
    solo(3);
    screen.stage.remote({ v: "river", ...SPOT });
    screen.stage.remote({ v: "river", ...SPOT }, [{ k: "toy", id: "kite", v: 1 }]);
    solo(4);
    screen.stage.goTo("kite");
    solo(4);
    expect(screen.log.at(-1)).toMatchObject({ k: "toy", id: "kite", v: JOINED });
    expect(screen.me.act).toBe("perform");
    return screen;
  };

  it("같이 연을 날리던 상대가 나가거나 장소를 옮기면 나도 마친다", () => {
    for (const next of [null, { v: "park", x: 500, g: 800 } as const]) {
      actors.length = 0;
      const screen = joinKite();
      screen.stage.remote(next);
      solo(5);
      expect(screen.me.act).toBeUndefined();
      expect(screen.hud?.verb).toBe("연 날리기");
    }
  });

  it("손이 닿기 전에 떠난 상대의 일은 돌아왔을 때 뒤늦게 일어나지 않는다", () => {
    const castle = toyOf("beach", "castle");
    const screen = open("beach", { x: castle.x - 200, ground: castle.ground + 60 });
    solo(8);
    const spot = { x: castle.x + 50, g: castle.ground + 10 };
    screen.stage.remote({ v: "beach", ...spot });
    screen.stage.remote({ v: "beach", ...spot }, [{ k: "toy", id: "castle", v: 1 }]);
    solo(0.3);
    screen.stage.remote({ v: "park", x: 500, g: 800 });
    solo(20);
    screen.stage.remote({ v: "beach", ...spot });
    solo(1);
    expect(sounds).toEqual([]);
  });

  it("비가 오거나 밤이 돼도 쌓던 모래성과 피운 불이 남는다", () => {
    const castle = toyOf("beach", "castle");
    const screen = open("beach", { x: castle.x - 60, ground: castle.ground + 30 });
    const states = () => {
      screen.log.length = 0;
      screen.stage.remote(null);
      screen.stage.remote({ v: "beach", x: 500, g: 800 });
      return screen.log.find(event => event.k === "sync");
    };
    solo(8);
    screen.stage.goTo("castle");
    solo(8);
    screen.stage.goTo("fire");
    solo(8);
    expect(states()).toEqual({ k: "sync", s: { castle: 1, fire: 1 } });
    for (const sky of [{ kind: "rain", night: false }, { kind: "clear", night: true }]) {
      screen.stage.set(setting(false, sky));
      solo(3);
      expect(states()).toEqual({ k: "sync", s: { castle: 1, fire: 1 } });
    }
  });

  it("아무도 만지지 않은 등대는 밤이 되면 켜진다", () => {
    const screen = open("harbor", MID);
    const lit = () => {
      screen.log.length = 0;
      screen.stage.remote(null);
      screen.stage.remote({ v: "harbor", x: 500, g: 800 });
      const sync = screen.log.find(event => event.k === "sync");
      return sync?.k === "sync" ? sync.s.light : undefined;
    };
    solo(8);
    expect(lit()).toBe(0);
    screen.stage.set(setting(false, { kind: "clear", night: true }));
    solo(3);
    expect(lit()).toBe(1);
  });

  it("조이스틱을 놓아도 눌러서 걷던 것은 이어지고, 그만두게 하면 선다", () => {
    const screen = open("market", MID);
    solo(8);
    screen.stage.goTo("claw");
    solo(0.3);
    screen.stage.steer(0, 0);
    solo(0.2);
    expect(screen.me.isWalking).toBe(true);
    screen.stage.halt();
    solo(0.2);
    expect(screen.me.isWalking).toBe(false);
  });
});
