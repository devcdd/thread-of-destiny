import { storage } from "@/shared/lib/storage";

const DAY_SWIPE_HINT_KEY = "tod.daySwipeHintSeen";

/** 끄적끄적을 좌우로 밀면 날짜를 넘긴다는 안내를 이 기기에서 이미 보여 줬는지 */
export const hasSeenDaySwipeHint = () => storage.get(DAY_SWIPE_HINT_KEY) === "true";

export const markDaySwipeHintSeen = () => storage.set(DAY_SWIPE_HINT_KEY, "true");
