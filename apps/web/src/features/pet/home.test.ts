import { describe, expect, it } from "vitest";
import { furnitureArtOf } from "./components/Scenery";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_TAB_KINDS, FURNITURE_ZONES, isSameHome, KIND_LABELS, kindOf, OBJET_TAB_KINDS, sanitizeHome, withFurniture } from "./home";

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

  it("가구마다 이름표, 자리, 그림이 있다", () => {
    expect(Object.keys(FURNITURE_ZONES).sort()).toEqual(Object.keys(FURNITURE_LABELS).sort());
    expect(Object.keys(FURNITURE_LABELS).filter(name => !furnitureArtOf(name))).toEqual([]);
  });

  it("가구 분류와 오브제 분류가 모든 종류를 한 번씩 나눠 갖고, 가구마다 종류가 있다", () => {
    const kinds = [...FURNITURE_TAB_KINDS, ...OBJET_TAB_KINDS];
    expect([...kinds].sort()).toEqual(Object.keys(KIND_LABELS).sort());
    expect(new Set(Object.keys(FURNITURE_LABELS).map(kindOf))).toEqual(new Set(kinds));
  });

  it("가구를 놓은 순서가 달라도 같은 방으로 본다", () => {
    const home = { ...DEFAULT_HOME, furniture: ["lamp", "sofa"] };
    expect(isSameHome(home, { ...home, furniture: ["sofa", "lamp"] })).toBe(true);
    expect(isSameHome(home, { ...home, furniture: ["sofa"] })).toBe(false);
    expect(isSameHome(home, { ...home, wall: "pink" })).toBe(false);
  });
});
