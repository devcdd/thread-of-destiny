import type { IInboxItem } from "./api";

/** 지웠다 되돌린 소식을 받은 시각 자리에 다시 끼운다. 목록은 최근 것부터이고, 이미 있으면 겹쳐 넣지 않는다 */
export const putBackInboxItems = (items: readonly IInboxItem[], restored: readonly IInboxItem[]) => {
  const ids = new Set(restored.map(item => item.id));
  return [...items.filter(each => !ids.has(each.id)), ...restored].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
};

export interface IRemovedItem {
  item: IInboxItem;
  /** 지운 때(ms) */
  at: number;
}

// 되돌리기 토스트가 떠 있는 동안과 사라진 직후까지 이어서 지우면 한 묶음으로 본다.
const SAME_BATCH_MS = 6000;
// 서버는 지운 지 1분이 지나면 되돌리지 못한다(core의 inboxRestoreWindow). 토스트를 보고 누를 시간을 뺀다.
const RESTORABLE_MS = 50_000;

/** 되돌리기 한 번에 같이 되돌릴 소식에 방금 지운 것을 더한다. 이어서 지운 것이 아니면 새로 시작하고, 서버가 되돌리지 못할 만큼 오래된 것은 뺀다 */
export const removedBatchOf = (batch: readonly IRemovedItem[], item: IInboxItem, now: number): IRemovedItem[] => {
  const last = batch.at(-1);
  const kept = last && now - last.at < SAME_BATCH_MS ? batch.filter(each => now - each.at < RESTORABLE_MS) : [];
  return [...kept, { item, at: now }];
};
