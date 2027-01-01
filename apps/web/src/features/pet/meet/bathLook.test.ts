import { describe, expect, it } from "vitest";
import { BOTTOM, character, fade, HAT, TOP, type ICharacterSpec } from "@/features/pet/parts.js";
import { holdingOf } from "@/features/pet/petStage";
import { bathLookOf } from "./bathLook";

const WORN: ICharacterSpec = { hair: ["bowl", "#3a312b"], hat: ["cap", "#8fb4e3"], top: ["hoodie", "#f5a55a"], bottom: ["jeans", "#7f9ccb"], shoes: "#e8695a", right: ["balloon", "#e8695a"], glasses: ["round", "#3a312b"] };

describe("bathLookOf", () => {
  it("남자는 윗몸을 벗고 허리에 수건을 두르고, 여자는 하의 없이 수건을 가슴에 두른다", () => {
    expect(bathLookOf(WORN, false)).toMatchObject({ top: ["bare"], bottom: ["towel", expect.any(String), expect.any(String)] });
    expect(bathLookOf(WORN, true)).toMatchObject({ top: ["towelwrap", expect.any(String), expect.any(String)], bottom: ["none"] });
  });

  it("물에 닿는 긴 뒷머리는 낮게 올려 묶고, 짧은 뒷머리는 그대로 둔다", () => {
    expect(bathLookOf({ ...WORN, back: ["twintail", "#e8695a"] }, true).back).toEqual(["lowbun", "#e8695a"]);
    expect(bathLookOf({ ...WORN, back: ["long"] }, false).back?.[0]).toBe("lowbun");
    expect(bathLookOf({ ...WORN, back: ["bob"] }, true).back).toEqual(["bob"]);
    expect(bathLookOf(WORN, true).back).toBeUndefined();
  });

  it("신발과 모자, 손에 든 것은 내려놓고 머리와 안경은 그대로 둔다", () => {
    const look = bathLookOf(WORN, false);
    expect(look).toMatchObject({ hair: WORN.hair, glasses: WORN.glasses, hat: ["towel", expect.any(String), expect.any(String)], barefoot: true });
    expect(look.shoes).toBeUndefined();
    expect(holdingOf(look)).toBe("none");
  });

  it("수건 차림은 평소 차림과 다르게 그려지고 남녀가 서로 다르다", () => {
    const draw = (spec: ICharacterSpec) => character({ ...spec, name: "" }).replace(/hs\d+/g, "");
    const drawn = [WORN, bathLookOf(WORN, false), bathLookOf(WORN, true)].map(draw);
    expect(new Set(drawn).size).toBe(3);
    // 그림에는 저장된 색이 아니라 바랜 색이 적힌다.
    const shoes = fade(WORN.shoes!);
    expect(drawn[0]).toContain(shoes);
    expect(drawn[1]).not.toContain(shoes);
  });

  it("수건 차림의 옷은 상점과 꾸미기에 나오는 표에 없다", () => {
    for (const isFemale of [false, true]) {
      const look = bathLookOf(WORN, isFemale);
      expect(Object.keys(TOP)).not.toContain(look.top[0]);
      expect(Object.keys(HAT)).not.toContain(look.hat![0]);
    }
    expect(Object.keys(BOTTOM)).not.toContain(bathLookOf(WORN, false).bottom[0]);
  });
});
