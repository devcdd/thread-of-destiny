import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listPlays, searchMovies, type TMovieKind } from "./api";

export const usePlays = () => useQuery({ queryKey: queryKeys.plays, queryFn: listPlays });

/** query가 비어 있으면 찾지 않는다. 서버가 사람마다 찾는 횟수를 막아서 같은 말은 다시 묻지 않는다 */
export const useMovieSearch = (query: string | undefined, kind: TMovieKind) =>
  useQuery({
    queryKey: [...queryKeys.movies, kind, query],
    queryFn: () => searchMovies(query!, kind),
    enabled: Boolean(query),
    staleTime: Infinity,
    retry: false,
  });
