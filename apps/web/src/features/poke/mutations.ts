import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { buySuperPokeReset, seeSuperPokes, sendSuperPoke } from "./api";

export const useSendSuperPokeMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: sendSuperPoke,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.superPoke });
      void client.invalidateQueries({ queryKey: queryKeys.stats });
    },
  });
};

export const useBuySuperPokeResetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: buySuperPokeReset,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.superPoke });
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
    },
  });
};

export const useSeeSuperPokesMutation = () => useMutation({ mutationFn: seeSuperPokes });
