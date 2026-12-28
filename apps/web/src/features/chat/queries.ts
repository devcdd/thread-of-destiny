import { infiniteQueryOptions, keepPreviousData, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getChatChanges, getLatestChat, getNotices, searchChat } from "./api";
import { applyChanges, stateOfPage, type IChatState, type IOutgoing } from "./chatState";

/** 처음에는 최근 대화를, 그 뒤에는 마지막으로 받은 번호 뒤에 바뀐 것만 받아서 합친다 */
export const chatQuery = queryOptions({
  queryKey: queryKeys.chat,
  queryFn: async ({ client }): Promise<IChatState> => {
    const known = client.getQueryData<IChatState>(queryKeys.chat);
    if (!known) return stateOfPage(await getLatestChat());
    let rev = known.rev;
    const pages = [];
    for (let hasMore = true; hasMore; ) {
      const page = await getChatChanges(rev);
      // 새 상대와 이어져 채팅이 바뀌었으면 받아 둔 것을 버린다.
      if (page.room !== known.room) return stateOfPage(await getLatestChat());
      pages.push(page);
      rev = page.rev;
      hasMore = page.hasMore;
    }
    // 기다리는 사이 보내거나 읽어서 캐시가 바뀌었을 수 있어서 지금 것에 합친다.
    return pages.reduce(applyChanges, client.getQueryData<IChatState>(queryKeys.chat) ?? known);
  },
  // 버리면 위로 올려 받은 지난 대화까지 처음부터 다시 받는다.
  gcTime: Infinity,
});

/** isSyncOn이 false면 처음 한 번만 받고, 그 뒤로는 refetch를 부를 때만 받는다 */
export const useChat = (isSyncOn = true) => useQuery({ ...chatQuery, enabled: query => isSyncOn || query.state.data === undefined });

/** 보내는 중이거나 보내지 못한 메시지. 서버에서 받지 않고 mutations.ts가 넣고 뺀다 */
export const useOutbox = () => useQuery<IOutgoing[]>({ queryKey: queryKeys.chatOutbox, queryFn: () => [], enabled: false, gcTime: Infinity }).data;

/** 공지사항 기록. latestId는 지금 공지의 id라서 공지가 바뀌면 다시 받는다 */
export const useNotices = (latestId: string | undefined) =>
  useQuery({ queryKey: queryKeys.chatNotices(latestId), queryFn: getNotices, enabled: latestId !== undefined, placeholderData: keepPreviousData });

/** q가 비어 있으면 찾지 않는다 */
export const useChatSearch = (q: string) =>
  useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: queryKeys.chatSearch(q),
      queryFn: ({ pageParam }) => searchChat(q, pageParam),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: page => (page.hasMore ? page.hits.at(-1)?.seq : undefined),
      enabled: q !== "",
      staleTime: 0,
    }),
  );
