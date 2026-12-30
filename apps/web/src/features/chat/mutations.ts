import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import { deleteChat, getOlderChat, postNotice, readChat, sendChat, setChatLike, updateChat, type IChatInput, type IChatMessage, type INoticeInput } from "./api";
import { attachedQuestionOf } from "./attachedQuestion";
import { markLiked, prependOlder, storeMessage, type IChatState, type IOutgoing } from "./chatState";

const useChatCache = () => {
  const client = useQueryClient();
  return {
    update: (next: (state: IChatState) => IChatState) => client.setQueryData<IChatState>(queryKeys.chat, state => state && next(state)),
    outbox: (next: (items: IOutgoing[]) => IOutgoing[]) => client.setQueryData<IOutgoing[]>(queryKeys.chatOutbox, (items = []) => next(items)),
  };
};

/** 질문을 붙인 메시지면 질문 화면에 모인 대화도 다시 받는다. 지운 메시지는 응답에 질문이 없어서 앞의 것에서 찾는다 */
const useStoreMessage = () => {
  const client = useQueryClient();
  const invalidate = useInvalidate();
  const { update } = useChatCache();
  return (message: IChatMessage) => {
    const known = client.getQueryData<IChatState>(queryKeys.chat)?.messages.find(({ id }) => id === message.id);
    const questionId = attachedQuestionOf(message) ?? (known && attachedQuestionOf(known));
    update(state => storeMessage(state, message));
    if (!questionId) return;
    void client.invalidateQueries({ queryKey: queryKeys.question(questionId) });
    void invalidate.questions();
  };
};

/** 누르자마자 화면에 올리고 보낸 차례대로 하나씩 보낸다. 실패한 것은 같은 id로 다시 보내서 두 번 남지 않는다 */
export const useSendChatMutation = () => {
  const { outbox } = useChatCache();
  const store = useStoreMessage();
  return useMutation({
    mutationFn: (input: IChatInput) => sendChat(input),
    scope: { id: "chat-send" },
    onMutate: input => {
      outbox(items => [...items.filter(({ id }) => id !== input.id), { ...input, createdAt: new Date().toISOString(), status: "sending" }]);
    },
    onSuccess: message => {
      store(message);
      outbox(items => items.filter(({ id }) => id !== message.id));
    },
    onError: (_, input) => {
      haptic("error");
      outbox(items => items.map(item => (item.id === input.id ? { ...item, status: "failed" } : item)));
    },
  });
};

/** 보내지 못한 메시지를 화면에서 뺀다 */
export const useDropOutgoing = () => {
  const client = useQueryClient();
  return useCallback((id: string) => void client.setQueryData<IOutgoing[]>(queryKeys.chatOutbox, items => items?.filter(item => item.id !== id)), [client]);
};

export const useUpdateChatMutation = () => {
  const store = useStoreMessage();
  return useMutation({ mutationFn: ({ id, body }: { id: string; body: string }) => updateChat(id, body), onSuccess: store });
};

export const useDeleteChatMutation = () => {
  const store = useStoreMessage();
  return useMutation({ mutationFn: (id: string) => deleteChat(id), onSuccess: store });
};

export const useLikeChatMutation = () => {
  const { update } = useChatCache();
  const store = useStoreMessage();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) => setChatLike(id, liked),
    // 켰다가 바로 끄면 누른 차례대로 보내야 마지막 상태가 남는다.
    scope: { id: "chat-like" },
    onMutate: ({ id, liked }) => {
      haptic("light");
      update(state => markLiked(state, id, liked));
    },
    onSuccess: store,
    onError: (reason, { id, liked }) => {
      update(state => markLiked(state, id, !liked));
      toast(errorText(reason), "error");
    },
  });
};

/** 공지사항을 올리거나 수정하거나 내린다. 상대가 먼저 바꿔서 실패하면 바뀐 공지를 다시 받는다 */
export const usePostNoticeMutation = () => {
  const store = useStoreMessage();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (input: INoticeInput) => postNotice(input), onSuccess: store, onError: () => void invalidate.chat() });
};

export const useLoadOlderMutation = () => {
  const { update } = useChatCache();
  return useMutation({ mutationFn: ({ seq, throughId }: { seq: number; throughId?: string }) => getOlderChat(seq, throughId), onSuccess: page => void update(state => prependOlder(state, page)) });
};

export const useReadChatMutation = () => {
  const { update } = useChatCache();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (seq: number) => readChat(seq),
    onSuccess: (_, seq) => {
      update(state => ({ ...state, myReadSeq: Math.max(state.myReadSeq, seq) }));
      void invalidate.me();
    },
  });
};
