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

    /** box만큼 보이는 방을 구우면서 그린 선 가운데 isWanted인 것이 덮는 자리 */
    const openRoom = () => {
      const pen = stubCanvas().getContext("2d");
      for (const name of ["Path2D", "DOMMatrix"])
        vi.stubGlobal(name, function () {
          return pen;
        });
      vi.stubGlobal("document", { createElement: stubCanvas });
      const drawn = vi.spyOn(ink, "drawInks");
      const room = createRoom();
      return (side: Partial<ink.IBox>, isWanted: (each: ink.IInk) => boolean) => {
        drawn.mockClear();
        room.set({ ratio: 1, box: { left: 0, right: 360, top: 0, bottom: 340, ...side } }, { ...DEFAULT_HOME, pattern: "stripes" }, { kind: "clear", night: false } as never, false);
        return boxOf(drawn.mock.calls.flatMap(([, inks]) => inks.filter(isWanted)));
      };
    };
    const isStripe = ({ stroke, fillOpacity }: ink.IInk) => !stroke && fillOpacity === 0.55;

    it("화면이 길어지면 벽지를 방의 맨 위까지 다시 읽는다", () => {
      const areaOf = openRoom();
      expect(areaOf({ top: -100 }, isStripe).top).toBeCloseTo(-160, -1);
      expect(areaOf({ top: -300 }, isStripe).top).toBeLessThan(-299);
    });

    it("눕힌 화면이 그림보다 넓으면 벽지와 바닥을 화면 양 끝까지 다시 읽는다", () => {
      const areaOf = openRoom();
      const isFloor = ({ fill, points }: ink.IInk) => !!fill && Math.max(...points.filter((_, i) => i % 2 === 1)) > 300;
      for (const isWanted of [isStripe, isFloor]) expect(areaOf({ left: -96, right: 560 }, isWanted).right).toBeLessThan(880);
      for (const isWanted of [isStripe, isFloor]) {
        const { left, right } = openRoom()({ left: -620, right: 900 }, isWanted);
        expect(left).toBeLessThan(-620);
        expect(right).toBeGreaterThan(900);
      }
    });
  });
});
