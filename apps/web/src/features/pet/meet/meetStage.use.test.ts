import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";
import { venueOf } from "./venues";

let frames: ((now: number) => void)[] = [];
let now = 0;

const run = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

beforeEach(() => {
  frames = [];
  now = 0;
  stubPage();
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

it("모닥불을 피운 것과 끈 것을 가려서 알린다", () => {
  const onUse = vi.fn();
  let verb: string | undefined;
  const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
  const stage = createMeetStage(stubCanvas(), { onHud: hud => (verb = hud.verb), onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse, onMateFind() {}, onWrite() {} }, "camp", false, false);
  const weather = { kind: "clear", night: false } as const;
  stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
  run(3);
  const fire = venueOf("camp", homes).toys.find(({ id }) => id === "fire")!;
  for (let i = 0; i < 900 && verb !== fire.verb; i++) {
    const { x, g } = stage.state();
    stage.steer(Math.sign(fire.x - x), Math.sign(fire.ground - g) * 0.4);
    run(1 / 60);
  }
  stage.steer(0, 0);
  // 피우고, 쬐다가 끈다.
  for (let i = 0; i < 2; i++) {
    stage.act();
    run(2.5);
  }
  expect(onUse.mock.calls.map(([venue, toy, , isUndo]) => [venue, toy, isUndo])).toEqual([
    ["camp", "fire", false],
    ["camp", "fire", true],
  ]);
});

it("이미 피워 둔 모닥불로 가라고 하면 곁에 서기만 하고 끄지 않는다", () => {
  const onUse = vi.fn();
  const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
  const stage = createMeetStage(stubCanvas(), { onHud() {}, onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse, onMateFind() {}, onWrite() {} }, "camp", false, false);
  const weather = { kind: "clear", night: false } as const;
  stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
  const fire = venueOf("camp", homes).toys.find(({ id }) => id === "fire")!;
  const farOf = () => Math.abs(stage.state().x - fire.x);
  run(14);
  stage.guideTo(["fire"]);
  run(14);
  expect(onUse).toHaveBeenCalledTimes(1);
  stage.act();
  run(1);
  stage.steer(-1, 0);
  run(3);
  stage.steer(0, 0);
  expect(farOf()).toBeGreaterThan(fire.reach);
  stage.guideTo(["fire"]);
  run(8);
  expect(farOf()).toBeLessThanOrEqual(fire.reach);
  expect(onUse).toHaveBeenCalledTimes(1);
});
