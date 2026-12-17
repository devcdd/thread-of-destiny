import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getProviders } from "./api";

export const useProviders = () => useQuery({ queryKey: queryKeys.providers, queryFn: getProviders, staleTime: Infinity });
