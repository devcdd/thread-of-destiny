import { describe, expect, it, vi } from "vitest";
import type { TActor } from "@/features/pet/actor";
import { createGlances } from "./glances";

const fake = (x: number, over: Partial<Record<keyof TActor, unknown>> = {}) => ({
  place: { x, y: 300, scale: 1 }, stature: 1, mode: "free", act: undefined, isBack: false, isWalking: false, isDuet: false, show: undefined,
  lookAt: vi.fn(), glance: vi.fn(), flash: vi.fn(), ...over,
}) as unknown as TActor & { lookAt: ReturnType<typeof vi.fn>; glance: ReturnType<typeof vi.fn>; flash: ReturnType<typeof vi.fn> };

const run = (me: TActor, mate: TActor | undefined, seconds: number, sights: { x: number; y: number }[] = []) => {
  const glances = createGlances();
  for (let t = 0; t < seconds; t += 1 / 60) glances.step(1 / 60, { me, mate, sights: () => sights });
};

describe("만나기의 눈길", () => {
  it("가까이 서 있으면 가끔 눈을 맞추고 웃는다", () => {
    const [me, mate] = [fake(0), fake(120)];
    run(me, mate, 60);
    const looks = me.glance.mock.calls.length + mate.glance.mock.calls.length;
    expect(looks).toBeGreaterThan(6);
    expect(looks).toBeLessThan(26);
    expect([...me.flash.mock.calls, ...mate.flash.mock.calls].map(([face]) => face)).toEqual(expect.arrayContaining(["smile", "shy"]));
    // 서로 상대가 있는 쪽을 본다.
    for (const [side] of me.glance.mock.calls) expect(side).toBeGreaterThan(0);
    for (const [side] of mate.glance.mock.calls) expect(side).toBeLessThan(0);
  });

  it("동작을 하는 동안에는 눈을 맞추지 않는다", () => {
    const [me, mate] = [fake(0, { act: "dance" }), fake(120)];
    run(me, mate, 40);
    expect(me.flash).not.toHaveBeenCalled();
    expect(mate.flash).not.toHaveBeenCalled();
  });

  it("상대가 노는 것을 보고 있는 동안에는 눈을 맞추거나 딴 데를 보지 않는다", () => {
    const [me, mate] = [fake(0, { onlooking: "watch" }), fake(120, { act: "admire", show: {} })];
    run(me, mate, 40, [{ x: 200, y: 280 }]);
    for (const actor of [me, mate]) for (const spy of [actor.lookAt, actor.glance, actor.flash]) expect(spy).not.toHaveBeenCalled();
  });

  it("걷는 동안에는 눈만 돌린다", () => {
    const [me, mate] = [fake(0, { isWalking: true }), fake(120, { isWalking: true })];
    run(me, mate, 40);
    expect(me.glance).toHaveBeenCalled();
    expect(me.lookAt).not.toHaveBeenCalled();
  });

  it("혼자 서 있으면 가까운 것만 쳐다본다", () => {
    const me = fake(0);
    run(me, undefined, 40, [{ x: 200, y: 280 }, { x: 2000, y: 280 }]);
    expect(me.lookAt.mock.calls.length).toBeGreaterThan(2);
    for (const [x] of me.lookAt.mock.calls) expect(x).toBe(200);
  });
});
