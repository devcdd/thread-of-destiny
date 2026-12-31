import { describe, expect, it } from "vitest";
import { furnitureArtOf } from "./components/Scenery";
import { FURNITURE_ZONES } from "./home";
import { boxOf, inkOfNode } from "./ink";
import { cordsAbove } from "./stageRoom";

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
