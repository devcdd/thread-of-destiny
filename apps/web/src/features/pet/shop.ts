import { FURNITURE_ZONES, type TFurnitureZone } from "./home";
import { TOP_LABELS, TOPS_WITHOUT_BOTTOM } from "./options";
import type { ICharacterSpec } from "./parts.js";
import { applyItem, HOME_TABS, isHomeSlot, splitItem, WEAR_TABS, type IShopTab } from "./wardrobe";

export interface IShopItem {
  id: string;
  price: number;
}

/** 상점의 분류. 캐릭터에 입히는 것 다음에 방에 놓는 것이 이어진다 */
export const SHOP_TABS: IShopTab[] = [...WEAR_TABS, ...HOME_TABS];

/** 가구와 오브제가 놓이는 자리. 옷이나 벽지처럼 자리가 없는 상품이면 undefined다 */
const zoneOf = ({ id }: IShopItem) => {
  const { slot, part } = splitItem(id);
  return slot === "home" ? FURNITURE_ZONES[part] : undefined;
};

/** 분류에 드는 상품. 가구와 오브제는 상점 칸이 같아서 놓이는 자리로 가른다 */
export const itemsInTab = (shop: IShopItem[], { slots, zones }: IShopTab) =>
  shop.filter(item => slots.includes(splitItem(item.id).slot) && (!zones || zones.includes(zoneOf(item)!)));

export interface IShopFilter {
  isUnownedOnly: boolean;
  /** 이 자리 것만 본다. 분류에 없는 자리면 무시한다 */
  zone?: TFurnitureZone;
  /** 묶음마다 맨 뒤로 보낼 상품의 id */
  last?: ReadonlySet<string>;
}

export interface IShopSection {
  zone?: TFurnitureZone;
  items: IShopItem[];
}

/** 분류 하나를 좁혀서 자리별로 묶는다. zones는 상품이 있는 자리라서 좁혀도 줄지 않는다 */
export const browseTab = (shop: IShopItem[], tab: IShopTab, owned: ReadonlySet<string>, filter: IShopFilter) => {
  const items = itemsInTab(shop, tab);
  const zones = tab.zones?.filter(zone => items.some(item => zoneOf(item) === zone)) ?? [];
  const zone = zones.find(each => each === filter.zone);
  const isLast = ({ id }: IShopItem) => Number(filter.last?.has(id) ?? false);
  const shown = items.filter(item => !(filter.isUnownedOnly && owned.has(item.id)) && (!zone || zoneOf(item) === zone)).sort((a, b) => isLast(a) - isLast(b));
  const sections: IShopSection[] = tab.zones ? zones.map(each => ({ zone: each, items: shown.filter(item => zoneOf(item) === each) })) : [{ items: shown }];
  return { zones, zone, sections: sections.filter(section => section.items.length > 0) };
};

/** 앞에서부터 상품 count개까지만 남긴다 */
export const takeItems = (sections: IShopSection[], count: number): IShopSection[] => {
  const taken: IShopSection[] = [];
  let left = count;
  for (const section of sections) {
    if (left <= 0) break;
    taken.push({ ...section, items: section.items.slice(0, left) });
    left -= section.items.length;
  }
  return taken;
};

/** 옷은 입히고 방 물건은 놓는다. 둘이 섞이면 꾸미기로 묶어 부른다 */
const useLabelOf = (items: IShopItem[]) => {
  const homeCount = items.filter(({ id }) => isHomeSlot(splitItem(id).slot)).length;
  return homeCount === 0 ? "입히기" : homeCount === items.length ? "놓기" : "꾸미기";
};

/** 선물하면 어떻게 되는지. 선물은 화면에 보이는 상대 캐릭터가 아니라 상대가 키우는 내 캐릭터가 쓴다 */
export const giftNoteOf = (items: IShopItem[], partnerName: string) =>
  ({
    입히기: `${partnerName}님이 내 캐릭터에게 입혀 줄 수 있어요`,
    놓기: `${partnerName}님이 내 캐릭터 방에 놓아 줄 수 있어요`,
    꾸미기: `${partnerName}님이 내 캐릭터와 방을 꾸며 줄 수 있어요`,
  })[useLabelOf(items)];

/** 이미 쓰고 있는 상품을 두고 하는 말. 뒤에 "있음"이나 "있어요"를 붙인다 */
export const inUseWordOf = (id: string) => {
  const { slot } = splitItem(id);
  if (isHomeSlot(slot)) return "놓여";
  if (slot === "held") return "들고";
  return slot === "hat" || slot === "glasses" ? "쓰고" : "입고";
};

/** 담은 것을 모두 이미 쓰고 있어서 할 일이 없을 때 하는 말 */
export const inUseTextOf = (items: IShopItem[]) => {
  const words = new Set(items.map(({ id }) => inUseWordOf(id)));
  return words.size === 1 ? `이미 ${[...words][0]} 있어요` : "모두 이미 쓰고 있어요";
};

/** 담은 것까지 입었을 때 하의를 덮어 가리는 상의의 이름. 하의가 보이면 undefined다 */
export const bottomCoverOf = (spec: ICharacterSpec, picks: string[]) => {
  const [top] = picks.reduce(applyItem, spec).top;
  return TOPS_WITHOUT_BOTTOM.has(top) ? TOP_LABELS[top] : undefined;
};

const priceOf = (items: IShopItem[]) => items.reduce((sum, { price }) => sum + price, 0);

export interface IPickSummary {
  /** 담은 순서대로 늘어놓은 상품 */
  items: IShopItem[];
  /** 아직 없어서 사야 하는 것 */
  toBuy: IShopItem[];
  cost: number;
  /** 사기에 모자라는 실타래. 넉넉하면 0이다 */
  lacks: number;
  /** 상대 캐릭터에게 해 줄 일. 이미 쓰는 것만 담아서 바뀔 것이 없으면 undefined다 */
  useLabel?: "입히기" | "놓기" | "꾸미기";
  /** 내 캐릭터에게 이미 있는 것이 섞이면 서버가 선물을 받지 않는다 */
  canGift: boolean;
  /** 상대 캐릭터가 가진 것이어도 선물은 새로 사서 보내므로 모두 더한다 */
  giftCost: number;
}

/** 담은 것으로 할 수 있는 일과 값. owned와 inUse는 상대 캐릭터가 가진 것과 지금 쓰는 것, giftOwned는 내 캐릭터가 가진 것이다 */
export const summarizePicks = (
  shop: IShopItem[],
  picks: string[],
  { owned, inUse, giftOwned, points }: { owned: ReadonlySet<string>; inUse: ReadonlySet<string>; giftOwned: ReadonlySet<string>; points: number },
): IPickSummary => {
  const items = picks.flatMap(id => shop.find(item => item.id === id) ?? []);
  const toBuy = items.filter(({ id }) => !owned.has(id));
  const toUse = items.filter(({ id }) => !owned.has(id) || !inUse.has(id));
  const cost = priceOf(toBuy);
  return {
    items,
    toBuy,
    cost,
    lacks: Math.max(0, cost - points),
    useLabel: toUse.length > 0 ? useLabelOf(toUse) : undefined,
    canGift: items.length > 0 && items.every(({ id }) => !giftOwned.has(id)),
    giftCost: priceOf(items),
  };
};

/** 아직 안 본 상품의 id. seen이 없으면 처음 온 기기라서 새것으로 치지 않는다. 분류에 없는 색은 상점에서 볼 수 없어서 뺀다 */
export const unseenIdsOf = (shop: IShopItem[], seen: ReadonlySet<string> | undefined): ReadonlySet<string> => {
  const shown = SHOP_TABS.flatMap(tab => itemsInTab(shop, tab)).map(({ id }) => id);
  return new Set(seen ? shown.filter(id => !seen.has(id)) : []);
};

/** tab을 펼쳐 본 뒤에 본 것으로 남길 id. 처음 온 기기면 지금 파는 것을 모두 본 것으로 친다 */
export const seenAfter = (shop: IShopItem[], seen: ReadonlySet<string> | undefined, tab: IShopTab | undefined): ReadonlySet<string> =>
  new Set([...(seen ?? shop.map(({ id }) => id)), ...(tab ? itemsInTab(shop, tab).map(({ id }) => id) : [])]);
