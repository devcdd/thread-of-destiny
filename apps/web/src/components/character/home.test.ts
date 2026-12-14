import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, sanitizeHome, withFurniture } from "./home";

describe("home", () => {
  it("같은 자리 가구를 놓으면 원래 가구를 빼고 놓는다", () => {
    const home = withFurniture(withFurniture({ ...DEFAULT_HOME, furniture: ["lamp"] }, "sofa"), "clock");
    expect(withFurniture(home, "teddy").furniture).toEqual(["lamp", "clock", "teddy"]);
  });

  it("처음부터 있던 가구는 자리 가구와 같이 놓인다", () => {
    expect(withFurniture({ ...DEFAULT_HOME, furniture: ["plant", "rug"] }, "beanbag").furniture).toEqual(["plant", "rug", "beanbag"]);
  });

  it("서버 값에 같은 자리 가구가 둘이면 나중 것만 남긴다", () => {
    expect(sanitizeHome({ furniture: ["garland", "frame", "lights", "nope", "frame"] }).furniture).toEqual(["frame", "lights"]);
  });
});
