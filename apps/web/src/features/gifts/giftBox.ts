import type { IGiftItem, IReceivedGifts, TGiftKind } from "./api";

export interface IGiftKindCount {
  item: IGiftItem;
  /** 쓰지 않고 남은 수 */
  left: number;
  /** 쓴 것까지 센 받은 수 */
  received: number;
}

/** 상점의 종류마다 몇 개를 받았고 몇 개가 남았는지. 상점 순서를 지킨다 */
export const kindCountsOf = (catalog: IGiftItem[], { gifts, receivedCounts = {} }: IReceivedGifts): IGiftKindCount[] => {
  const left = new Map<TGiftKind, number>();
  for (const gift of gifts) left.set(gift.kind, (left.get(gift.kind) ?? 0) + 1);
  return catalog.map(item => {
    const count = left.get(item.kind) ?? 0;
    return { item, left: count, received: Math.max(count, receivedCounts[item.kind] ?? 0) };
  });
};

/** 쓴 것까지 센 받은 선물 수. 상점에서 뺀 선물도 센다 */
export const receivedTotalOf = ({ gifts, receivedCounts = {} }: IReceivedGifts) =>
  Math.max(
    gifts.length,
    Object.values(receivedCounts).reduce((total, count) => total + count, 0),
  );
