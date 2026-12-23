import { questionOf } from "@/features/balance/balance";
import { useBalanceGames } from "@/features/balance/queries";
import { NewQuestion } from "@/features/questions/components/NewQuestion";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr } from "@/shared/ui/PageHeader";

const goBack = goBackOr("/decide/balance?view=results");

/** 답이 갈린 게임을 정하자에서 이어서 이야기하게 두 선택지를 채운 새 질문 */
export const GameQuestion = ({ gameId }: { gameId: string }) => {
  const gamesQuery = useBalanceGames();
  if (!gamesQuery.data) return <LoadState query={gamesQuery} />;
  const game = gamesQuery.data.find(({ id }) => id === gameId);
  return <NewQuestion example={game && questionOf(game)} onBack={goBack} />;
};
