import { useState } from "react";
import { storage } from "@/shared/lib/storage";

const SKIPPED_KEY = "tod.balanceSkipped";
const SEEN_TURNS_KEY = "tod.balanceSeenTurns";
const SEEN_RESULT_KEY = "tod.balanceSeenResult";

const readIds = (key: string) => {
  const saved = storage.getJson<unknown>(key);
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
};

const useIds = (key: string) => {
  const [ids, setIds] = useState(() => readIds(key));
  const remember = (next: string[]) => {
    setIds(next);
    storage.setJson(key, next);
  };
  return [ids, remember] as const;
};

/** 건너뛴 게임의 id를 건너뛴 순서대로 이 기기에서 기억한다. 화면을 떠났다 와도 맨 앞에 다시 나오지 않게 한다 */
export const useSkippedGames = () => useIds(SKIPPED_KEY);

/** 상대가 먼저 골라 내 차례가 된 게임 가운데 이 기기에서 밸런스게임을 열어 알고 있는 것의 id */
export const useSeenTurns = () => useIds(SEEN_TURNS_KEY);

/** 결과에서 본 것 가운데 가장 늦게 열린 때. 이 기기에서 밸런스게임을 연 적이 없으면 null이다 */
export const useSeenResultAt = () => {
  const [seenAt, setSeenAt] = useState(() => storage.get(SEEN_RESULT_KEY));
  const remember = (openedAt: string) => {
    setSeenAt(openedAt);
    storage.set(SEEN_RESULT_KEY, openedAt);
  };
  return [seenAt, remember] as const;
};

/** 밸런스게임 화면 밖에서 읽는다. 그 화면이 저장한 값을 따라가게 그릴 때마다 읽는다 */
export const readBalanceSeen = () => ({ turns: readIds(SEEN_TURNS_KEY), resultAt: storage.get(SEEN_RESULT_KEY) });
