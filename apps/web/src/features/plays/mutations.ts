import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createPlay, deletePlay, deletePlayPoster, putPlayTMDBPoster, setPlaySeen, showPlayOnMap, updatePlay, uploadPlayPoster, type IPlayInput, type IPlayItem } from "./api";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";

const useRefreshPlays = () => {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: queryKeys.plays });
};

/** id가 있으면 고치고 없으면 새로 남긴다. 본 날을 적으면 서버가 그날 일정도 만들어서 일정도 다시 받는다 */
export const useSavePlayMutation = () => {
  const { schedules } = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input, baseUpdatedAt }: { id?: string; input: IPlayInput; baseUpdatedAt?: string }) =>
      id ? updatePlay(id, input, baseUpdatedAt) : createPlay(input),
    onSettled: () => void schedules(),
  });
};

/** 이어 둔 일정에서도 풀려서 일정도 다시 받는다 */
export const useDeletePlayMutation = () => {
  const { schedules } = useInvalidate();
  return useMutation({ mutationFn: deletePlay, onSettled: () => void schedules() });
};

export const useShowPlayOnMapMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({ mutationFn: showPlayOnMap, onSettled: refresh });
};

export const useUploadPlayPosterMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshPlays();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadPlayPoster(id, file),
    // 포스터를 크게 보던 창이 다시 받기를 기다리지 않고 새 포스터를 보여 주게 목록에 바로 넣는다.
    onSuccess: saved =>
      client.setQueryData<{ items: IPlayItem[] }>(queryKeys.plays, data => data && { items: data.items.map(item => (item.id === saved.id ? saved : item)) }),
    onSettled: refresh,
  });
};

export const useDeletePlayPosterMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({ mutationFn: deletePlayPoster, onSettled: refresh });
};

export const usePutPlayTMDBPosterMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({
    mutationFn: ({ id, posterPath }: { id: string; posterPath: string }) => putPlayTMDBPoster(id, posterPath),
    onSettled: refresh,
  });
};

/** 체크를 누르자마자 카드가 바뀌게 목록을 먼저 고쳐 두고, 실패하면 되돌린다 */
export const useSetPlaySeenMutation = () => {
  const client = useQueryClient();
  const { schedules } = useInvalidate();
  return useMutation({
    mutationFn: ({ id, seenOn, ...options }: { id: string; seenOn: string | null } & Parameters<typeof setPlaySeen>[2]) => setPlaySeen(id, seenOn, options),
    onMutate: async ({ id, seenOn }) => {
      await client.cancelQueries({ queryKey: queryKeys.plays });
      const before = client.getQueryData<{ items: IPlayItem[] }>(queryKeys.plays);
      client.setQueryData<{ items: IPlayItem[] }>(queryKeys.plays, data =>
        data && { items: data.items.map(item => (item.id === id ? { ...item, seenOn } : item)) },
      );
      return { before };
    },
    onError: (_error, _vars, context) => client.setQueryData(queryKeys.plays, context?.before),
    onSettled: () => void schedules(),
  });
};
