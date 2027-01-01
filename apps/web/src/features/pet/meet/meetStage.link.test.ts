import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LINK_GAP, type TActor } from "@/features/pet/actor";
import { HEAD_CENTER, M, MOUTH_Y } from "@/features/pet/body.js";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { DEFAULT_HOME } from "@/features/pet/home";
import { homeSeatsOf } from "@/features/pet/room/homePlan";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { HEIGHT_RANGE } from "@/features/pet/stature";
import type { IMeetFrame } from "./meetPainter";
import { createMeetStage, type IMeetHud, type IMeetState, type TMeetEvent } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";
import { palmOf, figureOf, toStage, warpOf } from "@/features/pet/rig";
import { petSound } from "@/features/pet/sound/player";
import { isSeatDuo, SEAT_ACTS, SEAT_DUOS, SEAT_EMOTES, SEAT_TOUCH } from "./seatActs";
import { OUTDOORS } from "./venuePlans";
import { distanceOf } from "./venues";

// 화면에 그려진 상대의 자리는 무대 밖으로 나오지 않아서, 무대가 만든 캐릭터를 차례로 받아 둔다. 무대마다 나, 상대 순서다.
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

// 카메라가 비추는 자리는 painter가 받는 장면으로만 알 수 있다. 그리지 않는 painter로 바꿔 끼우고 받은 view를 무대마다 남긴다.
const shown: IMeetFrame["view"][][] = [];
vi.mock("./meetPainter", async original => {
  const real = await original<typeof import("./meetPainter")>();
  return {
    ...real,
    createMeetPainter: () => {
      const views: IMeetFrame["view"][] = [];
      shown.push(views);
      return new Proxy({}, { get: (_, key) => (key === "draw" ? (frame: IMeetFrame) => (views.push(frame.view), true) : () => {}) });
    },
  };
});

let frames: ((now: number) => void)[] = [];
let now = 0;
/** 걷는 동안 자리를 올리는 간격(ms). 요청이 느린 기기에서는 답을 기다리느라 이보다 벌어진다 */
let movingMs = 220;

interface IScreen {
  stage: ReturnType<typeof createMeetStage>;
  views: IMeetFrame["view"][];
  me: TActor;
  mate: TActor;
  hud: IMeetHud | undefined;
  queue: TMeetEvent[];
  cares: string[];
  haptics: string[];
  sentAt: number;
  sent: string;
  rain: () => void;
}

const SLIM = sanitizeCharacter(undefined);
const WIDE = { ...SLIM, back: ["twintail", SLIM.hair[1]] as ICharacterSpec["back"] };

type TOpenVenue = "market" | "partnerHome" | "myHome" | "ourRoom" | "park";
const open = (venue: TOpenVenue, givesWay: boolean, looks: [ICharacterSpec, ICharacterSpec] = [SLIM, SLIM], partner = DEFAULT_HOME, isStill = false): IScreen => {
  const from = actors.length;
  const screen = { hud: undefined, queue: [], cares: [], haptics: [], sentAt: -Infinity, sent: "" } as unknown as IScreen;
  screen.stage = createMeetStage(stubCanvas(), { onHud: hud => (screen.hud = hud), onSend: event => screen.queue.push(event), onFlush() {}, onCare: care => screen.cares.push(care), onHaptic: kind => screen.haptics.push(kind), onUse() {}, onMateFind() {}, onWrite() {} }, venue, isStill, false);
  const setSky = (weather: { kind: "clear" | "rain"; night: boolean }) => screen.stage.set({
    me: looks[0],
    mate: looks[1],
    names: { me: "나", mate: "상대" },
    givesWay,
    homes: { mine: DEFAULT_HOME, partner, ours: EMPTY_ROOM },
    weather: { mine: weather, partner: weather },
    isLoaded: true,
  } as never);
  setSky({ kind: "clear", night: false });
  screen.rain = () => setSky({ kind: "rain", night: false });
  [screen.me, screen.mate] = actors.slice(from) as [TActor, TActor];
  screen.views = shown.at(-1)!;
  return screen;
};

const step = () => {
  now += 1000 / 60;
  for (const frame of frames.splice(0)) frame(now);
};

/** 두 화면이 meetSync의 박자로 자리와 한 일을 주고받는다. 소식은 delay(ms)만큼 늦게 닿는다 */
const join = (delay: number, looks: [ICharacterSpec, ICharacterSpec], venue: TOpenVenue) => {
  const a = open(venue, true, looks);
  const b = open(venue, false, [looks[1], looks[0]]);
  const mail: { at: number; to: IScreen; state: IMeetState; events: TMeetEvent[] }[] = [];
  const tick = () => {
    step();
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const state = from.stage.state();
      const key = JSON.stringify(state);
      const since = now - from.sentAt;
      if (!(from.queue.length > 0 ? since >= 110 : key !== from.sent ? since >= movingMs : since >= 2500)) continue;
      mail.push({ at: now + delay, to, state, events: from.queue });
      from.queue = [];
      from.sent = key;
      from.sentAt = now;
    }
    for (const each of mail.filter(each => each.at <= now)) {
      mail.splice(mail.indexOf(each), 1);
      each.to.stage.remote(each.state, each.events);
    }
  };
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      tick();
      each?.();
    }
  };
  return { a, b, run };
};
const pair = (delay = 100, looks: [ICharacterSpec, ICharacterSpec] = [SLIM, SLIM], venue: "market" | "ourRoom" = "market") => {
  const { a, b, run } = join(delay, looks, venue);
  // 들어와서 서로를 본 뒤, 벽에서 떨어진 데로 가서 손을 잡는다. 우리 방은 들어온 자리가 방 가운데다.
  run(14);
  if (venue === "market") {
    a.stage.steer(-1, 0);
    b.stage.steer(-1, 0);
    run(2.2);
    a.stage.steer(0, 0);
    b.stage.steer(0, 0);
  }
  run(4);
  a.stage.link();
  run(4);
  return { a, b, run };
};

const apartOn = (screen: IScreen) => Math.abs(screen.me.x - screen.mate.x);
const gapOn = ({ me, mate }: IScreen) => (LINK_GAP * ((me.place.scale ?? 1) + (mate.place.scale ?? 1))) / 2;

const stubWorld = () => {
  frames = [];
  now = 0;
  movingMs = 220;
  actors.length = 0;
  stubPage();
  let seed = 11;
  vi.spyOn(Math, "random").mockImplementation(() => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646));
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  // 집 안의 창문 그림을 구울 때 쓴다.
  vi.stubGlobal("Path2D", class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} addPath() {} arc() {} ellipse() {} rect() {} roundRect() {} });
  vi.stubGlobal("ImageData", class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } });
};
const clearWorld = () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
};

// 처음 도는 무대는 그림을 읽고 코드를 데우느라 오래 걸린다. 맨 앞의 테스트가 떠안으면 바쁠 때 시간 제한을 넘는다.
beforeAll(() => {
  stubWorld();
  join(100, [SLIM, SLIM], "market").run(6);
  clearWorld();
});
beforeEach(stubWorld);
afterEach(clearWorld);

describe("들어와 있는 상대와 손잡고 걷기", () => {
  it("한 사람이 끌면 소식이 늦게 와도 두 화면 모두에서 손이 닿는 거리로 걷는다", () => {
    for (const delay of [60, 200]) {
      actors.length = 0;
      const { a, b, run } = pair(delay);
      expect(a.hud?.isLinked && b.hud?.isLinked).toBe(true);
      const gap = gapOn(a);
      const away = Math.sign(a.me.x - a.mate.x);
      const off = { a: 0, b: 0 };
      const from = a.me.x;
      a.stage.steer(away, 0);
      run(2.4, () => {
        off.a = Math.max(off.a, Math.abs(apartOn(a) - gap));
        off.b = Math.max(off.b, Math.abs(apartOn(b) - gap));
      });
      a.stage.steer(0, 0);
      expect(Math.abs(a.me.x - from)).toBeGreaterThan(300);
      // 손을 잡는 자세는 손이 닿는 거리에서 0.35배 넘게 벌어지면 풀린다. 소식이 늦는 동안 걷는 폭은 간격과 상관없이 10쯤이다.
      expect(off.a, `끄는 화면, ${delay}ms`).toBeLessThan(gap * 0.28);
      expect(off.b, `따라가는 화면, ${delay}ms`).toBeLessThan(gap * 0.28);
      run(5);
      for (const screen of [a, b]) expect(Math.abs(apartOn(screen) - gap), `선 뒤, ${delay}ms`).toBeLessThan(gap * 0.12);
      expect(Math.abs(Math.abs(a.me.x - b.me.x) - gap)).toBeLessThan(gap * 0.12);
      expect(Math.sign(a.me.x - a.mate.x)).toBe(Math.sign(b.mate.x - b.me.x));
    }
  });

  it("키가 다른 둘도 두 화면 모두에서 손을 놓지 않고 나란히 걷고, 작은 쪽을 앞에 그린다", () => {
    const { a, b, run } = pair(100, [{ ...SLIM, height: HEIGHT_RANGE.max }, { ...SLIM, height: HEIGHT_RANGE.min }]);
    expect(a.me.place.scale / a.mate.place.scale).toBeCloseTo(HEIGHT_RANGE.max / HEIGHT_RANGE.min, 1);
    expect(b.mate.place.scale / b.me.place.scale).toBeCloseTo(HEIGHT_RANGE.max / HEIGHT_RANGE.min, 1);
    const gap = gapOn(a);
    const away = Math.sign(a.me.x - a.mate.x);
    const off = { a: 0, b: 0 };
    a.stage.steer(away, 0);
    run(2.4, () => {
      off.a = Math.max(off.a, Math.abs(apartOn(a) - gap));
      off.b = Math.max(off.b, Math.abs(apartOn(b) - gap));
    });
    expect(off.a).toBeLessThan(gap * 0.28);
    expect(off.b).toBeLessThan(gap * 0.28);
    expect(a.mate.front).toBeGreaterThan(a.me.front);
    expect(b.me.front).toBeGreaterThan(b.mate.front);
  });

  it("머리가 옆으로 덜 나온 쪽을 두 화면 모두 앞에 그린다", () => {
    const { a, b } = pair(100, [WIDE, SLIM]);
    expect(a.mate.front).toBeGreaterThan(a.me.front);
    expect(b.me.front).toBeGreaterThan(b.mate.front);
    a.stage.link();
    expect(a.mate.front).toBe(0);
  });

  it("끄는 쪽이 상대 쪽으로 걸으면 상대가 지나치지 않고 앞서 걷는다", () => {
    const { a, b, run } = pair();
    const gap = gapOn(a);
    const toward = Math.sign(a.mate.x - a.me.x);
    const near = { a: Infinity, b: Infinity };
    a.stage.steer(toward, 0);
    run(1.6, () => {
      near.a = Math.min(near.a, apartOn(a));
      near.b = Math.min(near.b, apartOn(b));
    });
    a.stage.steer(0, 0);
    run(4);
    expect(near.a).toBeGreaterThan(gap * 0.6);
    expect(near.b).toBeGreaterThan(gap * 0.6);
    expect(Math.sign(a.mate.x - a.me.x)).toBe(toward);
    expect(Math.sign(b.me.x - b.mate.x)).toBe(toward);
  });

  it("너무 붙어서 한 걸음 비켜선 뒤에도 상대가 다시 끌면 바로 따라간다", () => {
    for (const dir of [1, -1]) {
      actors.length = 0;
      const { a, b, run } = pair();
      const gap = gapOn(a);
      const toward = Math.sign(a.me.x - a.mate.x);
      let steps = 0;
      // 상대가 내 쪽으로 반걸음 다가와 서면 내가 비켜선다.
      b.me.walkTo({ x: b.me.x + toward * gap * 0.5, ground: b.me.ground }, undefined, false, 60);
      run(1.5, () => (steps += a.me.isWalking ? 1 : 0));
      expect(steps).toBeGreaterThan(0);
      let off = 0;
      b.stage.steer(dir, 0);
      run(1.8, () => (off = Math.max(off, distanceOf(a.me, b.me))));
      b.stage.steer(0, 0);
      expect(off, `${dir}`).toBeLessThan(gap * 2.5);
    }
  });

  it("벽에 막혀 반대쪽으로 넘어가는 쪽은 상대의 앞으로 돌아서 가서, 두 화면 모두에서 한자리에 포개지지 않는다", () => {
    const { a, b, run } = pair();
    const gap = gapOn(a);
    const toward = Math.sign(a.mate.x - a.me.x);
    const near = { a: Infinity, b: Infinity };
    a.stage.steer(toward, 0);
    run(9, () => {
      near.a = Math.min(near.a, distanceOf(a.me, a.mate));
      near.b = Math.min(near.b, distanceOf(b.me, b.mate));
    });
    a.stage.steer(0, 0);
    run(5);
    expect(Math.sign(a.mate.x - a.me.x)).toBe(-toward);
    expect(Math.sign(b.me.x - b.mate.x)).toBe(-toward);
    expect(near.a).toBeGreaterThan(gap * 0.3);
    expect(near.b).toBeGreaterThan(gap * 0.3);
    for (const screen of [a, b]) {
      expect(Math.abs(screen.me.ground - screen.mate.ground)).toBeLessThan(3);
      expect(Math.abs(apartOn(screen) - gap)).toBeLessThan(gap * 0.12);
    }
  });

  it("벽까지 끌고 가서 멈춰도 얼굴이 겹친 채 서 있지 않고, 따라가던 쪽이 벌려 선다", () => {
    for (const venue of ["market", "ourRoom"] as const) {
      actors.length = 0;
      const { a, b, run } = pair(120, [SLIM, SLIM], venue);
      const gap = gapOn(a);
      for (const [name, lead] of [["a", a], ["b", b]] as const) {
        for (const dir of [-1, 1]) {
          // 지나가며 스치는 것은 0.5초쯤이면 끝난다.
          const close = { a: 0, b: 0 };
          const longest = { a: 0, b: 0 };
          const look = () => {
            for (const [key, screen] of [["a", a], ["b", b]] as const) {
              close[key] = apartOn(screen) < gap * 0.45 ? close[key] + 1 / 60 : 0;
              longest[key] = Math.max(longest[key], close[key]);
            }
          };
          lead.stage.steer(dir, 0);
          run(6, look);
          lead.stage.steer(0, 0);
          run(3, look);
          expect(longest.a, `${venue} ${name}가 ${dir}로 끌 때 a 화면`).toBeLessThan(0.65);
          expect(longest.b, `${venue} ${name}가 ${dir}로 끌 때 b 화면`).toBeLessThan(0.65);
          for (const screen of [a, b]) expect(Math.abs(apartOn(screen) - gap)).toBeLessThan(gap * 0.3);
        }
      }
    }
  });

  it("만세를 잇달아 해도 앞서 한 변주를 되풀이하지 않고, 상대 화면에서도 같은 변주로 뛴다", () => {
    const { a, b, run } = pair();
    a.stage.link();
    run(1);
    const shapes: number[][] = [];
    for (let i = 0; i < 4; i += 1) {
      a.stage.emote("cheer");
      const own: number[] = [];
      const seen: number[] = [];
      run(2.6, () => {
        if (a.me.act === "cheer") own.push(a.me.pose.armR - a.me.pose.armL);
        if (b.mate.act === "cheer") seen.push(b.mate.pose.armR - b.mate.pose.armL);
      });
      expect(own.length).toBeGreaterThan(60);
      expect(Math.abs(own.length - seen.length)).toBeLessThan(3);
      const peak = (shape: number[]) => [Math.max(...shape), Math.min(...shape)];
      peak(own).forEach((value, side) => expect(value).toBeCloseTo(peak(seen)[side]!, 0));
      shapes.push(own);
    }
    for (let i = 1; i < shapes.length; i += 1) expect(Math.max(...shapes[i]!.map((value, at) => Math.abs(value - (shapes[i - 1]![at] ?? value))))).toBeGreaterThan(0.3);
  });

  it("둘 다 조이스틱을 놓고 있으면 서로를 따라 끌려다니지 않는다", () => {
    const { a, b, run } = pair();
    // 둘이 같이 벽까지 밀면 한자리에 포개진다. 비켜선 뒤에는 그대로 서 있어야 한다.
    a.stage.steer(-1, 0);
    b.stage.steer(-1, 0);
    run(6);
    a.stage.steer(0, 0);
    b.stage.steer(0, 0);
    run(12);
    const was = { a: a.me.x, b: b.me.x };
    const moved = { a: 0, b: 0 };
    run(8, () => {
      moved.a = Math.max(moved.a, Math.abs(a.me.x - was.a));
      moved.b = Math.max(moved.b, Math.abs(b.me.x - was.b));
    });
    expect(moved.a).toBeLessThan(2);
    expect(moved.b).toBeLessThan(2);
    expect(Math.abs(a.me.x - b.me.x)).toBeGreaterThan(gapOn(a) * 0.75);
  });

  it("캐릭터가 크게 보이는 우리 방에서도 손을 잡고 걸으면 둘의 가운데를 비춰서 앞선 사람의 머리가 화면 안에 있다", () => {
    vi.stubGlobal("window", { devicePixelRatio: 2 });
    const { a, b, run } = pair(100, undefined, "ourRoom");
    expect(a.hud?.isLinked && b.hud?.isLinked).toBe(true);
    for (const screen of [a, b]) screen.stage.resize(390, 760);
    run(3);
    const centerOf = (screen: IScreen) => (screen.views.at(-1)!.left + screen.views.at(-1)!.right) / 2;
    for (const screen of [a, b]) expect(Math.abs(centerOf(screen) - (screen.me.x + screen.mate.x) / 2)).toBeLessThan(2);
    // 어느 쪽에 서게 되든 걸어 나갈 자리가 있게 상대 쪽으로 먼저 옮겨 간다.
    a.stage.steer(Math.sign(a.mate.x - a.me.x), 0);
    run(1.4);
    a.stage.steer(0, 0);
    run(2);
    const away = Math.sign(a.me.x - a.mate.x);
    const head = M.a * a.me.place.scale;
    /** 앞선 사람의 머리 끝이 화면 끝에서 떨어진 거리 가운데 가장 작은 것 */
    const room = { lead: Infinity, follow: Infinity };
    const from = a.me.x;
    a.stage.steer(away, 0);
    run(2, () => {
      const [mine, theirs] = [a.views.at(-1)!, b.views.at(-1)!];
      room.lead = Math.min(room.lead, (away > 0 ? mine.right - a.me.x : a.me.x - mine.left) - head);
      room.follow = Math.min(room.follow, (away > 0 ? theirs.right - b.mate.x : b.mate.x - theirs.left) - head);
    });
    a.stage.steer(0, 0);
    expect(Math.abs(a.me.x - from)).toBeGreaterThan(200);
    expect(room.lead).toBeGreaterThan(24);
    expect(room.follow).toBeGreaterThan(24);
  });

  it("끌던 사람이 서고 상대가 반대쪽으로 끌면 곧 받은 자리대로 보여 준다", () => {
    const { a, b, run } = pair();
    const away = Math.sign(a.me.x - a.mate.x);
    a.stage.steer(away, 0);
    run(1.2);
    a.stage.steer(0, 0);
    run(0.1);
    b.stage.steer(-away, 0);
    run(1.4);
    expect(apartOn(a)).toBeGreaterThan(gapOn(a) * 1.5);
    b.stage.steer(0, 0);
  });
});

describe("들어와 있는 상대의 걸음", () => {
  it("자리가 드문드문 와도 받은 자리에 먼저 닿아 섰다 가기를 되풀이하지 않고, 가는 쪽을 보며 이어 걷는다", () => {
    const { a, b, run } = pair();
    a.stage.link();
    run(1.5);
    expect(b.hud?.isLinked).toBe(false);
    movingMs = 450;
    const toward = a.me.x < 1000 ? 1 : -1;
    const from = a.me.x;
    let stood = 0;
    let turned = Infinity;
    a.stage.steer(toward, 0);
    // 처음 한 번은 간격을 모르는 채로 걷는다.
    run(1);
    run(3, () => {
      if (!b.mate.isWalking) stood += 1;
      turned = Math.min(turned, b.mate.pose.turn * toward);
    });
    a.stage.steer(0, 0);
    expect(Math.abs(a.me.x - from)).toBeGreaterThan(500);
    expect(stood).toBe(0);
    expect(turned).toBeGreaterThan(0.7);
    run(3);
    expect(Math.abs(b.mate.x - a.me.x)).toBeLessThan(4);
  });
});

describe("혼자 노는 상대와 손잡고 걷기", () => {
  it("멀어지면 손이 닿는 거리에서 따라오고, 다가가면 지나치지 않고 앞서 걷는다", () => {
    const screen = open("partnerHome", true);
    const run = (seconds: number, each?: () => void) => {
      for (let i = 0; i < seconds * 60; i += 1) {
        step();
        each?.();
      }
    };
    run(14);
    for (let n = 0; n < 60 && apartOn(screen) > 150; n += 1) {
      screen.stage.steer(Math.sign(screen.mate.x - screen.me.x), 0);
      run(0.1);
    }
    screen.stage.steer(0, 0);
    run(1);
    screen.stage.link();
    run(3);
    expect(screen.hud?.isLinked).toBe(true);
    const gap = gapOn(screen);
    expect(Math.abs(apartOn(screen) - gap)).toBeLessThan(gap * 0.12);
    const side = Math.sign(screen.mate.x - screen.me.x);
    for (const dir of [-side, side]) {
      const seen = [Infinity, 0];
      screen.stage.steer(dir, 0);
      run(1.2, () => {
        seen[0] = Math.min(seen[0]!, apartOn(screen));
        seen[1] = Math.max(seen[1]!, apartOn(screen));
      });
      screen.stage.steer(0, 0);
      run(3);
      expect(seen[0], `${dir}`).toBeGreaterThan(gap * 0.75);
      // 발을 떼는 순간 벌어지는 폭은 상대가 서 있던 자리에 따라 1.19배에서 1.26배까지 나온다.
      expect(seen[1], `${dir}`).toBeLessThan(gap * 1.3);
      expect(Math.abs(apartOn(screen) - gap), `${dir}`).toBeLessThan(gap * 0.12);
      expect(Math.sign(screen.mate.x - screen.me.x)).toBe(side);
    }
  });

  it("앉아 있던 상대도 손을 잡으면 일어나서 옆으로 온다", () => {
    const screen = open("partnerHome", true);
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i += 1) step();
    };
    run(2);
    screen.mate.moveTo(screen.me.x - 130, screen.me.ground, -9);
    screen.mate.begin("sit", 30);
    run(0.5);
    screen.stage.link();
    run(3);
    expect(screen.hud?.isLinked).toBe(true);
    expect(Math.abs(apartOn(screen) - gapOn(screen))).toBeLessThan(gapOn(screen) * 0.12);
  });
});

describe("상대 캐릭터와 혼자 하는 미니게임", () => {
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      step();
      each?.();
    }
  };
  /** 얼굴을 가리지 않게 옆으로 떨어져 나란히 서 있는지 */
  const expectBeside = ({ me, mate }: IScreen) => {
    const scale = me.place.scale ?? 1;
    expect(Math.abs(me.x - mate.x) / scale).toBeGreaterThan(56);
    expect(Math.abs(me.x - mate.x) / scale).toBeLessThan(100);
    expect(Math.abs(me.ground - mate.ground)).toBeLessThan(50);
  };

  it("판을 펴면 집 안을 돌아다니던 상대 캐릭터가 옆에 와서 서 있고, 결과에 반응한다", () => {
    const screen = open("partnerHome", true);
    run(20);
    screen.stage.setPlaymate(true);
    run(6);
    const at = { x: screen.mate.x, ground: screen.mate.ground };
    expectBeside(screen);
    run(40, () => {
      expect(Math.abs(screen.mate.x - at.x)).toBeLessThan(6);
      expect(screen.mate.isSeated).toBe(false);
    });
    screen.stage.react("mate", "sulk");
    expect(screen.mate.act).toBe("sulk");
  });

  it("폴짝은 상대가 곁에 있을 때만 그쪽 팔을 접고, 뛰는 도중에 멀어져도 바꾸지 않는다", () => {
    const screen = open("market", true);
    const { stage, me } = screen;
    /** 뛰는 동안 두 손이 몸 가운데에서 왼쪽과 오른쪽으로 가장 멀리 나간 거리 */
    const reachOf = (each = () => {}) => {
      const far = [0, 0];
      run(0.8, () => {
        each();
        [false, true].forEach((isRight, i) => (far[i] = Math.max(far[i]!, Math.abs(palmOf(me.pose, isRight).x - 100))));
      });
      return far as [number, number];
    };
    run(4);
    stage.emote("hop");
    for (const far of reachOf()) expect(far).toBeGreaterThan(50);

    stage.setPlaymate(true);
    run(10);
    expectBeside(screen);
    stage.emote("hop");
    const isRight = screen.mate.x > me.x;
    const [left, right] = reachOf(() => screen.mate.moveTo(screen.mate.x + (isRight ? 8 : -8), screen.mate.ground));
    expect(isRight ? right : left).toBeLessThan(40);
    expect(isRight ? left : right).toBeGreaterThan(50);
  });

  it("들어오면서 이어서 하면 다른 장소에서도 옆에 있고, 떠나면 제집으로 돌아가 있다", () => {
    const screen = open("myHome", true);
    screen.stage.setPlaymate(true);
    run(14);
    expectBeside(screen);
    screen.stage.react("mate", "cheer");
    expect(screen.mate.act).toBe("cheer");

    screen.stage.setPlaymate(false);
    screen.stage.travel("market");
    run(8);
    screen.stage.react("mate", "hop");
    expect(screen.mate.act).not.toBe("hop");
    screen.stage.travel("partnerHome");
    run(8);
    screen.stage.react("mate", "hop");
    expect(screen.mate.act).toBe("hop");
  });

  it("하는 사이에 진짜 상대가 들어오면 상대가 있는 자리를 따라가고, 나가면 다시 옆에 온다", () => {
    const screen = open("partnerHome", true);
    run(14);
    screen.stage.setPlaymate(true);
    run(5);
    screen.stage.remote({ v: "market", x: 400, g: 700 });
    expect(screen.stage.isMateLive).toBe(true);
    run(3);
    screen.stage.remote(null);
    run(6);
    expect(screen.stage.isMateLive).toBe(false);
    expectBeside(screen);
  });
});

describe("나란히 앉기", () => {
  const bench = OUTDOORS.park.seats.find(({ id }) => id === "bench")!;
  const LOOKS: [ICharacterSpec, ICharacterSpec] = [{ ...SLIM, height: 158 }, { ...SLIM, height: 178 }];
  const goSit = ({ stage, me }: IScreen, run: (seconds: number) => void, seat = bench) => {
    for (let waited = 0; waited < 20 && distanceOf(me, seat) > 50; waited += 0.1) {
      const [x, y] = [seat.x - me.x, seat.ground - me.ground];
      const far = Math.hypot(x, y);
      stage.steer(x / far, y / far);
      run(0.1);
    }
    stage.steer(0, 0);
    run(0.5);
    stage.act();
    run(3);
    expect(me.isSeated).toBe(true);
  };
  /** 둘이 차례로 벤치에 앉고, rest초를 더 보낸다 */
  const sitTogether = (looks = LOOKS, rest = 7, delay = 100) => {
    const pair = join(delay, looks, "park");
    pair.run(6);
    goSit(pair.a, pair.run);
    goSit(pair.b, pair.run);
    pair.run(rest);
    return pair;
  };
  /** 나란히 앉은 채로 seconds초를 건너뛴다. 앉아서 하는 것은 앉은 지 지난 시간만 보고 정해서, 그 뒤는 내내 돌린 것과 같다 */
  const skip = (seconds: number) => void (now += seconds * 1000);
  const headPoint = (actor: TActor, x: number, y: number) => {
    const out = { x: 0, y: 0 };
    warpOf("mouth", figureOf(SLIM), actor.pose, actor.place)(x, y, out);
    return out;
  };
  const HEIGHTS = [[158, 172], [172, 158], [200, 140], [140, 200], [165, 165]] as const;
  const looksOf = ([mine, theirs]: readonly [number, number]): [ICharacterSpec, ICharacterSpec] => [{ ...SLIM, height: mine }, { ...SLIM, height: theirs }];

  it.each(HEIGHTS)("키가 %i와 %i여도 앉은 채로 뽀뽀하는 입술은 볼에, 쓰다듬는 손은 머리에 닿는다", (...heights) => {
    const { a, run } = sitTogether(looksOf(heights));
    const { me, mate } = a;
    const side = Math.sign(mate.place.x - me.place.x);
    const from = (at: { x: number; y: number }) => {
      const head = headPoint(mate, 100, HEAD_CENTER[1]);
      return { inward: ((head.x - at.x) * side) / mate.place.scale, down: (at.y - head.y) / mate.place.scale };
    };
    a.stage.duo("kiss");
    run(SEAT_TOUCH.kiss + 0.04);
    const lips = from(headPoint(me, 100, MOUTH_Y));
    expect(lips.inward).toBeGreaterThan(M.a * 0.6);
    expect(lips.inward).toBeLessThan(M.a * 1.05);
    expect(Math.abs(lips.down)).toBeLessThan(M.h * 0.3);
    run(SEAT_ACTS.kiss.seconds);
    a.stage.duo("stroke");
    run(SEAT_TOUCH.stroke + 0.3);
    const palm = palmOf(me.pose, side > 0);
    const hand = from(toStage(me.place, palm.x, palm.y));
    expect(Math.abs(hand.inward)).toBeLessThan(M.a * 0.6);
    expect(hand.down).toBeLessThan(-5);
    expect(hand.down).toBeGreaterThan(-M.h * 0.65);
  });

  it.each(SEAT_DUOS)("붙어 앉아 %s를 누르면 두 화면에서 앉은 채로 하고, 소리와 진동은 닿을 때 난다", name => {
    const { a, b, run } = sitTogether();
    const everyone = [a.me, a.mate, b.me, b.mate];
    for (const screen of [a, b]) screen.haptics.length = 0;
    const play = vi.spyOn(petSound, "play");
    a.stage.duo(name);
    run(SEAT_TOUCH[name] - 0.1);
    expect(play).not.toHaveBeenCalled();
    expect(a.haptics).toEqual([]);
    expect(a.cares).toHaveLength(1);
    run(0.5);
    for (const { haptics } of [a, b]) expect(haptics.length).toBeGreaterThan(0);
    expect(play.mock.calls.length).toBeGreaterThan(0);
    for (const actor of everyone) expect(actor.isSeated).toBe(true);
    expect(a.me.pose.turn).not.toBeCloseTo(0, 1);
    expect(b.mate.pose.turn).toBeCloseTo(a.me.pose.turn, 0);
    play.mockRestore();
    run(8);
    for (const actor of everyone) {
      expect(actor.isSeated).toBe(true);
      expect(Math.abs(actor.pose.headTurn)).toBeLessThan(0.02);
      expect(actor.pose.isClasping).toBe(false);
    }
    expect(Math.abs(a.me.place.x - a.mate.place.x)).toBeLessThan(36);
    expect([a.cares.length, b.cares.length]).toEqual([1, 0]);
  });

  it("상대가 앉은 것을 아직 모르면 일어서서 안고, 다시 앉은 소식이 오면 도로 앉는다", () => {
    const { a, b, run } = sitTogether();
    const seated = a.stage.state();
    b.stage.remote({ v: seated.v, x: seated.x, g: seated.g });
    run(0.3);
    b.stage.remote(seated, [{ k: "duo", a: "embrace", n: 0 }]);
    for (let waited = 0; b.me.act !== "embrace" && waited < 3; waited += 0.1) run(0.1);
    expect([b.me.act, b.me.isSeated]).toEqual(["embrace", false]);
    run(0.6);
    expect(a.me.isSeated).toBe(true);
    expect(a.mate.isSeated).toBe(false);
    run(7);
    expect(b.mate.isSeated).toBe(true);
    expect(b.me.isSeated).toBe(false);
  });

  it("안고 있다가 한 사람이 일어나면 두 화면에서 바로 풀고 자세를 남기지 않는다", () => {
    const { a, b, run } = sitTogether();
    a.stage.duo("embrace");
    run(1.4);
    expect(a.mate.pose.isClasping).toBe(true);
    b.stage.steer(1, 0);
    run(0.1);
    b.stage.steer(0, 0);
    run(1.5);
    for (const actor of [a.me, a.mate, b.me, b.mate]) expect(actor.pose.isClasping).toBe(false);
    expect([a.me.isSeated, b.me.isSeated]).toEqual([true, false]);
    for (const actor of [a.mate, b.me]) for (const key of ["headTurn", "bow", "tilt"] as const) expect(Math.abs(actor.pose[key]), key).toBeLessThan(0.35);
  });

  it("안고 있다가 장소를 옮기면 앉은 동작이 따라가지 않는다", () => {
    const { a, b, run } = sitTogether();
    a.stage.duo("embrace");
    run(1);
    a.stage.travel("market");
    run(4);
    expect(a.me.isSeated).toBe(false);
    for (const actor of [a.me, b.me]) expect(actor.pose.isClasping).toBe(false);
    expect(b.me.isSeated).toBe(true);
  });

  it("둘이 같은 때에 다른 것을 누르면 두 화면이 한 가지로 맞춘다", () => {
    const { a, b, run } = sitTogether();
    a.stage.duo("stroke");
    b.stage.duo("embrace");
    run(1.4);
    // givesWay가 아닌 b가 건 것을 한다.
    for (const actor of [a.me, a.mate, b.me, b.mate]) expect([actor.isSeated, actor.pose.isClasping]).toEqual([true, true]);
  });

  /** 쓰다듬는 동안 프레임마다 손이 상대의 얼굴에서 놓인 자리. 상대의 배율로 나눈 값이고 x는 내 쪽이 양수다 */
  const strokeWith = (heights: readonly [number, number], isRaining: boolean) => {
    // 비가 오면 b가 우산을 든다.
    const { a, b, run } = sitTogether(looksOf(isRaining ? [heights[1], heights[0]] : heights));
    const lead = isRaining ? b : a;
    if (isRaining) for (const screen of [a, b]) screen.rain();
    if (isRaining) run(3);
    const { me, mate } = lead;
    const side = Math.sign(mate.place.x - me.place.x);
    const frames: { t: number; inward: number; down: number; isFront: boolean; arm: number }[] = [];
    lead.stage.duo("stroke");
    run(SEAT_ACTS.stroke.seconds, () => {
      const isRight = isRaining ? side < 0 : side > 0;
      const palm = palmOf(me.pose, isRight);
      const hand = toStage(me.place, palm.x, palm.y);
      const face = headPoint(mate, 100, MOUTH_Y - 6);
      frames.push({ t: (frames.length + 1) / 60, inward: ((face.x - hand.x) * side) / mate.place.scale, down: (hand.y - face.y) / mate.place.scale, isFront: me.front > mate.front, arm: isRight ? me.pose.armR : me.pose.armL });
    });
    return { lead, side, frames };
  };
  it("작은 쪽이 우산을 들고 나란히 앉아 있으면 기대기가 끝난 뒤 두 화면에서 모두 상대의 뒤로 간다", () => {
    // 비가 오면 b가 우산을 든다.
    const { a, b, run } = sitTogether(looksOf([200, 140]));
    for (const screen of [a, b]) screen.rain();
    run(3);
    const isHolderFront = () => [b.me.front > b.mate.front, a.mate.front > a.me.front];
    expect(isHolderFront()).toEqual([true, true]);
    run(12);
    expect([b.me.shelter, a.mate.shelter]).not.toContain(0);
    expect(isHolderFront()).toEqual([false, false]);
  });

  it.each(HEIGHTS)("키가 %i와 %i여도 쓰다듬고 거두는 손이 상대의 눈과 입 앞을 지나지 않는다", (...heights) => {
    const { frames } = strokeWith(heights, false);
    for (const { t, inward, down } of frames.filter(each => each.t > SEAT_TOUCH.stroke)) expect(Math.abs(inward) > M.a * 0.85 || down < -M.h * 0.28 || down > M.h * 0.3, `${t.toFixed(2)}초 ${inward.toFixed(1)}, ${down.toFixed(1)}`).toBe(true);
  });

  it.each(HEIGHTS)("키가 %i와 %i여도 우산을 들고 쓰다듬으면 우산대가 상대의 얼굴 뒤로 가고, 팔꿈치가 뒤집히지 않는다", (...heights) => {
    const { lead, side, frames } = strokeWith(heights, true);
    expect(lead.me.shelter).toBe(side);
    const held = frames.filter(({ t }) => t > 0.4 && t < 3);
    expect(held.every(({ isFront }) => !isFront)).toBe(true);
    for (const [i, { arm, inward, down }] of held.slice(1).entries()) {
      const was = held[i]!;
      expect(Math.hypot(inward - was.inward, down - was.down)).toBeLessThan(7);
      if (was.t > SEAT_TOUCH.stroke && was.t < 2.3) expect(Math.abs(arm - was.arm)).toBeLessThan(0.1);
    }
  });

  it("들고 있던 것은 앉은 채로 쓰다듬는 동안 넣어 둬서 손이 머리까지 간다", () => {
    const looks = LOOKS.map(look => ({ ...look, left: ["balloon", "#e66"], right: ["balloon", "#e66"] })) as unknown as [ICharacterSpec, ICharacterSpec];
    const { a, run } = sitTogether(looks);
    a.stage.duo("stroke");
    run(SEAT_TOUCH.stroke + 0.3);
    const isRight = a.mate.place.x > a.me.place.x;
    expect(palmOf(a.me.pose, isRight).y).toBeLessThan(M.ys);
    run(5);
    expect(palmOf(a.me.pose, isRight).y).toBeGreaterThan(M.ys);
  });

  it("움직임을 줄이면 닿은 모습으로 머물렀다가 돌아오고, 소리와 진동은 그대로 난다", () => {
    const screen = open("park", false, LOOKS, DEFAULT_HOME, true);
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i += 1) step();
    };
    run(2);
    goSit(screen, run);
    const slot = screen.stage.state().slot === 0 ? 1 : 0;
    screen.stage.remote({ v: "park", x: bench.x + bench.slots[slot]!, g: bench.ground, s: bench.id, slot });
    run(3);
    screen.haptics.length = 0;
    screen.stage.duo("embrace");
    run(SEAT_TOUCH.embrace + 0.5);
    const held = { ...screen.me.pose };
    expect(held.isClasping).toBe(true);
    expect(screen.haptics).toEqual(["medium"]);
    run(0.5);
    expect(screen.me.pose.turn).toBeCloseTo(held.turn, 1);
    run(3);
    expect([screen.me.isSeated, screen.me.pose.isClasping]).toEqual([true, false]);
  });

  it("인사와 하트는 앉은 채로 하고, 폴짝은 일어서서 한다", () => {
    const { a, b, run } = sitTogether();
    for (const name of SEAT_EMOTES) {
      const isLeft = a.me.place.x < a.mate.place.x;
      a.stage.emote(name);
      run(1.1);
      expect([a.me.isSeated, b.mate.isSeated], name).toEqual([true, true]);
      for (const actor of [a.me, b.mate]) expect(palmOf(actor.pose, !isLeft).y, name).toBeLessThan(M.yw - 10);
      run(3);
    }
    a.stage.emote("hop");
    run(0.4);
    expect([a.me.isSeated, b.mate.isSeated]).toEqual([false, false]);
  });

  it.each([...SEAT_DUOS, ...SEAT_EMOTES])("앉은 채로 %s를 하는 동안 손이 한 프레임에 튀지 않는다", name => {
    const { a, run } = sitTogether();
    const handsOf = () => [a.me, a.mate].flatMap(actor => [palmOf(actor.pose, false), palmOf(actor.pose, true)]);
    let was = handsOf();
    let fastest = 0;
    if (isSeatDuo(name)) a.stage.duo(name);
    else a.stage.emote(name);
    run(4.5, () => {
      const at = handsOf();
      fastest = Math.max(fastest, ...at.map((hand, i) => Math.hypot(hand.x - was[i]!.x, hand.y - was[i]!.y)));
      was = at;
    });
    expect(fastest).toBeLessThan(9);
  });

  const POSED = ["turn", "yaw", "pitch", "tilt", "headX", "headY", "bend", "bow"] as const;

  it.each([0, 1, 2, 3, 4, 5])("소식이 늦게 와도 두 화면에서 같은 모습으로 다가앉아 기댄다: %i번째 모습", i => {
    const { a, b, run } = sitTogether(LOOKS, 0, 160);
    expect(Math.abs(a.me.x - a.mate.x)).toBeCloseTo(48, 0);
    run(8);
    skip(9 * i);
    run(9);
    // 바뀌는 동안에는 소식이 늦은 만큼 어긋나서, 머문 모습끼리 견준다.
    for (const [own, seen] of [[a.me, b.mate], [b.me, a.mate]] as const) {
      for (const key of POSED) expect(Math.abs(own.pose[key] - seen.pose[key]), key).toBeLessThan(key === "bow" || key === "headX" || key === "headY" ? 2.5 : 0.25);
    }
    expect([a.me.front > 0, a.mate.front > 0]).toEqual([b.mate.front > 0, b.me.front > 0]);
    expect(a.me.front).toBeGreaterThan(0);
    for (const { me, mate } of [a, b]) expect(Math.abs(me.place.x - mate.place.x)).toBeLessThan(36);
  });

  it("일어나는 사람은 다가앉은 자리에서 옆으로 튀지 않고 일어나고, 남은 사람은 그대로 앉아 있다", () => {
    const { a, b, run } = sitTogether(LOOKS, 12);
    let was = [a.me.place.x, b.mate.place.x];
    let jolt = 0;
    a.stage.act();
    run(1.5, () => {
      const at = [a.me.place.x, b.mate.place.x];
      jolt = Math.max(jolt, ...at.map((x, i) => Math.abs(x - was[i]!)));
      was = at;
    });
    expect(a.me.isSeated).toBe(false);
    expect(jolt).toBeLessThan(4);
    expect(b.me.isSeated).toBe(true);
    const stay = b.me.place.x;
    run(4);
    expect(Math.abs(b.me.place.x - stay)).toBeLessThan(1.5);
  });

  it.each([0, 20, 40])("가만히 기대앉은 동안에는 그리는 횟수를 줄인다: %i초 뒤부터", from => {
    const { a, run } = sitTogether(LOOKS, 8);
    skip(from);
    run(0.5);
    // 무대는 그릴 때마다 캐릭터를 한 번씩 움직인다.
    const drawn = vi.spyOn(a.me, "update");
    run(20);
    expect(drawn.mock.calls.length / 20).toBeLessThan(40);
  });

  it("혼자 노는 상대는 내 옆자리에 와서 앉고, 내가 일어나면 같이 일어난다", () => {
    const home = { ...DEFAULT_HOME, furniture: ["sofa"] };
    const sofa = homeSeatsOf(home).find(({ id }) => id === "sofa")!;
    const screen = open("partnerHome", true, LOOKS, home);
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i += 1) step();
    };
    run(10);
    goSit(screen, run, sofa);
    for (let waited = 0; !screen.mate.isSeated && waited < 60; waited += 1) run(1);
    run(8);
    expect(screen.mate.isSeated).toBe(true);
    expect(Math.abs(screen.me.x - screen.mate.x)).toBeCloseTo(Math.abs(sofa.slots[0]! - sofa.slots[1]!), 0);
    expect(screen.me.front).toBeGreaterThan(0);
    // 나란히 앉은 채로 판을 펴면 옆에 와서 서려고 일어나지 않는다.
    screen.stage.setPlaymate(true);
    run(4);
    expect(screen.mate.isSeated).toBe(true);
    screen.stage.setPlaymate(false);
    run(1);
    screen.stage.act();
    run(1.5);
    expect([screen.me.isSeated, screen.mate.isSeated]).toEqual([false, false]);
  });

  const ORDERS: [string, [ICharacterSpec, ICharacterSpec]][] = [["처음 키", LOOKS], ["키를 맞바꿨을 때", [LOOKS[1], LOOKS[0]]]];
  it.each(ORDERS.flatMap(([name, looks]) => [0, 22, 44, 66, 88].map(from => [name, from, looks] as const)))("모습을 바꾸는 동안 손이 한 프레임에 튀지 않는다: %s, %i초 뒤부터", (_, from, looks) => {
    const { a, run } = sitTogether(looks, 0);
    if (from > 0) {
      // 건너뛴 모습으로 옮겨 가는 동안은 재지 않고, 그만큼 앞에서부터 돌린다.
      skip(from - 2);
      run(2);
    }
    const handsOf = ({ me, mate }: IScreen) => [me, mate].flatMap(actor => [palmOf(actor.pose, false), palmOf(actor.pose, true)]);
    let was = handsOf(a);
    let fastest = 0;
    run(22, () => {
      const at = handsOf(a);
      // 30번 그리는 동안의 한 프레임이라 60번 그릴 때보다 두 배를 간다.
      fastest = Math.max(fastest, ...at.map((hand, i) => Math.hypot(hand.x - was[i]!.x, hand.y - was[i]!.y)));
      was = at;
    });
    expect(fastest).toBeLessThan(9);
  });
});
