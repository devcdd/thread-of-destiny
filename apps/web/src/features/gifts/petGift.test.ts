import { describe, expect, it } from "vitest";
import { petGiftPathOf } from "./petGift";

describe("petGiftPathOf", () => {
  it("옷이 하나라도 있으면 외형을, 방 물건뿐이면 집 꾸미기를 열고 받은 것을 모두 넘긴다", () => {
    expect(petGiftPathOf([{ item: "home:sofa" }, { item: "hat:ribbon" }])).toBe("/gifts/pet?tab=look&item=home:sofa,hat:ribbon");
    expect(petGiftPathOf([{ item: "home:sofa" }, { item: "home:rug" }])).toBe("/gifts/pet?tab=home&item=home:sofa,home:rug");
  });
});
