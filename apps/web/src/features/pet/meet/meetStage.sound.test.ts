import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { petSound } from "@/features/pet/sound/player";
import { createMeetStage, type IMeetState } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";

let frames: ((now: number) => void)[] = [];
let now = 0;
const play = vi.spyOn(petSound, "play").mockImplementation(() => undefined);

const run = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};
/** 지난번에 물어본 뒤로 난 소리 */
const heard = () => play.mock.calls.splice(0).map(([sound]) => sound);

const MATE_IN_PARK: IMeetState = { v: "park", x: 1800, g: 740 };

const enter = () => {
  const weather = { kind: "clear", night: false } as const;
  const stage = createMeetStage(stubCanvas(), { onHud() {}, onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse() {}, onWrite() {}, onMateFind() {} }, "park", false, false);
  stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes: { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM }, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
  return stage;
};

beforeEach(() => {
  frames = [];
  now = 0;
  play.mockClear();
  stubPage();
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

it("상대가 내가 있는 장소에 오고 갈 때만 소리를 낸다", () => {
  const stage = enter();
  run(5);
  stage.remote({ v: "beach", x: 300, g: 740 });
  expect(heard()).toEqual([]);
  stage.remote(MATE_IN_PARK);
  expect(heard()).toEqual(["arrive"]);
  stage.remote({ ...MATE_IN_PARK, x: 1700 });
  expect(heard()).toEqual([]);
  stage.remote({ v: "beach", x: 300, g: 740 });
  expect(heard()).toEqual(["leave"]);
  stage.remote(MATE_IN_PARK);
  stage.remote(null);
  expect(heard()).toEqual(["arrive", "leave"]);
});

it("내가 들어설 때 이미 와 있던 상대에게는 내지 않는다", () => {
  const stage = enter();
  stage.remote(MATE_IN_PARK);
  run(5);
  stage.remote(MATE_IN_PARK);
  expect(heard()).toEqual([]);
  stage.travel("beach");
  run(5);
  stage.travel("park");
  stage.remote({ ...MATE_IN_PARK, x: 1700 });
  run(5);
  expect(heard()).toEqual(["depart", "depart"]);
});

it("말풍선은 누가 말했든 나고, 상대가 쓴 놀 것과 찬 공은 조용하다", () => {
  const stage = enter();
  run(5);
  stage.remote(MATE_IN_PARK);
  heard();
  stage.say("안녕");
  stage.remote(MATE_IN_PARK, [{ k: "say", t: "응" }]);
  expect(play.mock.calls.map(([sound, , options]) => [sound, options?.loudness])).toEqual([["speak", 1], ["speak", 0.7]]);
  heard();
  stage.remote(MATE_IN_PARK, [{ k: "toy", id: "pond", v: 10 }, { k: "ball", x: 840, g: 690, vx: 200, vg: 0, vz: 300 }]);
  expect(heard()).toEqual([]);
});
