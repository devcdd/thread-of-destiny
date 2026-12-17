import { useMutation, useQueryClient } from "@tanstack/react-query";
import { addQuestionMessage, addQuestionOption, answerQuestion, archiveQuestion, createQuestion, pinQuestion, pokeQuestion, type IQuestion } from "./api";
import { ApiError } from "@/shared/api/client";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";

/** 서버가 돌려준 질문은 캐시에 그대로 넣고, 목록과 앱바 배지는 다시 받는다 */
const useStoreQuestion = () => {
  const client = useQueryClient();
  const invalidate = useInvalidate();
  return (next: IQuestion) => {
    client.setQueryData(queryKeys.question(next.id), next);
    void invalidate.questions();
  };
};

/** 질문 화면에서 답하거나 바꾸는 동작들. 상대가 먼저 바꿔서 막혔으면 지금 상태를 다시 받는다 */
const useQuestionActionMutation = <T extends { id: string }>(mutationFn: (variables: T) => Promise<IQuestion>) => {
  const client = useQueryClient();
  const store = useStoreQuestion();
  return useMutation({
    mutationFn,
    onSuccess: store,
    onError: (reason, { id }) => {
      if (reason instanceof ApiError && (reason.status === 409 || reason.status === 403)) {
        void client.invalidateQueries({ queryKey: queryKeys.question(id) });
      }
    },
  });
};

export const useCreateQuestionMutation = () => {
  const store = useStoreQuestion();
  return useMutation({ mutationFn: createQuestion, onSuccess: store });
};

export const useAddQuestionMessageMutation = () => {
  const store = useStoreQuestion();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => addQuestionMessage(id, body),
    onSuccess: store,
  });
};

export const useAnswerQuestionMutation = () =>
  useQuestionActionMutation(({ id, answer }: { id: string; answer: Parameters<typeof answerQuestion>[1] }) => answerQuestion(id, answer));

export const useAddQuestionOptionMutation = () =>
  useQuestionActionMutation(({ id, label }: { id: string; label: string }) => addQuestionOption(id, label));

export const usePokeQuestionMutation = () => useQuestionActionMutation(({ id }: { id: string }) => pokeQuestion(id));

export const usePinQuestionMutation = () =>
  useQuestionActionMutation(({ id, pinned }: { id: string; pinned: boolean }) => pinQuestion(id, pinned));

export const useArchiveQuestionMutation = () =>
  useQuestionActionMutation(({ id, archived }: { id: string; archived: boolean }) => archiveQuestion(id, archived));
