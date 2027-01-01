import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";

let frames: ((now: number) => void)[] = [];
let now = 0;

/** seconds만큼 화면을 돌린다 */
const run = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

const create = (canvas = stubCanvas()) =>
  createMeetStage(canvas, { onHud() {}, onSend() {}, onFlush() {}, onCare() {}, onHaptic() {}, onUse() {}, onMateFind() {}, onWrite() {} }, "market", false, false);

const enter = () => {
  const stage = create();
  const weather = { kind: "clear", night: false } as const;
  stage.set({
    me: sanitizeCharacter(undefined),
    mate: undefined,
    names: { me: "나", mate: "상대" },
    givesWay: false,
    homes: { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM },
    weather: { mine: weather, partner: weather },
    isLoaded: true,
  } as never);
  // 들어올 때 닫혀 있던 화면이 다 열릴 때까지 기다린다.
  run(12);
  return stage;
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

describe("createMeetStage의 조이스틱", () => {
  it("민 채로 인사하면 인사하는 동안 섰다가 밀고 있던 쪽으로 마저 걷는다", () => {
    const stage = enter();
    stage.steer(1, 0);
    run(0.5);
    const stopped = stage.state().x;
    stage.emote("wave");
    run(0.3);
    expect(stage.state().x - stopped).toBeLessThan(5);
    run(4);
    expect(stage.state().x - stopped).toBeGreaterThan(100);
  });

  it("인사하는 동안 손을 떼면 인사가 끝나도 걷지 않는다", () => {
    const stage = enter();
    stage.steer(1, 0);
    run(0.5);
    stage.emote("wave");
    run(0.3);
    const stopped = stage.state().x;
    stage.steer(0, 0);
    run(4);
    expect(Math.abs(stage.state().x - stopped)).toBeLessThan(5);
  });
});

/** 들어가서 크기까지 정한 무대. 크기를 정할 때 풍경을 통째로 구워서 오래 걸리니 beforeEach에서 부른다 */
const enterSized = () => {
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  for (const name of ["Path2D", "DOMMatrix"])
    vi.stubGlobal(name, function () {
      return stubCanvas().getContext("2d");
    });
  const stage = enter();
  stage.resize(390, 844);
  return stage;
};

describe("createMeetStage의 누르기", () => {
  let stage: ReturnType<typeof enter>;
  beforeEach(() => void (stage = enterSized()));

  it("하늘을 누르면 그 아래의 가장 먼 바닥으로 걷는다", () => {
    run(0.1);
    const from = stage.state();
    stage.tap(40, 2);
    run(1.5);
    expect(stage.state().x).toBeLessThan(from.x - 20);
    expect(stage.state().g).toBeLessThan(from.g - 40);
  });
});

describe("createMeetStage의 사진 찍기", () => {
  const finder = { left: 12, top: 120, width: 366, height: 488, isNear: true };
  let stage: ReturnType<typeof enter>;
  beforeEach(() => void (stage = enterSized()));

  it("네모 안만 비율을 지켜 담고, 긴 변을 줄인다", async () => {
    stage.setFinder(finder);
    const snapped = stage.snap(244);
    run(1);
    const image = await snapped;
    expect([image?.width, image?.height]).toEqual([183, 244]);
  });

  it("네모가 없거나 멈춰 있으면 찍지 않는다", async () => {
    expect(await stage.snap(1280)).toBeUndefined();
    stage.setFinder(finder);
    stage.setPaused(true);
    expect(await stage.snap(1280)).toBeUndefined();
  });

  it("찍는 사이에 화면을 나가면 기다리지 않고 끝난다", async () => {
    stage.setFinder(finder);
    const snapped = stage.snap(1280);
    stage.setFinder(undefined);
    expect(await snapped).toBeUndefined();
  });
});

describe("createMeetStage의 메모리", () => {
  it("만나기에서 나가면 화면 canvas를 비운다", () => {
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    const canvas = stubCanvas();
    const stage = create(canvas);
    stage.resize(390, 844);
    expect(canvas.width * canvas.height).toBe(390 * 844);
    stage.destroy();
    expect(canvas.width * canvas.height).toBe(0);
  });
});
