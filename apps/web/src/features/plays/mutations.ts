import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createPlay, deletePlay, deletePlayPoster, putPlayTMDBPoster, updatePlay, uploadPlayPoster, type IPlayInput } from "./api";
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
