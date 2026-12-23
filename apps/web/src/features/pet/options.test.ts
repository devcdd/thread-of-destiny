import { describe, expect, it } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import {
  BOTTOM_LABELS,
  BOTTOMS_WITHOUT_COLOR,
  CLOTH_COLOR_HEX,
  CLOTH_COLOR_LABELS,
  FRONT_LABELS,
  GLASSES_LABELS,
  HAIR_BACK_LABELS,
  HAIR_COLOR_HEX,
  HAIR_COLOR_LABELS,
  HAIR_FRONT_LABELS,
  HAIR_FRONT_LABELS_MALE,
  HAT_LABELS,
  HATS_WITHOUT_COLOR,
  HELD_LABELS,
  HELD_WITH_COLOR,
  TOP_LABELS,
  TOPS_WITHOUT_ACCENT,
  TOPS_WITHOUT_BOTTOM,
} from "./options";
import { BOTTOM, character, FRONT, GLASSES, HAIR_BACK, HAIR_FRONT, HAT, HELD, svgOf, TOP, type ICharacterSpec } from "./parts.js";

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
    ["머리 색", HAIR_COLOR_HEX, HAIR_COLOR_LABELS],
    ["옷 색", CLOTH_COLOR_HEX, CLOTH_COLOR_LABELS],
  ])("%s 버튼마다 읽어 줄 이름이 있다", (_, hexes, labels) => {
    expect(Object.keys(labels).sort()).toEqual(Object.keys(hexes).sort());
  });
});

describe("색을 고를 수 있는 파츠", () => {
  const BASE: ICharacterSpec = { hair: ["bowl", "#3a312b"], top: ["tee", "#ffffff", "#e8695a"], bottom: ["shorts", "#7f9ccb"] };
  // 머릿결을 자르는 clipPath id가 그릴 때마다 바뀌어서 비교할 때 뺀다.
  const draw = (patch: Partial<ICharacterSpec>) => character({ ...BASE, ...patch, name: "" }).replace(/hs\d+/g, "");
  /** 팔레트를 모두 칠해 봐도 그림이 그대로인 파츠 */
  const unpainted = (table: Record<string, unknown>, wear: (name: string, color: string) => Partial<ICharacterSpec>) =>
    Object.keys(table)
      .filter(name => name !== "none" && new Set(Object.values(CLOTH_COLOR_HEX).map(color => draw(wear(name, color)))).size === 1)
      .sort();
  const held = (name: string, color: string): Partial<ICharacterSpec> => (name in FRONT ? { both: [name, color] } : { right: [name, color] });

  it.each<[string, Record<string, unknown>, (name: string, color: string) => Partial<ICharacterSpec>, Iterable<string>]>([
    ["모자", HAT, (name, color) => ({ hat: [name, color] }), HATS_WITHOUT_COLOR],
    ["안경", GLASSES, (name, color) => ({ glasses: [name, color] }), []],
    ["상의", TOP, (name, color) => ({ top: [name, color, "#e8695a"] }), []],
    ["상의 포인트", TOP, (name, color) => ({ top: [name, "#ffffff", color] }), TOPS_WITHOUT_ACCENT],
    ["하의", BOTTOM, (name, color) => ({ bottom: [name, color] }), BOTTOMS_WITHOUT_COLOR],
    ["손에 든 것", { ...HELD, ...FRONT }, held, Object.keys({ ...HELD, ...FRONT }).filter(name => !HELD_WITH_COLOR.has(name))],
  ])("%s 색을 숨기는 것과 골라도 그림이 그대로인 것이 같다", (_, table, wear, hidden) => {
    expect([...hidden].sort()).toEqual(unpainted(table, wear));
  });

  it("하의를 덮는 상의는 어떤 하의를 입혀도 그림이 같다", () => {
    const covering = Object.keys(TOP).filter(top => new Set(Object.keys(BOTTOM).map(bottom => draw({ top: [top, "#ffffff", "#e8695a"], bottom: [bottom, "#7f9ccb"] }))).size === 1);
    expect([...TOPS_WITHOUT_BOTTOM].sort()).toEqual(covering.sort());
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
