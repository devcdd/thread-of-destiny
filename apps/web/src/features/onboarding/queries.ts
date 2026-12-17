import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getInvite } from "./api";

export const useInvite = (code: string) =>
  useQuery({ queryKey: queryKeys.invite(code), queryFn: () => getInvite(code), enabled: Boolean(code), staleTime: 0 });
