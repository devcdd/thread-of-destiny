import { useEffect, useRef } from "react";
import { readSeqOf, type IChatState } from "./chatState";
import { useReadChatMutation } from "./mutations";

/** 채팅을 보고 있는 동안 상대가 보낸 것을 읽었다고 알린다 */
export const useMarkChatRead = (chat: IChatState | undefined, myId: string, isVisible: boolean) => {
  const { mutate: markRead } = useReadChatMutation();
  const readSeq = readSeqOf(chat, myId);
  const triedRef = useRef(0);
  useEffect(() => {
    // 실패한 차례를 다시 그릴 때마다 되풀이해서 보내지 않는다. 다음 말이 오거나 화면을 다시 열면 보낸다.
    if (!isVisible || readSeq === undefined || triedRef.current === readSeq) return;
    triedRef.current = readSeq;
    markRead(readSeq);
  }, [isVisible, readSeq, markRead]);
  useEffect(() => {
    if (!isVisible) triedRef.current = 0;
  }, [isVisible]);
};
