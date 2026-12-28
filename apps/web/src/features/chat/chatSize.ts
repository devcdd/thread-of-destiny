import { useState } from "react";
import { storage } from "@/shared/lib/storage";

export type TChatSize = "small" | "medium" | "large";

/** scale은 메시지 목록의 글자 크기(rem)다. 말풍선과 카드의 여백과 폭도 em이라 같이 바뀐다 */
export const CHAT_SIZES: { id: TChatSize; label: string; scale: number }[] = [
  { id: "small", label: "작게", scale: 0.85 },
  { id: "medium", label: "중간", scale: 1 },
  { id: "large", label: "크게", scale: 1.18 },
];

const CHAT_SIZE_KEY = "tod.chatSize";

const findChatSize = (id: string | null) => CHAT_SIZES.find(size => size.id === id) ?? CHAT_SIZES[1]!;

/** 글자 크기처럼 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const useChatSize = () => {
  const [size, setSize] = useState(() => findChatSize(storage.get(CHAT_SIZE_KEY)));
  const pick = (id: TChatSize) => {
    storage.set(CHAT_SIZE_KEY, id);
    setSize(findChatSize(id));
  };
  return [size, pick] as const;
};
