import { useState } from "react";
import { ownKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";
import type { IPetMood, TPetMoodReply } from "./api";

/** 내 상태에 온 답을 어디까지 확인했는지. 한 번 확인한 답을 들어올 때마다 다시 알리지 않으려고 기기에 둔다 */
const SEEN_KEY = "tod.petMoodReplySeen";

interface ISeenReplies {
  /** 답이 달린 상태를 고른 때 */
  at: string;
  replies: TPetMoodReply[];
}

/** 아직 확인하지 않은 답. 상태를 새로 고르면 앞의 상태에서 확인한 것은 치지 않는다 */
export const freshRepliesOf = (mood: IPetMood | null | undefined, seen: ISeenReplies | undefined) =>
  (mood?.replies ?? []).filter(reply => seen?.at !== mood?.at || !seen?.replies.includes(reply));

/** 내가 고른 상태에 상대가 보낸 답 가운데 새로 온 것 */
export const useReplyNews = (myId: string, mood: IPetMood | null | undefined) => {
  const [seen, setSeen] = useState(() => storage.getJson<ISeenReplies>(ownKeyOf(SEEN_KEY, myId)));
  const confirm = () => {
    if (!mood?.replies) return;
    const next = { at: mood.at, replies: mood.replies };
    storage.setJson(ownKeyOf(SEEN_KEY, myId), next);
    setSeen(next);
  };
  return { news: freshRepliesOf(mood, seen), confirm };
};
