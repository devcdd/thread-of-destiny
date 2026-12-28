import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getProviders } from "./api";

export const useProviders = () =>
  useQuery({
    queryKey: queryKeys.providers,
    queryFn: getProviders,
    staleTime: Infinity,
    // pnpm dev는 웹이 서버보다 먼저 떠서 처음 요청이 실패한다. 받을 때까지 다시 물어야 테스트 버튼이 나온다.
    refetchInterval: query => (import.meta.env.DEV && !query.state.data ? 2000 : false),
  });
