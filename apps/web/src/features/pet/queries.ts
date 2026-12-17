import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getPet } from "./api";

/** 게이지는 시간이 지나면 줄어서, 연인 키우기 화면은 refetchInterval로 가끔 다시 받는다 */
export const usePet = (options: { refetchInterval?: number; enabled?: boolean } = {}) => useQuery({ queryKey: queryKeys.pet, queryFn: getPet, ...options });
