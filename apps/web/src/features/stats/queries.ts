import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getStats, getStatsPhotos, getStatsVoices, type TStatsWho } from "./api";

export const useStats = () => useQuery({ queryKey: queryKeys.stats, queryFn: getStats });

export const useStatsPhotos = (who?: TStatsWho) =>
  useInfiniteQuery({
    queryKey: queryKeys.statsPhotos(who),
    queryFn: ({ pageParam }) => getStatsPhotos(pageParam, who),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
  });

export const useStatsVoices = (who?: TStatsWho) =>
  useInfiniteQuery({
    queryKey: queryKeys.statsVoices(who),
    queryFn: ({ pageParam }) => getStatsVoices(pageParam, who),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
  });
