import type { IGift, IPetItemGift, IPointGrant, IUnseenGifts } from "./api";

/** 열어 볼 것 하나. 받은 선물, 운영자가 준 실타래, 상점에서 받은 연인 키우기 선물 묶음이다 */
export type TUnopened =
  | { type: "gift"; item: IGift }
  | { type: "grant"; item: IPointGrant }
  | { type: "pet"; item: IPetItemGift; items: IPetItemGift[] };

/** 이미 닫은 것을 빼고 먼저 받은 것부터 늘어놓는다. 연인 키우기 선물은 상점에서 한 번에 여러 개를 보낼 수 있어서 한 줄로 묶는다 */
export const unopenedOf = (data: IUnseenGifts | undefined, closedIds: ReadonlySet<string>): TUnopened[] => {
  const isOpen = ({ id }: { id: string }) => !closedIds.has(id);
  const petGifts = (data?.petGifts ?? []).filter(isOpen);
  const unopened: TUnopened[] = [
    ...(data?.grants ?? []).filter(isOpen).map(item => ({ type: "grant" as const, item })),
    ...(data?.gifts ?? []).filter(isOpen).map(item => ({ type: "gift" as const, item })),
    ...(petGifts[0] ? [{ type: "pet" as const, item: petGifts[0], items: petGifts }] : []),
  ];
  return unopened.sort((a, b) => a.item.createdAt.localeCompare(b.item.createdAt));
};

/** 창을 닫을 때 열어 본 것으로 적을 id */
export const seenIdsOf = (opened: readonly TUnopened[]) => ({
  giftIds: opened.filter(({ type }) => type === "gift").map(({ item }) => item.id),
  grantIds: opened.filter(({ type }) => type === "grant").map(({ item }) => item.id),
  petGiftIds: opened.flatMap(each => (each.type === "pet" ? each.items.map(({ id }) => id) : [])),
});
