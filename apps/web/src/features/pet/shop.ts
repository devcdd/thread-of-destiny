import { FURNITURE_ZONES, type TFurnitureZone } from "./home";
import { HOME_TABS, splitItem, WEAR_TABS, type IShopTab } from "./wardrobe";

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
  const shown = items.filter(item => !(filter.isUnownedOnly && owned.has(item.id)) && (!zone || zoneOf(item) === zone));
  const sections: IShopSection[] = tab.zones ? zones.map(each => ({ zone: each, items: shown.filter(item => zoneOf(item) === each) })) : [{ items: shown }];
  return { zones, zone, sections: sections.filter(section => section.items.length > 0) };
};
