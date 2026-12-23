import { useState } from "react";
import { storage } from "@/shared/lib/storage";

const SEEN_RESULT_KEY = "tod.balanceSeenResult";

/** 결과에서 본 것 가운데 가장 늦게 열린 때. 이 기기에서 밸런스게임을 연 적이 없으면 null이다 */
export const useSeenResultAt = () => {
  const [seenAt, setSeenAt] = useState(() => storage.get(SEEN_RESULT_KEY));
  const remember = (openedAt: string) => {
    setSeenAt(openedAt);
    storage.set(SEEN_RESULT_KEY, openedAt);
  };
  return [seenAt, remember] as const;
};
