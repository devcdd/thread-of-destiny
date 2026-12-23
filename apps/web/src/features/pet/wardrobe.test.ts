import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CHARACTER } from "@/features/pet/components/Character";
import { FURNITURE_LABELS } from "./home";
import { CLOTH_COLOR_HEX } from "./options";
import { applyItem, HOME_TABS, isSameLook, itemLabelOf, splitItem, tabLabelOf, thumbLookOf, WEAR_TABS, wornColorsOf, wornItemsOf } from "./wardrobe";

describe("wardrobe", () => {
  it("옷을 입히면 그 칸만 바뀌고 원래 색은 남는다", () => {
    const spec = { ...DEFAULT_CHARACTER, hat: ["cap", "#8fb4e3"] as [string, string] };
    expect(applyItem(spec, "hat:beanie").hat).toEqual(["beanie", "#8fb4e3", undefined]);
    expect(applyItem(spec, "top:hoodie").top).toEqual(["hoodie", "#ffffff", "#e8695a"]);
  });

  it("벗긴 하의에 남은 색은 다시 입힐 때 쓰지 않는다", () => {
    const bare = applyItem(applyItem(DEFAULT_CHARACTER, "bottomcolor:wine"), "bottom:none");
    expect(wornColorsOf(bare).filter(id => id.startsWith("bottomcolor"))).toEqual([]);
    expect(applyItem(bare, "bottom:jeans").bottom).toEqual(["jeans", CLOTH_COLOR_HEX.blue]);
    expect(applyItem(applyItem(DEFAULT_CHARACTER, "bottomcolor:wine"), "bottom:jeans").bottom).toEqual(["jeans", CLOTH_COLOR_HEX.wine]);
  });

  it("원피스 차림이어도 하의 그림은 하의가 보이게 그린다", () => {
    const dressed = applyItem(DEFAULT_CHARACTER, "top:dress");
    expect(thumbLookOf(dressed, "bottom:jeans")).toMatchObject({ top: ["tee", "#ffffff"], bottom: ["jeans", CLOTH_COLOR_HEX.blue] });
    expect(thumbLookOf(dressed, "hat:cap").top[0]).toBe("dress");
    expect(thumbLookOf(applyItem(DEFAULT_CHARACTER, "top:hoodie"), "bottom:jeans").top[0]).toBe("hoodie");
  });

  it("한 손 소품과 두 손 소품을 서로 바꿔 든다", () => {
    const withDonut = applyItem(DEFAULT_CHARACTER, "held:donut");
    expect(withDonut.right?.[0]).toBe("donut");
    const withBook = applyItem(withDonut, "held:book");
    expect(withBook.both?.[0]).toBe("book");
    expect(withBook.right).toBeUndefined();
  });

  it("입은 옷 id를 서버와 같은 모양으로 뽑는다", () => {
    expect(wornItemsOf(applyItem(DEFAULT_CHARACTER, "held:heart"))).toEqual(["hat:none", "glasses:none", "top:tee", "bottom:shorts", "held:heart"]);
  });

  it("옷 색을 색 상품으로 입히고 뽑는다", () => {
    const spec = applyItem(applyItem(DEFAULT_CHARACTER, "shoes:red"), "topcolor:navy");
    expect(spec.shoes).toBe("#e8695a");
    expect(spec.top[1]).toBe("#44567a");
    expect(wornColorsOf({ ...spec, top: [spec.top[0], spec.top[1], "#E8695A"] })).toEqual(["haircolor:black", "topcolor:navy", "accent:red", "bottomcolor:blue", "shoes:red"]);
    expect(itemLabelOf("accent:mint")).toBe("포인트 민트");
    expect(itemLabelOf("haircolor:blonde")).toBe("머리 금발");
  });

  it("안경은 검은 테로 쓰고, 고른 색은 다른 안경으로 바꿔도 남는다", () => {
    const spec = applyItem(DEFAULT_CHARACTER, "glasses:aviator");
    expect(spec.glasses).toEqual(["aviator", CLOTH_COLOR_HEX.black]);
    expect(wornColorsOf(spec)).toContain("glassescolor:black");
    expect(applyItem(applyItem(spec, "glassescolor:wine"), "glasses:horn").glasses).toEqual(["horn", CLOTH_COLOR_HEX.wine]);
    expect(applyItem(DEFAULT_CHARACTER, "glassescolor:wine").glasses).toBeUndefined();
  });

  it("그림이 같은 모습은 고친 것으로 보지 않는다", () => {
    const spec = { ...DEFAULT_CHARACTER, hat: ["cap", "#8fb4e3"] as [string, string] };
    expect(isSameLook(spec, { ...spec, hat: ["cap", "#8fb4e3", undefined] as unknown as [string, string], glasses: undefined })).toBe(true);
    expect(isSameLook(Object.fromEntries(Object.entries(spec).reverse()) as typeof spec, spec)).toBe(true);
    expect(isSameLook(spec, { ...spec, hat: undefined })).toBe(false);
    expect(isSameLook(spec, applyItem(spec, "shoes:red"))).toBe(false);
  });

  it("저장한 적 없는 칸에서 기본값을 눌러도 고친 것으로 보지 않는다", () => {
    const bare = { ...DEFAULT_CHARACTER, eyes: undefined, mouth: undefined, shoes: undefined, top: ["tee", "#ffffff"] as [string, string] };
    expect(isSameLook(bare, applyItem(applyItem({ ...bare, eyes: "dot", mouth: "smile" }, "shoes:white"), "top:tee"))).toBe(true);
    expect(isSameLook(bare, { ...bare, eyes: "wink" })).toBe(false);
    expect(isSameLook(applyItem(bare, "bottom:none"), { ...bare, bottom: ["none", "#94495a"] })).toBe(true);
    expect(isSameLook(applyItem(bare, "top:hoodie"), applyItem(applyItem(bare, "top:hoodie"), "accent:navy"))).toBe(false);
  });

  it("옷 이름표를 찾는다", () => {
    expect(itemLabelOf("top:hoodie")).toBe("후드");
    expect(itemLabelOf("held:camera")).toBe("카메라");
  });
});

describe("tabLabelOf", () => {
  it("상품이 들어 있는 분류를 찾고, 다른 화면의 분류에 있으면 없다고 한다", () => {
    expect(tabLabelOf("hat:ribbon", WEAR_TABS)).toBe("모자");
    expect(tabLabelOf("held:camera", WEAR_TABS)).toBe("소품");
    expect(tabLabelOf("home:sofa", WEAR_TABS)).toBeUndefined();
    expect(tabLabelOf("pattern:hearts", HOME_TABS)).toBe("벽지");
    expect(tabLabelOf("home:sofa", HOME_TABS)).toBe("가구");
    expect(tabLabelOf("home:lava", HOME_TABS)).toBe("오브제");
    expect(tabLabelOf("home:nope", HOME_TABS)).toBeUndefined();
  });
});

describe("서버 상점 목록", () => {
  // 상점 목록은 서버(server/internal/pet/wardrobe.go)에 있어서, 웹에 없는 파츠를 팔면 썸네일이 비고 이름표가 영어로 나온다.
  const source = readFileSync(new URL("../../../../../server/internal/pet/wardrobe.go", import.meta.url), "utf8");
  const items = [...source.matchAll(/\{"((?:hat|glasses|top|bottom|held|home|wall|pattern|floor|curtain):[a-z]+)", \d+, "([^"]+)"\}/g)].map(match => ({ id: match[1]!, name: match[2]! }));
  const ids = items.map(({ id }) => id);

  it("상점 목록을 읽는다", () => {
    expect(ids.length).toBeGreaterThan(30);
  });

  it("옷 색 팔레트가 서버와 같다", () => {
    const block = source.slice(source.indexOf("var clothColors"), source.indexOf("var hairColors"));
    expect(Object.fromEntries([...block.matchAll(/\{"([a-z]+)", "(#[0-9a-f]{6})"\}/g)].map(match => [match[1], match[2]]))).toEqual(CLOTH_COLOR_HEX);
  });

  it("웹에 그림이 있는 가구는 모두 상점에서 판다", () => {
    expect(ids.filter(id => id.startsWith("home:")).map(id => id.slice(5)).sort()).toEqual(Object.keys(FURNITURE_LABELS).sort());
  });

  it.each(items)("$id는 웹 파츠와 이름표가 있고, 알림에 쓰는 서버 이름이 이름표와 같다", ({ id, name }) => {
    const { slot, part } = splitItem(id);
    const label = itemLabelOf(id);
    expect(label).not.toBe(part);
    // 상점의 벽지 무늬 이름표는 "하트"처럼 짧아서, 알림 문장에는 "하트 무늬"라고 쓴다.
    expect(name).toBe(slot === "pattern" && !label.endsWith("무늬") ? `${label} 무늬` : label);
  });
});
