import { useCallback, useState } from "react";
import { addDays } from "@/shared/lib/dates";
import { storage } from "@/shared/lib/storage";
import type { IEntry } from "./api";

/** 이 기기에서 연 상대 글. since는 이 기록을 시작한 때(ISO)로, 그 전에 쓴 글은 모두 본 것으로 친다 */
export interface ISeenEntries {
  since: string;
  ids: string[];
}

// 오늘과 어제 글만 새 글로 알려서 최근 것만 있으면 된다.
const KEEP = 10;

export const startSeenEntries = (now = new Date()): ISeenEntries => ({ since: now.toISOString(), ids: [] });

export const withSeenEntry = (seen: ISeenEntries, id: string): ISeenEntries => ({ ...seen, ids: [id, ...seen.ids.filter(each => each !== id)].slice(0, KEEP) });

/** 이 기기에서 아직 열지 않은 오늘이나 어제 글인지. 본 뒤에 고친 글은 새 글로 치지 않는다 */
export const isNewEntry = (seen: ISeenEntries, entry: Pick<IEntry, "id" | "day" | "createdAt">, today: string) =>
  entry.day >= addDays(today, -1) && Date.parse(entry.createdAt) > Date.parse(seen.since) && !seen.ids.includes(entry.id);

const keyOf = (userId: string) => `tod.seenEntries.${userId}`;

const read = (userId: string) => {
  const stored = storage.getJson<ISeenEntries>(keyOf(userId));
  if (stored) return stored;
  const started = startSeenEntries();
  storage.setJson(keyOf(userId), started);
  return started;
};

/** 이 기기에서 연 상대 글과, 글을 열었다고 적는 함수. 화면이 사라지면서 불러도 기기에는 남는다 */
export const useSeenEntries = (userId: string) => {
  const [seen, setSeen] = useState(() => read(userId));
  const markSeen = useCallback(
    (id: string) => {
      const next = withSeenEntry(read(userId), id);
      storage.setJson(keyOf(userId), next);
      setSeen(next);
    },
    [userId],
  );
  return [seen, markSeen] as const;
};
