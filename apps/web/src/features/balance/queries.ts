import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listBalanceGames } from "./api";

export const useBalanceGames = () => useQuery({ queryKey: queryKeys.balance, queryFn: listBalanceGames });
