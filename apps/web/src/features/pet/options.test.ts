import { describe, expect, it } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import {
  BOTTOM_LABELS,
  CLOTH_COLOR_HEX,
  CLOTH_COLOR_LABELS,
  CLOTH_COLOR_NAMES,
  FRONT_LABELS,
  GLASSES_LABELS,
  HAIR_BACK_LABELS,
  HAIR_COLOR_HEX,
  HAIR_COLOR_LABELS,
  HAIR_COLOR_NAMES,
  HAIR_FRONT_LABELS,
  HAIR_FRONT_LABELS_MALE,
  HAT_LABELS,
  HELD_LABELS,
  TOP_LABELS,
} from "./options";
import { BOTTOM, FRONT, GLASSES, HAIR_BACK, HAIR_FRONT, HAT, HELD, svgOf, TOP } from "./parts.js";

describe("꾸미기 파츠 이름", () => {
  it.each([
    ["앞머리", HAIR_FRONT, HAIR_FRONT_LABELS],
    ["남자 앞머리", HAIR_FRONT, HAIR_FRONT_LABELS_MALE],
    ["뒷머리", HAIR_BACK, HAIR_BACK_LABELS],
    ["모자", HAT, HAT_LABELS],
    ["안경", GLASSES, GLASSES_LABELS],
    ["상의", TOP, TOP_LABELS],
    ["하의", BOTTOM, BOTTOM_LABELS],
    ["한 손", HELD, HELD_LABELS],
    ["두 손", FRONT, FRONT_LABELS],
  ])("%s 표의 키와 이름표의 키가 같다", (_, table, labels) => {
    expect(Object.keys(labels).sort()).toEqual(Object.keys(table).sort());
  });
});

describe("색 이름", () => {
  it.each([
    ["머리 색", HAIR_COLOR_HEX, HAIR_COLOR_LABELS, HAIR_COLOR_NAMES],
    ["옷 색", CLOTH_COLOR_HEX, CLOTH_COLOR_LABELS, CLOTH_COLOR_NAMES],
  ])("%s 버튼마다 읽어 줄 이름이 있다", (_, hexes, labels, names) => {
    expect(Object.keys(labels).sort()).toEqual(Object.keys(hexes).sort());
    for (const hex of Object.values(hexes)) expect(names[hex]).not.toMatch(/^#/);
  });
});

describe("sanitizeCharacter", () => {
  it("표에 없는 파츠와 색이 아닌 값을 버린다", () => {
    const spec = sanitizeCharacter({
      hair: ["bowl", "#3a312b"],
      top: ["tee", "#ffffff"],
      bottom: ["shorts", "red\" onload=\"x"],
      hat: ["<script>", "#ffffff"],
      shoes: "url(x)",
    });
    expect(spec.hat).toBeUndefined();
    expect(spec.shoes).toBeUndefined();
    expect(spec.bottom).toEqual(["shorts", undefined, null]);
    expect(svgOf(spec)).not.toContain("onload");
  });

  it("안경을 켜고 끄기만 하던 때 저장한 값은 동글 안경으로 읽는다", () => {
    const base = { hair: ["bowl", "#3a312b"], top: ["tee", "#ffffff"] };
    expect(sanitizeCharacter({ ...base, glasses: true }).glasses).toEqual(["round", CLOTH_COLOR_HEX.black]);
    expect(sanitizeCharacter({ ...base, glasses: false }).glasses).toBeUndefined();
    expect(sanitizeCharacter({ ...base, glasses: ["aviator", "#b98a62"] }).glasses).toEqual(["aviator", "#b98a62", null]);
    expect(sanitizeCharacter({ ...base, glasses: ["<script>", "#b98a62"] }).glasses).toBeUndefined();
  });

  it("값이 없거나 머리와 상의가 없으면 기본 캐릭터로 그린다", () => {
    expect(sanitizeCharacter(null).top[0]).toBe("tee");
    expect(sanitizeCharacter({ top: ["tee", "#ffffff"] }).hair[0]).toBe("bowl");
  });
});
