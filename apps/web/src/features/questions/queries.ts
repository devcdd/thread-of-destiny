import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getQuestion, listQuestions } from "./api";

export const useQuestions = (q: string, archived: boolean) =>
  useQuery({ queryKey: queryKeys.questions(q, archived), queryFn: () => listQuestions(q, archived), placeholderData: keepPreviousData });

/** 질문 화면과 대화 화면이 같은 캐시를 쓴다. 상대의 답과 새 메시지는 ChangeWatcher가 알려 줄 때 다시 받는다 */
export const useQuestion = (id: string) => useQuery({ queryKey: queryKeys.question(id), queryFn: () => getQuestion(id) });
