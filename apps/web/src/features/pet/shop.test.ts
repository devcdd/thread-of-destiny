import { describe, expect, it } from "vitest";
import { DEFAULT_CHARACTER } from "@/features/pet/components/Character";
import { bottomCoverOf, browseTab, giftNoteOf, inUseTextOf, itemsInTab, seenAfter, SHOP_TABS, summarizePicks, takeItems, unseenIdsOf, type IShopItem } from "./shop";

const shop: IShopItem[] = [
  { id: "hat:flower", price: 500 },
  { id: "hat:cap", price: 550 },
  { id: "hatcolor:pink", price: 500 },
  { id: "home:sofa", price: 1200 },
  { id: "home:beanbag", price: 900 },
  { id: "home:tea", price: 900 },
  { id: "home:monstera", price: 900 },
  { id: "home:candles", price: 600 },
  { id: "wall:pink", price: 550 },
  { id: "pattern:dots", price: 600 },
];
const tabOf = (label: string) => SHOP_TABS.find(tab => tab.label === label)!;
const browse = (label: string, { owned = [], isUnownedOnly = false, kind }: { owned?: string[]; isUnownedOnly?: boolean; kind?: "living" | "green" | "small" } = {}) =>
  browseTab(shop, tabOf(label), new Set(owned), { isUnownedOnly, kind });
const idsOf = ({ sections }: ReturnType<typeof browse>) => sections.map(section => section.items.map(item => item.id));

describe("상점 분류", () => {
  it("외형에서 여는 색은 어느 분류에도 넣지 않는다", () => {
    expect(SHOP_TABS.flatMap(tab => itemsInTab(shop, tab)).map(item => item.id)).not.toContain("hatcolor:pink");
    expect(idsOf(browse("모자"))).toEqual([["hat:flower", "hat:cap"]]);
  });

  it("last에 든 것은 순서를 지킨 채 묶음마다 맨 뒤로 보낸다", () => {
    const last = new Set(["hat:flower", "wall:pink", "home:sofa"]);
    const sorted = (label: string) => idsOf(browseTab(shop, tabOf(label), last, { isUnownedOnly: false, last }));
    expect(sorted("모자")).toEqual([["hat:cap", "hat:flower"]]);
    expect(sorted("벽지")).toEqual([["pattern:dots", "wall:pink"]]);
    expect(sorted("가구").map(ids => ids.includes("home:sofa") && ids.at(-1))).toContain("home:sofa");
  });

  it("벽지 분류는 벽지 색과 무늬를 한 묶음으로 보여 준다", () => {
    expect(idsOf(browse("벽지"))).toEqual([["wall:pink", "pattern:dots"]]);
  });

  it("가구와 오브제를 종류별로 묶고 상품이 없는 종류는 뺀다", () => {
    const furniture = browse("가구");
    expect(furniture.kinds).toEqual(["living", "green"]);
    expect(idsOf(furniture)).toEqual([["home:sofa", "home:beanbag", "home:tea"], ["home:monstera"]]);
    expect(browse("오브제").kinds).toEqual(["small"]);
  });

  it("종류를 고르면 그 종류만 남긴다", () => {
    expect(idsOf(browse("가구", { kind: "green" }))).toEqual([["home:monstera"]]);
  });

  it("분류에 없는 종류를 받으면 전체를 보여 준다", () => {
    const furniture = browse("가구", { kind: "small" });
    expect(furniture.kind).toBeUndefined();
    expect(furniture.sections).toHaveLength(2);
  });

  it("앞에서부터 정한 개수만 남기고 뒤에 남는 종류는 뺀다", () => {
    const { sections } = browse("가구");
    expect(takeItems(sections, 1).map(section => section.items.map(item => item.id))).toEqual([["home:sofa"]]);
    expect(takeItems(sections, 4).map(section => section.items.map(item => item.id))).toEqual([["home:sofa", "home:beanbag", "home:tea"], ["home:monstera"]]);
    expect(takeItems(sections, 9)).toEqual(sections);
  });

  it("안 가진 것만 보면 다 모은 종류는 목록에서 빠지고 종류 고르기에는 남는다", () => {
    const furniture = browse("가구", { owned: ["home:beanbag", "home:monstera"], isUnownedOnly: true });
    expect(idsOf(furniture)).toEqual([["home:sofa", "home:tea"]]);
    expect(furniture.kinds).toEqual(["living", "green"]);
    expect(browse("모자", { owned: ["hat:flower", "hat:cap"], isUnownedOnly: true }).sections).toEqual([]);
  });
});

describe("담은 것 요약", () => {
  const summarize = (picks: string[], { owned = [], inUse = [], giftOwned = [], points = 10_000 }: { owned?: string[]; inUse?: string[]; giftOwned?: string[]; points?: number } = {}) =>
    summarizePicks(shop, picks, { owned: new Set(owned), inUse: new Set(inUse), giftOwned: new Set(giftOwned), points });

  it("가진 것은 값에서 빼고 안 가진 것만 산다", () => {
    const summary = summarize(["hat:cap", "home:sofa"], { owned: ["hat:cap"] });
    expect(summary.items.map(item => item.id)).toEqual(["hat:cap", "home:sofa"]);
    expect(summary.toBuy.map(item => item.id)).toEqual(["home:sofa"]);
    expect(summary).toMatchObject({ cost: 1200, lacks: 0, useLabel: "꾸미기" });
  });

  it("모두 가진 것이면 값이 들지 않는다", () => {
    expect(summarize(["hat:cap"], { owned: ["hat:cap"], points: 0 })).toMatchObject({ toBuy: [], cost: 0, lacks: 0, useLabel: "입히기" });
    expect(summarize(["home:sofa"], { owned: ["home:sofa"], points: 0 })).toMatchObject({ toBuy: [], cost: 0, lacks: 0, useLabel: "놓기" });
  });

  it("이미 쓰는 것만 담으면 입히거나 놓을 것이 없다", () => {
    const summary = summarize(["hat:cap"], { owned: ["hat:cap"], inUse: ["hat:cap"] });
    expect(summary.useLabel).toBeUndefined();
    expect(summary.canGift).toBe(true);
  });

  it("이미 쓰는 것만 담으면 무엇을 담았는지에 맞춰 말한다", () => {
    const text = (...ids: string[]) => inUseTextOf(ids.map(id => ({ id, price: 0 })));
    expect(text("hat:cap", "glasses:round")).toBe("이미 쓰고 있어요");
    expect(text("top:hoodie")).toBe("이미 입고 있어요");
    expect(text("held:icecream")).toBe("이미 들고 있어요");
    expect(text("home:sofa", "wall:pink")).toBe("이미 놓여 있어요");
    expect(text("hat:cap", "home:sofa")).toBe("모두 이미 쓰고 있어요");
  });

  it("선물은 상대가 내 캐릭터에게 해 줄 수 있는 일로 설명한다", () => {
    const note = (...ids: string[]) => giftNoteOf(ids.map(id => ({ id, price: 0 })), "도윤");
    expect(note("hat:cap", "held:icecream")).toBe("도윤님이 내 캐릭터에게 입혀 줄 수 있어요");
    expect(note("home:sofa", "wall:pink")).toBe("도윤님이 내 캐릭터 방에 놓아 줄 수 있어요");
    expect(note("hat:cap", "home:sofa")).toBe("도윤님이 내 캐릭터와 방을 꾸며 줄 수 있어요");
  });

  it("이미 쓰는 것이 섞이면 새로 입히거나 놓을 것으로 이름을 정한다", () => {
    expect(summarize(["hat:cap", "home:sofa"], { owned: ["hat:cap"], inUse: ["hat:cap"] }).useLabel).toBe("놓기");
  });

  it("선물은 상대 캐릭터가 가진 것도 값을 모두 더한다", () => {
    expect(summarize(["hat:cap", "home:sofa"], { owned: ["hat:cap"] })).toMatchObject({ cost: 1200, canGift: true, giftCost: 1750 });
  });

  it("내 캐릭터가 가진 것이 하나라도 있으면 선물하지 못한다", () => {
    expect(summarize(["hat:cap", "home:sofa"], { giftOwned: ["hat:cap"] }).canGift).toBe(false);
    expect(summarize([]).canGift).toBe(false);
  });

  it("실타래가 모자라면 모자라는 만큼 알려 준다", () => {
    expect(summarize(["home:sofa", "hat:cap"], { points: 1000 }).lacks).toBe(750);
  });
});

describe("하의를 덮는 상의", () => {
  it("담은 것까지 입은 모습으로 하의가 가려지는지 본다", () => {
    expect(bottomCoverOf(DEFAULT_CHARACTER, ["bottom:jeans"])).toBeUndefined();
    expect(bottomCoverOf(DEFAULT_CHARACTER, ["bottom:jeans", "top:dress"])).toBe("원피스");
    const dressed = { ...DEFAULT_CHARACTER, top: ["raincoat", "#f6cf5f"] as [string, string] };
    expect(bottomCoverOf(dressed, ["home:sofa"])).toBe("우비");
    expect(bottomCoverOf(dressed, ["bottom:jeans", "top:hoodie"])).toBeUndefined();
  });
});

describe("새 상품", () => {
  const added: IShopItem[] = [...shop, { id: "hat:beanie", price: 550 }, { id: "home:lamp", price: 600 }, { id: "hatcolor:sky", price: 500 }];

  it("처음 온 기기에서는 지금 파는 것을 모두 본 것으로 치고 새것을 알리지 않는다", () => {
    expect(unseenIdsOf(shop, undefined).size).toBe(0);
    expect(unseenIdsOf(shop, seenAfter(shop, undefined, tabOf("모자"))).size).toBe(0);
  });

  it("그 뒤에 늘어난 것만 새것이고 외형에서 여는 색은 알리지 않는다", () => {
    const seen = seenAfter(shop, undefined, undefined);
    expect([...unseenIdsOf(added, seen)]).toEqual(["hat:beanie", "home:lamp"]);
  });

  it("펼쳐 본 분류의 것만 본 것으로 남긴다", () => {
    const seen = seenAfter(added, seenAfter(shop, undefined, undefined), tabOf("모자"));
    expect([...unseenIdsOf(added, seen)]).toEqual(["home:lamp"]);
  });

  it("기타처럼 상품이 없는 분류를 봐도 그대로 둔다", () => {
    const seen = seenAfter(shop, undefined, undefined);
    expect(seenAfter(added, seen, undefined)).toEqual(seen);
  });
});
