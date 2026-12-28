import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getQuestion, listQuestions } from "./api";

export const questionListQuery = (q: string, archived: boolean) =>
  infiniteQueryOptions({
    queryKey: queryKeys.questions(q, archived),
    queryFn: ({ pageParam }) => listQuestions(q, archived, pageParam),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
  });

export const useQuestions = (q: string, archived: boolean) => useInfiniteQuery({ ...questionListQuery(q, archived), placeholderData: keepPreviousData });

/** 질문 화면과 채팅의 질문 카드, 메시지에 붙은 질문이 같은 캐시를 쓴다. 상대의 답과 새 메시지는 ChangeWatcher가 알려 줄 때 다시 받는다 */
export const useQuestion = (id: string) => useQuery({ queryKey: queryKeys.question(id), queryFn: () => getQuestion(id) });
