import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { deleteInboxItem, markInboxRead, type IInboxItem } from "./api";
import { queryKeys } from "@/shared/api/queryClient";

type TInbox = { items: IInboxItem[]; unread: number };

// 목록을 먼저 고쳐 보여 주고, 실패하면 서버 목록을 다시 받는다.
const reloadInbox = (client: QueryClient) => void client.invalidateQueries({ queryKey: queryKeys.inbox });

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
    mutationFn: (id: string) => deleteInboxItem(id),
    onMutate: id => {
      client.setQueryData<TInbox>(queryKeys.inbox, old => {
        if (!old) return old;
        const items = old.items.filter(item => item.id !== id);
        return { items, unread: items.filter(item => item.unread).length };
      });
    },
    onError: () => reloadInbox(client),
  });
};
