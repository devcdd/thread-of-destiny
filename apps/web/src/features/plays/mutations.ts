import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createPlay, deletePlay, deletePlayPoster, putPlayTMDBPoster, setPlaySeen, updatePlay, uploadPlayPoster, type IPlayInput, type IPlayItem } from "./api";
import { queryKeys } from "@/shared/api/queryClient";

const useRefreshPlays = () => {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: queryKeys.plays });
};

/** id가 있으면 고치고 없으면 새로 남긴다 */
export const useSavePlayMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: IPlayInput }) => (id ? updatePlay(id, input) : createPlay(input)),
    onSettled: refresh,
  });
};

export const useDeletePlayMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({ mutationFn: deletePlay, onSettled: refresh });
};

export const useUploadPlayPosterMutation = () => {
  const refresh = useRefreshPlays();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadPlayPoster(id, file),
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
  return useMutation({
    mutationFn: ({ id, seenOn }: { id: string; seenOn: string | null }) => setPlaySeen(id, seenOn),
    onMutate: async ({ id, seenOn }) => {
      await client.cancelQueries({ queryKey: queryKeys.plays });
      const before = client.getQueryData<{ items: IPlayItem[] }>(queryKeys.plays);
      client.setQueryData<{ items: IPlayItem[] }>(queryKeys.plays, data =>
        data && { items: data.items.map(item => (item.id === id ? { ...item, seenOn } : item)) },
      );
      return { before };
    },
    onError: (_error, _vars, context) => client.setQueryData(queryKeys.plays, context?.before),
    onSettled: () => void client.invalidateQueries({ queryKey: queryKeys.plays }),
  });
};
