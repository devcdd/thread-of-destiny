import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { TActor } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import type { IMeetFrame } from "./meetPainter";
import { createMeetStage } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";

const made = vi.hoisted(() => ({ actors: [] as unknown[], sketched: [] as unknown[] }));
vi.mock("@/features/pet/actor", async original => {
  const real = await original<typeof import("@/features/pet/actor")>();
  return {
    ...real,
    createActor: (...args: Parameters<typeof real.createActor>) => {
      const actor = real.createActor(...args);
      made.actors.push(actor);
      return actor;
    },
  };
});
vi.mock("@/features/pet/portrait", async original => ({
  ...(await original<typeof import("@/features/pet/portrait")>()),
  sketchPortrait: (_: unknown, spec: ICharacterSpec) => made.sketched.push(spec),
}));

// 얼굴만 보면 되는데 배경까지 찍으면 CI의 시간 제한에 가까워진다.
vi.mock("./meetPainter", async original => {
  const real = await original<typeof import("./meetPainter")>();
  return {
    ...real,
    createMeetPainter: (...args: Parameters<typeof real.createMeetPainter>) => {
      const painter = real.createMeetPainter(...args);
      const bare = { drawBack() {}, drawables: () => [], drawFront() {}, drawLights() {} };
      return { ...painter, draw: (frame: IMeetFrame) => painter.draw({ ...frame, scene: { ...frame.scene, ...bare } }) };
    },
  };
});

let frames: ((now: number) => void)[] = [];
let now = 0;
const run = (seconds: number, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
    each();
  }
};

beforeEach(() => {
  frames = [];
  now = 0;
  made.actors = [];
  made.sketched = [];
  stubPage();
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  for (const name of ["Path2D", "DOMMatrix"])
    vi.stubGlobal(name, function () {
      return stubCanvas().getContext("2d");
    });
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

it("화면 밖의 상대를 가리키는 얼굴은 상대가 멀어지며 걸어도 앞모습이고, 프레임마다 다시 그리지 않는다", () => {
  const stage = createMeetStage(stubCanvas(), { onHud() {}, onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse() {}, onMateFind() {}, onWrite() {} }, "river", false, false);
  const weather = { kind: "clear", night: false } as const;
  stage.set({
    me: sanitizeCharacter(undefined),
    mate: sanitizeCharacter(undefined),
    names: { me: "나", mate: "상대" },
    givesWay: false,
    homes: { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM },
    weather: { mine: weather, partner: weather },
    isLoaded: true,
  } as never);
  stage.resize(390, 844);
  run(2);
  const mate = made.actors[1] as TActor;
  const me = stage.state();
  const far = me.x + 900;
  stage.remote({ ...me, x: far, g: me.g + 60 }, []);
  run(1);
  let wasBack = false;
  stage.remote({ ...me, x: far, g: me.g - 120 }, []);
  run(1.2, () => (wasBack ||= mate.isBack));

  expect(wasBack).toBe(true);
  expect(made.sketched.length).toBeGreaterThan(0);
  expect((made.sketched as ICharacterSpec[]).some(spec => spec.isBack)).toBe(false);
  expect(made.sketched.length).toBeLessThan(5);
});
