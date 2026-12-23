import type { IGiftItem } from "./api";

export interface IGiftGroup {
  /** 갈래 이름. 서버가 갈래를 보내지 않았으면 빈 문자열 */
  name: string;
  items: IGiftItem[];
}

/** 상점에서 가장 싼 선물의 값. 상점이 비었으면 undefined */
export const cheapestGiftPrice = (catalog: IGiftItem[]) => (catalog.length > 0 ? Math.min(...catalog.map(item => item.price)) : undefined);

/** 상점 목록을 순서를 지키며 갈래별로 묶는다. 갈래가 없는 목록은 한 묶음이 된다 */
export const groupGifts = (catalog: IGiftItem[]): IGiftGroup[] => {
  const groups: IGiftGroup[] = [];
  for (const item of catalog) {
    const name = item.group ?? "";
    const last = groups.at(-1);
    if (last && last.name === name) last.items.push(item);
    else groups.push({ name, items: [item] });
  }
  return groups;
};
