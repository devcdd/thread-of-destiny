import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { listPlays } from "./api";

export const usePlays = () => useQuery({ queryKey: queryKeys.plays, queryFn: listPlays });
