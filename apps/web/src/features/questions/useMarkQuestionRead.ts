import { useEffect, useRef, useState } from "react";
import { type IQuestion } from "./api";
import { useReadQuestionMutation } from "./mutations";
import { readMarkOf, type TSeenMessages } from "./questionStatus";

/**
 * 질문이나 그 대화를 열어 둔 동안 화면에 보인 새 대화를 본 것으로 적는다. 열어 둔 사이에 온 메시지도 받는 대로 적는다.
 * 아직 못 본 새 대화 수를 돌려준다. 이 화면을 연 뒤로 본 것으로 적은 수도 화면을 떠날 때까지 그대로 센다
 */
export const useMarkQuestionRead = (question: IQuestion | undefined, seen: TSeenMessages) => {
  const { mutate } = useReadQuestionMutation();
  const attemptedRef = useRef<string>(undefined);
  const [markedCount, setMarkedCount] = useState(0);
  useEffect(() => {
    const lastId = readMarkOf(question, attemptedRef.current, seen);
    if (!question || !lastId) return;
    attemptedRef.current = lastId;
    const count = question.unreadCount ?? 0;
    mutate({ id: question.id }, { onSuccess: () => setMarkedCount(marked => marked + count) });
  }, [question, seen, mutate]);
  // 본 것으로 적는 요청이 끝나기 전에는 아직 적지 않은 수가, 끝난 뒤에는 적은 수가 크다. 더하면 늦게 온 예전 응답이 섞였을 때 두 번 센다.
  return Math.max(markedCount, question?.unreadCount ?? 0);
};
