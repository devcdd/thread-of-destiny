import { describe, expect, it } from "vitest";
import { layersOf } from "./meetLayers";

describe("layersOf", () => {
  it("GPU로 그린 캐릭터가 없으면 모두 아래에 그린다", () => {
    expect(layersOf([false, false])).toEqual(["under", "under"]);
  });

  it("캐릭터보다 뒤에 있는 것은 아래에, 앞에 있는 것은 위에 그린다", () => {
    expect(layersOf([false, true, false])).toEqual(["under", "gpu", "over"]);
  });

  it("두 캐릭터 사이에 놓인 것은 따로 가린다", () => {
    expect(layersOf([false, true, false, false, true, false])).toEqual(["under", "gpu", "between", "between", "gpu", "over"]);
  });

  it("둘이 깊이가 이웃하면 사이에 놓인 것이 없다", () => {
    expect(layersOf([true, true, false])).toEqual(["gpu", "gpu", "over"]);
  });
});
