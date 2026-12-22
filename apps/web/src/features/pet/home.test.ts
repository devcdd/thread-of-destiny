import { describe, expect, it } from "vitest";
import { furnitureArtOf } from "./components/Scenery";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_TAB_ZONES, FURNITURE_ZONES, furnitureReplacedBy, isSameFurnitureZone, isSameHome, OBJET_TAB_ZONES, sanitizeHome, withFurniture, ZONE_ORDER } from "./home";

describe("home", () => {
  it("같은 자리 가구를 놓으면 원래 가구를 빼고 놓는다", () => {
    const home = withFurniture(withFurniture({ ...DEFAULT_HOME, furniture: ["lamp"] }, "sofa"), "clock");
    expect(withFurniture(home, "teddy").furniture).toEqual(["lamp", "clock", "teddy"]);
  });

  it("자리가 다른 가구는 같이 놓인다", () => {
    expect(withFurniture({ ...DEFAULT_HOME, furniture: ["plant", "rug"] }, "beanbag").furniture).toEqual(["plant", "rug", "beanbag"]);
  });

  it("서버 값에 같은 자리 가구가 둘이면 나중 것만 남긴다", () => {
    expect(sanitizeHome({ furniture: ["garland", "frame", "lights", "nope", "frame"] }).furniture).toEqual(["frame", "lights"]);
  });

  it("같은 자리에 놓여 있다 빠질 가구를 찾는다", () => {
    const home = { ...DEFAULT_HOME, furniture: ["lamp", "teddy"] };
    expect(furnitureReplacedBy(home, "sofa")).toBe("teddy");
    expect(furnitureReplacedBy(home, "teddy")).toBeUndefined();
    expect(furnitureReplacedBy(home, "plant")).toBeUndefined();
    expect(isSameFurnitureZone("sofa", "guitar")).toBe(true);
    expect(isSameFurnitureZone("plant", "rug")).toBe(false);
  });

  it("가구마다 이름표, 자리, 그림이 있다", () => {
    expect(Object.keys(FURNITURE_ZONES).sort()).toEqual(Object.keys(FURNITURE_LABELS).sort());
    expect(Object.keys(FURNITURE_LABELS).filter(name => !furnitureArtOf(name))).toEqual([]);
  });

  it("가구 분류와 오브제 분류가 모든 자리를 한 번씩 나눠 갖는다", () => {
    expect([...FURNITURE_TAB_ZONES, ...OBJET_TAB_ZONES].sort()).toEqual([...ZONE_ORDER].sort());
  });

  it("가구를 놓은 순서가 달라도 같은 방으로 본다", () => {
    const home = { ...DEFAULT_HOME, furniture: ["lamp", "sofa"] };
    expect(isSameHome(home, { ...home, furniture: ["sofa", "lamp"] })).toBe(true);
    expect(isSameHome(home, { ...home, furniture: ["sofa"] })).toBe(false);
    expect(isSameHome(home, { ...home, wall: "pink" })).toBe(false);
  });
});
