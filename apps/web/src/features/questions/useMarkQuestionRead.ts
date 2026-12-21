import { useEffect, useRef, useState } from "react";
import { type IQuestion } from "./api";
import { useReadQuestionMutation } from "./mutations";
import { readMarkOf } from "./questionStatus";

/**
 * 질문이나 그 대화를 열어 둔 동안 상대가 남긴 새 대화를 본 것으로 적는다. 열어 둔 사이에 온 메시지도 받는 대로 적는다.
 * 이 화면을 연 뒤로 받은 새 대화 수를 돌려준다
 */
export const useMarkQuestionRead = (question: IQuestion | undefined) => {
  const { mutate } = useReadQuestionMutation();
  const attemptedRef = useRef<string>(undefined);
  const [markedCount, setMarkedCount] = useState(0);
  useEffect(() => {
    const lastId = readMarkOf(question, attemptedRef.current);
    if (!question || !lastId) return;
    attemptedRef.current = lastId;
    const count = question.unreadCount ?? 0;
    mutate({ id: question.id }, { onSuccess: () => setMarkedCount(marked => marked + count) });
  }, [question, mutate]);
  // 본 것으로 적는 요청이 끝나기 전에는 아직 적지 않은 수가, 끝난 뒤에는 적은 수가 크다. 더하면 늦게 온 예전 응답이 섞였을 때 두 번 센다.
  return Math.max(markedCount, question?.unreadCount ?? 0);
};
