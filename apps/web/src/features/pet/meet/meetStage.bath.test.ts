import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { createMeetStage, type IMeetHud } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";
import { depthAt, poolAt, venueOf } from "./venues";

let frames: ((now: number) => void)[] = [];
let now = 0;

const run = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    now += 1000 / 60;
    for (const frame of frames.splice(0)) frame(now);
  }
};

const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
const spa = venueOf("spa", homes);
const pool = spa.pools![0]!;

const enter = () => {
  const hud: Partial<IMeetHud> = {};
  const flushed = vi.fn();
  const stage = createMeetStage(stubCanvas(), { onHud: next => Object.assign(hud, { verb: undefined }, next), onSend() {}, onFlush: flushed, onCare() {}, onHaptic() {}, onUse() {}, onMateFind() {}, onWrite() {} }, "spa", false, false);
  const weather = { kind: "clear", night: false } as const;
  stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
  run(12);
  return { stage, hud, flushed };
};

/** 탕 가운데의 카피바라에게 손이 닿지 않는 깊은 자리 */
const DEEP = { x: pool.x - 90, ground: pool.ground + 14 };

/** 처음 서는 자리에서 탕의 깊은 데로 곧게 민다 */
const wadeIn = (stage: ReturnType<typeof enter>["stage"]) => {
  const { x, g } = stage.state();
  stage.steer(DEEP.x - x, (DEEP.ground - g) * 1.8);
  for (let i = 0; i < 600 && Math.abs(stage.state().x - DEEP.x) > 12; i++) run(1 / 60);
  stage.steer(0, 0);
  run(1);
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

describe("createMeetStage의 탕", () => {
  it("조이스틱으로 탕 안에 걸어 들어가고, 물속에서는 걸음이 느려진다", () => {
    const { stage } = enter();
    stage.steer(1, 0);
    run(1);
    const before = stage.state().x;
    run(0.5);
    const dry = stage.state().x - before;
    wadeIn(stage);
    expect(poolAt(spa, { x: stage.state().x, ground: stage.state().g })).toBe(pool);
    stage.steer(1, 0);
    run(1);
    const from = stage.state().x;
    run(0.5);
    expect(stage.state().x - from).toBeGreaterThan(20);
    expect(stage.state().x - from).toBeLessThan(dry * 0.8);
  });

  it("물이 깊은 데서는 그 자리에 앉아 몸을 담그고, 조이스틱을 밀면 일어나 다시 걷는다", () => {
    const { stage, hud, flushed } = enter();
    expect(hud.verb).toBeUndefined();
    wadeIn(stage);
    expect(hud.verb).toBe("몸 담그기");
    const stood = stage.state();
    flushed.mockClear();
    stage.act();
    run(1);
    expect(stage.state()).toEqual({ ...stood, s: "soak", slot: 0 });
    expect(hud).toMatchObject({ verb: "일어나기", isSeated: true });
    expect(flushed).toHaveBeenCalled();
    stage.steer(-1, 0);
    run(1);
    expect(stage.state().s).toBeUndefined();
    expect(stage.state().x).toBeLessThan(stood.x - 30);
  });

  it("물가의 얕은 데서는 몸을 담그지 못한다", () => {
    const { stage, hud } = enter();
    const { x, g } = stage.state();
    const shore = { x: pool.x - pool.rx * 0.93, ground: pool.ground };
    stage.steer(shore.x - x, (shore.ground - g) * 1.8);
    for (let i = 0; i < 600 && stage.state().x < shore.x; i++) run(1 / 60);
    stage.steer(0, 0);
    run(1);
    const at = { x: stage.state().x, ground: stage.state().g };
    expect(depthAt(spa, at)).toBeGreaterThan(0);
    expect(depthAt(spa, at)).toBeLessThan(pool.depth * 0.3);
    expect(hud.verb).toBeUndefined();
  });

  it("상대가 몸을 담갔다고 알려 오면 받은 자리에 앉힌다", () => {
    const { stage } = enter();
    const at = { v: "spa", x: pool.x + 40, g: pool.ground + 10 } as const;
    stage.remote(at);
    run(1);
    stage.remote({ ...at, s: "soak", slot: 0 });
    run(1);
    // 물 밖에서 온 자리는 앉을 데가 없어서 그냥 세운다.
    expect(() => stage.remote({ v: "spa", x: 300, g: 760, s: "soak", slot: 0 })).not.toThrow();
    run(1);
  });
});
