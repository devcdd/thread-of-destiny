import { describe, expect, it } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { createMateCue, freeRowOf, sideOutOf, type ICueScreen, type TSide } from "./mateCue";

const VIEW = { left: 1000, right: 1315 };
const PHONE: ICueScreen = { width: 390, height: 844, ratio: 2, clear: { top: 56, bottom: 68 } };
const FRAME = 1 / 60;
const SPEC = sanitizeCharacter(undefined);

describe("sideOutOf", () => {
  it("화면 안에 있으면 어느 쪽도 아니다", () => {
    expect(sideOutOf(1150, VIEW, undefined)).toBeUndefined();
    expect(sideOutOf(1310, VIEW, undefined)).toBeUndefined();
  });

  it("몸이 다 나가면 나간 쪽을 준다", () => {
    expect(sideOutOf(900, VIEW, undefined)).toBe(-1);
    expect(sideOutOf(1400, VIEW, undefined)).toBe(1);
  });

  it("경계에서 앞뒤로 조금 흔들려도 바뀌지 않는다", () => {
    for (const first of [undefined, 1] as const) {
      let side: TSide | undefined = first;
      for (let i = 0; i < 40; i++) {
        side = sideOutOf(VIEW.right + 11 + Math.sin(i) * 10, VIEW, side);
        expect(side).toBe(first);
      }
    }
  });
});

describe("freeRowOf", () => {
  const label = { left: 0, right: 90, top: 380, bottom: 410 };

  it("막힌 것이 없으면 그대로 두고, 벗어나면 범위 안으로 옮긴다", () => {
    expect(freeRowOf(400, [118, 700], [])).toBe(400);
    expect(freeRowOf(40, [118, 700], [])).toBe(118);
    expect(freeRowOf(900, [118, 700], [])).toBe(700);
  });

  it("이름표와 겹치면 가까운 쪽으로 비킨다", () => {
    expect(freeRowOf(405, [118, 700], [label], 28)).toBe(438);
    expect(freeRowOf(385, [118, 700], [label], 28)).toBe(352);
  });

  it("비킨 자리가 또 막혔으면 그다음 자리로 간다", () => {
    expect(freeRowOf(405, [118, 700], [label, { ...label, top: 420, bottom: 460 }], 28)).toBe(352);
  });

  it("비킬 데가 없으면 범위 안에 둔다", () => {
    expect(freeRowOf(200, [180, 220], [{ ...label, top: 0, bottom: 800 }])).toBe(200);
  });
});

describe("createMateCue", () => {
  const run = (cue: ReturnType<typeof createMateCue>, x: number | undefined, seconds: number) => {
    for (let t = 0; t < seconds; t += FRAME) {
      cue.follow(FRAME, PHONE, VIEW, x === undefined ? undefined : { x, row: 500, spec: SPEC });
      if (cue.shown > 0) cue.settle([]);
    }
  };

  it("상대가 나가면 그쪽 가장자리에 서서히 나오고, 들어오면 서서히 사라진다", () => {
    const cue = createMateCue(false);
    run(cue, 1500, FRAME * 3);
    expect(cue.shown).toBeGreaterThan(0);
    expect(cue.shown).toBeLessThan(1);
    run(cue, 1500, 0.5);
    expect(cue.shown).toBe(1);
    expect(cue.settle([]).x).toBeGreaterThan(330);
    run(cue, 1200, 0.5);
    expect(cue.shown).toBe(0);
  });

  it("사진을 찍거나 상대가 다른 장소로 가면 바로 사라지고 눌리지 않는다", () => {
    const cue = createMateCue(false);
    run(cue, 1500, 0.5);
    const { x, y } = cue.settle([]);
    expect(cue.contains(x, y)).toBe(true);
    run(cue, undefined, FRAME);
    expect(cue.shown).toBe(0);
    expect(cue.contains(x, y)).toBe(false);
  });

  it("오른쪽에서는 앉기 같은 버튼이 나오는 자리 위에 선다", () => {
    const low = (x: number) => {
      const cue = createMateCue(true);
      cue.follow(FRAME, PHONE, VIEW, { x, row: 800, spec: SPEC });
      return cue.settle([]).y;
    };
    expect(low(1500) + 22).toBeLessThanOrEqual(844 - 68 - 60);
    expect(low(800)).toBeGreaterThan(low(1500));
  });
});
