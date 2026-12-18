import type { IInboxItem } from "./api";

/** 지웠다 되돌린 소식을 받은 시각 자리에 다시 끼운다. 목록은 최근 것부터이고, 이미 있으면 겹쳐 넣지 않는다 */
export const putBackInboxItem = (items: readonly IInboxItem[], item: IInboxItem) =>
  [...items.filter(each => each.id !== item.id), item].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
