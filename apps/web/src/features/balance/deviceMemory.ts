import { useState } from "react";
import { storage } from "@/shared/lib/storage";

const SKIPPED_KEY = "tod.balanceSkipped";
const SEEN_RESULT_KEY = "tod.balanceSeenResult";

/** 건너뛴 게임의 id를 건너뛴 순서대로 이 기기에서 기억한다. 화면을 떠났다 와도 맨 앞에 다시 나오지 않게 한다 */
export const useSkippedGames = () => {
  const [skipped, setSkipped] = useState<string[]>(() => {
    const saved = storage.getJson<unknown>(SKIPPED_KEY);
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  });
  const remember = (next: string[]) => {
    setSkipped(next);
    storage.setJson(SKIPPED_KEY, next);
  };
  return [skipped, remember] as const;
};

/** 결과에서 본 것 가운데 가장 늦게 열린 때. 이 기기에서 밸런스게임을 연 적이 없으면 null이다 */
export const useSeenResultAt = () => {
  const [seenAt, setSeenAt] = useState(() => storage.get(SEEN_RESULT_KEY));
  const remember = (openedAt: string) => {
    setSeenAt(openedAt);
    storage.set(SEEN_RESULT_KEY, openedAt);
  };
  return [seenAt, remember] as const;
};
