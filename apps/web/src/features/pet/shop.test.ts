import { describe, expect, it } from "vitest";
import { browseTab, itemsInTab, SHOP_TABS, type IShopItem } from "./shop";

const shop: IShopItem[] = [
  { id: "hat:flower", price: 500 },
  { id: "hat:cap", price: 550 },
  { id: "hatcolor:pink", price: 500 },
  { id: "home:sofa", price: 1200 },
  { id: "home:beanbag", price: 900 },
  { id: "home:tea", price: 900 },
  { id: "home:candles", price: 600 },
  { id: "wall:pink", price: 550 },
  { id: "pattern:dots", price: 600 },
];
const tabOf = (label: string) => SHOP_TABS.find(tab => tab.label === label)!;
const browse = (label: string, { owned = [], isUnownedOnly = false, zone }: { owned?: string[]; isUnownedOnly?: boolean; zone?: "left" | "right" | "sill" } = {}) =>
  browseTab(shop, tabOf(label), new Set(owned), { isUnownedOnly, zone });
const idsOf = ({ sections }: ReturnType<typeof browse>) => sections.map(section => section.items.map(item => item.id));

describe("상점 분류", () => {
  it("외형에서 여는 색은 어느 분류에도 넣지 않는다", () => {
    expect(SHOP_TABS.flatMap(tab => itemsInTab(shop, tab)).map(item => item.id)).not.toContain("hatcolor:pink");
    expect(idsOf(browse("모자"))).toEqual([["hat:flower", "hat:cap"]]);
  });

  it("벽지 분류는 벽지 색과 무늬를 한 묶음으로 보여 준다", () => {
    expect(idsOf(browse("벽지"))).toEqual([["wall:pink", "pattern:dots"]]);
  });

  it("가구와 오브제를 자리별로 묶고 상품이 없는 자리는 뺀다", () => {
    const furniture = browse("가구");
    expect(furniture.zones).toEqual(["left", "right"]);
    expect(idsOf(furniture)).toEqual([["home:beanbag"], ["home:sofa", "home:tea"]]);
    expect(browse("오브제").zones).toEqual(["sill"]);
  });

  it("자리를 고르면 그 자리 것만 남긴다", () => {
    expect(idsOf(browse("가구", { zone: "right" }))).toEqual([["home:sofa", "home:tea"]]);
  });

  it("분류에 없는 자리를 받으면 전체를 보여 준다", () => {
    const furniture = browse("가구", { zone: "sill" });
    expect(furniture.zone).toBeUndefined();
    expect(furniture.sections).toHaveLength(2);
  });

  it("안 가진 것만 보면 다 모은 자리는 목록에서 빠지고 자리 고르기에는 남는다", () => {
    const furniture = browse("가구", { owned: ["home:beanbag", "home:tea"], isUnownedOnly: true });
    expect(idsOf(furniture)).toEqual([["home:sofa"]]);
    expect(furniture.zones).toEqual(["left", "right"]);
    expect(browse("모자", { owned: ["hat:flower", "hat:cap"], isUnownedOnly: true }).sections).toEqual([]);
  });
});
