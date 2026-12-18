import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { deleteInboxItem, markInboxRead, restoreInboxItem, type IInboxItem } from "./api";
import { putBackInboxItem } from "./inboxItems";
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
    mutationFn: (item: IInboxItem) => {
      const request = deleteInboxItem(item.id);
      deleting.set(item.id, request);
      return request.finally(() => deleting.delete(item.id));
    },
    onMutate: item => updateItems(client, items => items.filter(each => each.id !== item.id)),
    onError: () => reloadInbox(client),
  });
};

/** 지운 소식을 되돌린다. 지우기가 실패했으면 소식이 그대로 있어서 서버에는 보내지 않는다 */
export const useRestoreInboxItemMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (item: IInboxItem) => {
      const pending = deleting.get(item.id);
      if (pending && !(await pending.then(() => true, () => false))) return;
      await restoreInboxItem(item.id);
    },
    onMutate: item => updateItems(client, items => putBackInboxItem(items, item)),
    onError: () => reloadInbox(client),
  });
};
