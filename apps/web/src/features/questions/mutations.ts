import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addQuestionMessage,
  addQuestionOption,
  answerLater,
  answerQuestion,
  archiveQuestion,
  createQuestion,
  decideQuestion,
  deleteQuestion,
  deleteQuestionMessage,
  pinQuestion,
  pokeQuestion,
  readQuestion,
  updateQuestion,
  updateQuestionMessage,
  type IQuestion,
} from "./api";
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

// 상대가 먼저 답하거나 질문을 지워서 막힌 응답. 지금 상태를 다시 받아 화면을 맞춘다.
const isStale = (reason: Error) => reason instanceof ApiError && [403, 404, 409].includes(reason.status);

/** 질문 화면에서 답하거나 바꾸는 동작들. 상대가 먼저 바꿔서 막혔으면 지금 상태를 다시 받는다 */
const useQuestionActionMutation = <T extends { id: string }>(mutationFn: (variables: T) => Promise<IQuestion>) => {
  const client = useQueryClient();
  const store = useStoreQuestion();
  return useMutation({
    mutationFn,
    onSuccess: store,
    onError: (reason, { id }) => {
      if (isStale(reason)) void client.invalidateQueries({ queryKey: queryKeys.question(id) });
    },
  });
};

export const useCreateQuestionMutation = () => {
  const store = useStoreQuestion();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: createQuestion,
    onSuccess: question => {
      store(question);
      // 서버가 채팅에 질문 카드를 올린다.
      void invalidate.chat();
    },
  });
};

export const useAddQuestionMessageMutation = () =>
  useQuestionActionMutation(({ id, body }: { id: string; body: string }) => addQuestionMessage(id, body));

export const useUpdateQuestionMessageMutation = () =>
  useQuestionActionMutation(({ id, messageId, body }: { id: string; messageId: string; body: string }) => updateQuestionMessage(id, messageId, body));

export const useDeleteQuestionMessageMutation = () =>
  useQuestionActionMutation(({ id, messageId }: { id: string; messageId: string }) => deleteQuestionMessage(id, messageId));

export const useAnswerQuestionMutation = () =>
  useQuestionActionMutation(({ id, answer }: { id: string; answer: Parameters<typeof answerQuestion>[1] }) => answerQuestion(id, answer));

export const useDecideQuestionMutation = () =>
  useQuestionActionMutation(({ id, ...input }: { id: string } & Parameters<typeof decideQuestion>[1]) => decideQuestion(id, input));

export const useAddQuestionOptionMutation = () =>
  useQuestionActionMutation(({ id, label }: { id: string; label: string }) => addQuestionOption(id, label));

export const useReadQuestionMutation = () => useQuestionActionMutation(({ id }: { id: string }) => readQuestion(id));

export const usePokeQuestionMutation = () => useQuestionActionMutation(({ id }: { id: string }) => pokeQuestion(id));

export const useAnswerLaterMutation = () => useQuestionActionMutation(({ id }: { id: string }) => answerLater(id));

export const usePinQuestionMutation = () =>
  useQuestionActionMutation(({ id, pinned }: { id: string; pinned: boolean }) => pinQuestion(id, pinned));

export const useArchiveQuestionMutation = () =>
  useQuestionActionMutation(({ id, archived }: { id: string; archived: boolean }) => archiveQuestion(id, archived));

export const useUpdateQuestionMutation = () =>
  useQuestionActionMutation(({ id, input }: { id: string; input: Parameters<typeof updateQuestion>[1] }) => updateQuestion(id, input));

export const useDeleteQuestionMutation = () => {
  const client = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteQuestion(id),
    onSuccess: (_, id) => {
      // 지운 화면이 뒤로 빠지는 동안은 그대로 보이게, 지금 다시 받지 않고 다음에 열 때 다시 받게만 해 둔다.
      void client.invalidateQueries({ queryKey: queryKeys.question(id), refetchType: "none" });
      void invalidate.questions();
      void invalidate.chat();
    },
    onError: (reason, id) => {
      if (isStale(reason)) void client.invalidateQueries({ queryKey: queryKeys.question(id) });
    },
  });
};
