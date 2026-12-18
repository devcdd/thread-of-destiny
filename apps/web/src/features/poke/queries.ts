import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getSuperPoke } from "./api";

export const useSuperPoke = () => useQuery({ queryKey: queryKeys.superPoke, queryFn: getSuperPoke });
