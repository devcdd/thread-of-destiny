import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { answerBalanceGame, inviteToBalance, type IBalanceGame, type TBalanceChoice } from "./api";

export const useAnswerBalanceGameMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, choice }: { id: string; choice: TBalanceChoice }) => answerBalanceGame(id, choice),
    onSuccess: async next => {
      // 고르기 전에 떠난 목록 요청이 늦게 와서 방금 고른 것을 덮지 않게 멈춘다.
      await client.cancelQueries({ queryKey: queryKeys.balance });
      client.setQueryData<IBalanceGame[]>(queryKeys.balance, games => games?.map(game => (game.id === next.id ? next : game)));
    },
    // 상대가 먼저 골라 답이 열렸으면 바꿀 수 없다. 지금 상태를 다시 받아 맞춘다.
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.balance }),
  });
};

export const useInviteToBalanceMutation = () => useMutation({ mutationFn: inviteToBalance });
