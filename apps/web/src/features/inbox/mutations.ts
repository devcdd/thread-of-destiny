import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { clearInbox, deleteInboxItem, markInboxRead, restoreInboxItems, type IInboxItem } from "./api";
import { putBackInboxItems } from "./inboxItems";
import { queryKeys } from "@/shared/api/queryClient";

type TInbox = { items: IInboxItem[]; unread: number };

// 목록을 먼저 고쳐 보여 주고, 실패하면 서버 목록을 다시 받는다.
const reloadInbox = (client: QueryClient) => void client.invalidateQueries({ queryKey: queryKeys.inbox });

const updateItems = (client: QueryClient, update: (items: IInboxItem[]) => IInboxItem[]) =>
  client.setQueryData<TInbox>(queryKeys.inbox, old => {
    if (!old) return old;
    const items = update(old.items);
    return { items, unread: items.filter(item => item.unread).length };
  });

// 지운 직후 되돌리기를 누르면 되돌리기가 지우기보다 먼저 서버에 닿을 수 있어서, 지우기가 끝날 때까지 기다린다.
const deleting = new Map<string, Promise<unknown>>();

const trackDeleting = (ids: readonly string[], request: Promise<unknown>) => {
  for (const id of ids) deleting.set(id, request);
  return request.finally(() => {
    for (const id of ids) deleting.delete(id);
  });
};

export const useMarkInboxReadMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: markInboxRead,
    onMutate: () => {
      client.setQueryData<TInbox>(queryKeys.inbox, old => old && { unread: 0, items: old.items.map(item => ({ ...item, unread: false })) });
    },
    onError: () => reloadInbox(client),
  });
};

export const useDeleteInboxItemMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (item: IInboxItem) => trackDeleting([item.id], deleteInboxItem(item.id)),
    onMutate: item => updateItems(client, items => items.filter(each => each.id !== item.id)),
    onError: () => reloadInbox(client),
  });
};

/** 보고 있던 소식을 한꺼번에 지운다 */
export const useClearInboxMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (cleared: IInboxItem[]) => {
      const ids = cleared.map(item => item.id);
      return trackDeleting(ids, clearInbox(ids));
    },
    onMutate: cleared => {
      const ids = new Set(cleared.map(item => item.id));
      updateItems(client, items => items.filter(each => !ids.has(each.id)));
    },
    onError: () => reloadInbox(client),
  });
};

/** 지운 소식을 한꺼번에 되돌린다. 지우기가 실패한 것은 소식이 그대로 있어서 서버에 보내지 않는다 */
export const useRestoreInboxItemsMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (restored: IInboxItem[]) => {
      const wasDeleted = await Promise.all(restored.map(item => deleting.get(item.id)?.then(() => true, () => false) ?? true));
      const ids = restored.filter((_, index) => wasDeleted[index]).map(item => item.id);
      if (ids.length > 0) await restoreInboxItems(ids);
    },
    onMutate: restored => updateItems(client, items => putBackInboxItems(items, restored)),
    // 먼저 지운 것이 너무 오래됐으면 서버가 일부만 되돌려서, 성공해도 목록을 다시 맞춘다.
    onSettled: () => reloadInbox(client),
  });
};
