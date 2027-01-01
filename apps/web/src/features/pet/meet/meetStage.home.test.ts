import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { TActor } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { furnishedOf } from "@/features/pet/room/homePlan";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";

const made = vi.hoisted(() => ({ actors: [] as unknown[] }));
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

let frames: ((now: number) => void)[] = [];
let now = 0;

const run = (seconds: number, until = () => false) => {
  for (let i = 0; i < seconds * 60 && !until(); i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

beforeEach(() => {
  frames = [];
  now = 0;
  made.actors = [];
  stubPage();
  let seed = 7;
  vi.spyOn(Math, "random").mockImplementation(() => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646));
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const visit = () => {
  const stage = createMeetStage(stubCanvas(), { onHud() {}, onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse() {}, onMateFind() {}, onWrite() {} }, "partnerHome", false, false);
  const mate = made.actors[1] as TActor;
  const show = (furniture: string[], night = false) => {
    const weather = { kind: "clear", night } as const;
    const homes = { mine: DEFAULT_HOME, partner: furnishedOf({ ...DEFAULT_HOME, furniture }, null), ours: EMPTY_ROOM };
    stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
  };
  return { mate, show };
};

it("혼자 지내던 상대가 앉아 있던 소파가 치워지면 바로 일어난다", () => {
  const { mate, show } = visit();
  show(["sofa"]);
  run(900, () => mate.isSeated && !!mate.show && mate.lift > 2);
  expect(mate.isSeated && !!mate.show).toBe(true);
  show([]);
  run(1);
  expect(mate.isSeated).toBe(false);
});

it("혼자 지내던 상대가 손에 든 것은 낮밤이 바뀌어 방을 새로 그리면 내려놓는다", () => {
  const { mate, show } = visit();
  show(["cat"]);
  run(300, () => mate.act === "perform");
  expect(mate.act).toBe("perform");
  show(["cat"], true);
  expect(mate.act).not.toBe("perform");
});

it("혼자 지내던 상대가 앉는 중에 소파가 치워지면 빈자리에 앉지 않고 도로 선다", () => {
  const { mate, show } = visit();
  show(["sofa"]);
  run(900, () => mate.lift > 1 && !mate.isSeated && !mate.act);
  expect(mate.lift).toBeGreaterThan(1);
  show([]);
  run(1);
  expect(mate.isSeated).toBe(false);
  expect(mate.lift).toBeCloseTo(0);
});
