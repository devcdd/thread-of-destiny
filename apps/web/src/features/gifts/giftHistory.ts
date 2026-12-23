import type { IGift, IPetGiftRecord } from "./api";

/** 주고받은 기록의 한 줄. 연인 키우기 상점에서 한꺼번에 선물한 물건은 한 줄에 모은다 */
export type THistoryRow = { type: "gift"; item: IGift } | { type: "pet"; item: IPetGiftRecord; items: IPetGiftRecord[] };

// 서버가 두 종류를 최근 것부터 이만큼씩 준다(giftListMax). 섞은 뒤에도 이만큼만 보여야 한쪽만 더 오래된 것까지 나오지 않는다.
export const HISTORY_MAX = 100;

/** 그 줄에 든 선물의 id */
export const rowIdsOf = (row: THistoryRow) => (row.type === "pet" ? row.items.map(({ id }) => id) : [row.item.id]);

export const historyOf = (gifts: IGift[], petGifts: IPetGiftRecord[] = []): THistoryRow[] => {
  const all = [...gifts.map(item => ({ type: "gift" as const, item })), ...petGifts.map(item => ({ type: "pet" as const, item }))]
    .sort((a, b) => Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt))
    .slice(0, HISTORY_MAX);
  const rows: THistoryRow[] = [];
  for (const each of all) {
    const last = rows.at(-1);
    if (each.type === "gift") rows.push(each);
    else if (last?.type === "pet" && last.item.fromMe === each.item.fromMe && last.item.createdAt === each.item.createdAt) last.items.push(each.item);
    else rows.push({ ...each, items: [each.item] });
  }
  return rows;
};
