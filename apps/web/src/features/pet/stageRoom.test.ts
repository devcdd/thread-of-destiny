import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { furnitureArtOf, Wall } from "./components/Scenery";
import { DEFAULT_HOME, FURNITURE_ZONES } from "./home";
import * as ink from "./ink";
import { boxOf, inkOfNode } from "./ink";
import { stubCanvas } from "./meet/stubCanvas";
import { cordsAbove, createRoom } from "./stageRoom";

vi.mock("./windowArt", async load => ({ ...(await load<object>()), windowArtOf: () => ({}) }));

describe("cordsAbove", () => {
  const hung = Object.keys(FURNITURE_ZONES).filter(name => FURNITURE_ZONES[name] === "corner" || (FURNITURE_ZONES[name] === "ceiling" && name !== "garland" && name !== "lights"));

  it.each(hung)("%s의 끈을 끊긴 자리에서 위로 곧게 잇는다", name => {
    const inks = inkOfNode(furnitureArtOf(name), { width: 3, wobble: 0 });
    const cords = cordsAbove(inks, -470);
    expect(cords.length).toBeGreaterThan(0);
    for (const cord of cords) {
      const [x, y] = cord.points;
      expect(Math.abs(y! + 170)).toBeLessThan(4);
      expect([...cord.points].filter((_, i) => i % 2 === 0).every(each => each === x)).toBe(true);
      expect(cord.points.at(-1)).toBe(-470);
      expect(cord.fill).toBeUndefined();
    }
    expect(boxOf([...inks, ...cords]).top).toBeLessThan(-469);
  });

  it("벽에 붙이는 것에는 긋지 않는다", () => {
    for (const name of ["garland", "lights", "clock", "sofa"]) expect(cordsAbove(inkOfNode(furnitureArtOf(name), { width: 3, wobble: 0 }), -470)).toEqual([]);
  });
});

describe("벽지", () => {
  const TOP = -470;
  const inksOf = (pattern: "dots" | "stripes" | "hearts" | "check", top?: number) => inkOfNode(createElement(Wall, { home: { wall: "pink", pattern }, top }), { width: 3, wobble: 0 }).slice(1, -1);
  const boxesOf = (inks: ink.IInk[]) => inks.map(each => boxOf([each]));

  it.each([
    ["dots", 92],
    ["hearts", 112],
    ["check", 40],
  ] as const)("%s 무늬를 위로 늘려도 있던 자리에 이어서 되풀이한다", (pattern, period) => {
    const before = boxesOf(inksOf(pattern));
    const after = boxesOf(inksOf(pattern, TOP)).filter(({ bottom, top }) => bottom - top < 100);
    const at = (x: number, y: number) => after.some(({ left, top }) => Math.abs(left - x) < 0.1 && Math.abs(top - y) < 0.1);
    for (const { left, top, bottom } of before.filter(each => each.bottom - each.top < 100)) {
      expect(at(left, top)).toBe(true);
      if (bottom - period > TOP) expect(at(left, top - period)).toBe(true);
    }
    expect(Math.min(...after.map(({ top }) => top))).toBeLessThan(TOP);
  });

  describe("방을 구울 때", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it("화면이 길어지면 벽지를 방의 맨 위까지 다시 읽는다", () => {
      const pen = stubCanvas().getContext("2d");
      for (const name of ["Path2D", "DOMMatrix"])
        vi.stubGlobal(name, function () {
          return pen;
        });
      vi.stubGlobal("document", { createElement: stubCanvas });
      const drawn = vi.spyOn(ink, "drawInks");
      const room = createRoom();
      const look = { ...DEFAULT_HOME, pattern: "stripes" as const };
      const isStripe = ({ stroke, fillOpacity }: ink.IInk) => !stroke && fillOpacity === 0.55;
      const topAt = (top: number) => {
        drawn.mockClear();
        room.set({ ratio: 1, box: { left: 0, right: 360, top, bottom: 340 } }, look, { kind: "clear", night: false } as never, false);
        return Math.min(...drawn.mock.calls.map(([, inks]) => boxOf(inks.filter(isStripe)).top));
      };
      expect(topAt(-100)).toBeCloseTo(-160, -1);
      expect(topAt(-300)).toBeLessThan(-299);
    });
  });
});
