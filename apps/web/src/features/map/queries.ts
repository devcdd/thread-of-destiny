import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getMap } from "./api";

export const useMapState = () => useQuery({ queryKey: queryKeys.map, queryFn: getMap });
